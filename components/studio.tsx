"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, CirclePause, Focus, FoldHorizontal, UnfoldHorizontal, Maximize, Minimize, Play, RotateCcw, ScanFace, Sparkles, AudioLines } from "lucide-react";
import type { DriverMotion } from "@/lib/driver-motion";
import type { JunctionControls } from "./use-junction-controls";
import { describeBrake, type Crossing, type reviewCrossing } from "@/lib/junction-review";
import type { useRoadReader } from "./use-road-reader";

const sec = (time: number) => time.toFixed(1) + "s";

export function StudioTools({ ready }: { ready: boolean }) {
  const help = useRef<HTMLDialogElement>(null);
  const [full, setFull] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const sync = () => setFull(!!document.fullscreenElement);
    sync();
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  async function expand() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { setFailed(true); }
  }
  return <div className="st-tools">
    {ready && <button onClick={() => help.current?.showModal()}><AudioLines size={17}/>Skydive</button>}
    {failed ? <small>Use browser full screen</small> :
      <button onClick={expand} aria-label={full ? "Exit full screen" : "Full screen"}>
        {full ? <Minimize size={16}/> : <Maximize size={16}/>}
      </button>}
    <dialog ref={help} className="st-help">
      <p className="jl-kicker">Optional · ChatGPT for Mac</p>
      <h2>Run it by voice.</h2>
      <p>Open Skydive separately if available. Hide the camera preview first if you don’t want it on screen. Voice mode sees your screen and hears your mic.</p>
      <ol>
        <li>“Click Start drive.”</li>
        <li>After the review opens: “Click Replay crossing.”</li>
        <li>“Click Freeze car. Circle the white car.”</li>
      </ol>
      <p>No Skydive? The same controls work by click, or press R for replay and F to freeze.</p>
      <button className="jl-main" onClick={() => help.current?.close()}>Got it</button>
    </dialog>
  </div>;
}

export function WheelIcon({angle = 0}: {angle?: number}) {
  return <svg aria-hidden="true" width="24" height="24" viewBox="0 0 40 40" fill="none"
    stroke="currentColor" strokeWidth="3" strokeLinecap="round" style={{transform: "rotate(" + angle + "deg)"}}>
    <circle cx="20" cy="20" r="17"/>
    <path d="M4 17L20 21L36 17M20 21V36M20 3V8"/>
    <circle cx="20" cy="21" r="4" fill="currentColor"/>
  </svg>;
}

export function MotionPanel({motion, controls, hidden, toggle, checks}: {
  motion: DriverMotion; controls?: JunctionControls; hidden: boolean; toggle(): void; checks?: string[];
}) {
  const { head, calibrated, hand, wrists } = motion;
  const braking = controls?.braking ?? (hand === "brake");
  const signal = controls?.indicator ?? motion.signal ?? hand;
  const angle = Math.round(controls?.steering ?? motion.steering);
  const wheel = motion.wheel || angle !== 0;
  const status = braking ? hand === "brake" ? "Brake held · move fists apart to release" : "Brake held" :
    motion.brakePending ? "Hold your fists together…" :
    !calibrated ? "Face forward for a second" : head === "unknown" ? "Face out of view" :
    signal === "left" || signal === "right" ? "Signal " + signal + " · tap again to cancel" :
    wheel ? angle ? "Level your hands to centre" : "Lower the side you turn towards" :
    wrists === 0 ? "Raise both fists into view" :
    wrists === 1 ? "Keep both fists visible, side by side" : "Fists apart to steer · together to brake";
  function indicator(side: "left" | "right") {
    const Icon = side === "left" ? ArrowLeft : ArrowRight;
    return <div className="st-indicator" aria-current={signal === side}>
      <Icon size={23} strokeWidth={2.5}/><span>Signal {side}</span>
      {checks?.includes("signal " + side) && <Check aria-label="Detected" size={12}/>}
    </div>;
  }
  return <>
    <div className="st-hint">
      <span>{status}</span><button onClick={toggle}>{hidden ? "Show" : "Hide"} preview</button>
    </div>
    <div className="st-motion" aria-label="Head direction and brake">
      {(["left", "forward", "right", "brake"] as const).map(item => {
        const Icon = {left: ArrowLeft, forward: ScanFace, right: ArrowRight, brake: braking ? UnfoldHorizontal : FoldHorizontal}[item];
        const done = checks?.includes(item);
        const live = item === "brake" ? braking : item === head;
        return <div key={item} className={live ? "active" : ""} aria-current={live}>
          <Icon size={19}/>
          {item === "brake" ? <span>Brake{braking && " held"}
            <small>{braking ? hand === "brake" ? "Spread to release" : "Release control" : "Fists together"}</small>
          </span> : <span>{item === "forward" ? item : "Head " + item}</span>}
          {done && <Check aria-label="Detected" size={12}/>}
        </div>;
      })}
    </div>
    <div className="st-controls" aria-label="Steering and signals">
      {indicator("left")}
      <div className="st-wheel" aria-current={wheel}>
        <WheelIcon angle={angle}/>
        <span>{angle ? Math.abs(angle) + "° " + (angle < 0 ? "left" : "right") : wheel ? "0° centred" : "Steer"}</span>
        {checks?.includes("wheel") && <Check aria-label="Detected" size={12}/>}
      </div>
      {indicator("right")}
    </div>
  </>;
}

type Reader = ReturnType<typeof useRoadReader>["state"];
export function AstraStrip({reader, enabled, car, matched, reference, time}: {
  time: number;
  reader: Reader; enabled: boolean; car: Crossing | null; matched: boolean; reference: boolean;
}) {
  const { approach, crossing, pending, error } = reader;
  const stale = !crossing && (car !== null || time > (approach?.to ?? 3) + 7);
  const output = crossing ?? (stale ? undefined : approach);
  const source = reference ? "Clip reference" : "Local detection";
  const label = !enabled || error ? "Local mode" : "GPT-6.3 Astra";
  const note = error ? error : pending && !(stale && pending === "approach") ? (pending === "crossing" ? "Reading 6 frames" : "Reading 3 frames") :
    output ? sec(output.from) + "–" + sec(output.to) + " · " + output.count + " frames · " + sec(output.elapsedMs / 1000) + " response" :
      !enabled ? "On device" : stale ? "Event analysis" : "Waiting for frames";
  const observation = !enabled || error ? car ? "White car crossing from right to left." : "Tracking traffic locally." :
    crossing ? matched ? crossing.observation : "Astra did not confirm the crossing. Review uses local timing." :
    car ? "Checking the crossing against the previous 1.9 seconds…" :
    stale ? "Watching for movement across the near lane…" :
    approach?.direction === "none" ? approach.observation :
    approach ? "Approach inconclusive. Watching for cross traffic." : "Watching the approach…";
  return <div className="st-astra" role="status">
    <div><strong><Sparkles size={15}/>{label}</strong><span>{note}</span></div>
    <p key={observation}>{observation}</p>
    {car && <small>{source} · {sec(car.start)} – {sec(car.end)}</small>}
  </div>;
}

type Review = ReturnType<typeof reviewCrossing>;

export function JunctionScore({ result, camera }: { result: Review; camera: boolean }) {
  const { score, completed, signalAt, signalPoints, left, right, lookPoints } = result.exam;
  const signal = signalAt === null ? "Not recorded" : sec(signalAt) + (signalPoints ? " · on time" : " · too late");
  return <section className="jl-exam" data-exam-score={score} role="status" aria-label="Junction score">
    <div className="jl-total">
      <h1>{score} <span>/ 100</span></h1>
      <strong>{completed ? "Junction complete" : "Not complete"}</strong>
    </div>
    <div className="jl-criterion">
      <div>Signal left early<small>{signal}</small></div>
      <strong className={signalPoints ? "lit" : ""}>{signalPoints} / 50</strong>
    </div>
    <div className="jl-criterion">
      <div>Look twice each way<small>{camera ? "Left " + left + " · Right " + right : "Camera off"}</small></div>
      <strong className={lookPoints ? "lit" : ""}>{lookPoints} / 50</strong>
    </div>
    {result.turns.length > left + right && <p className="jl-fine">
      A gap in tracking can split one look into two bars. Face forward or look the other way between checks.
    </p>}
  </section>;
}

export function StudioReview({ result, car, camera, watching, midReplay, frozen, time, replay, inspect, setup }: {
  result: Review; car: Crossing; camera: boolean; watching: boolean; midReplay: boolean;
  frozen: boolean; time: number; replay(): void; inspect(time: number, car?: boolean): void; setup(): void;
}) {
  const { scan, leftAt, rightAt, delay, held } = result;
  const gestures = ["signal", "steer"].flatMap(action => {
    const sides = ["left", "right"].filter(side => result.events.some(e => e.action === action + " " + side));
    return sides.length ? [action + " " + sides.join(" / ")] : [];
  });
  const middle = (car.start + car.end) / 2;
  const firstRight = rightAt === undefined ? null : rightAt - car.start;
  const relation = !camera ? "Enable the camera to record head checks." :
    firstRight !== null ? Math.abs(firstRight) < 0.05 ? "Your first right check coincided with the car’s arrival." :
      "First right check: " + sec(Math.abs(firstRight)) + (firstRight < 0 ? " before" : " after") + " the car appeared." :
    scan === "incomplete" ? "Tracking dropped out. Only recorded checks count." :
    "The car came from the right. No sustained right head turn was recorded in this window.";
  return <div className="st-review">
    <JunctionScore result={result} camera={camera}/>
    <p className="jl-copy">{relation} {describeBrake(result)}</p>
    {camera && (["left","right"] as const).map(side => {
      const at = side === "left" ? leftAt : rightAt;
      return <button className="st-event" key={side} disabled={at === undefined}
        onClick={() => at !== undefined && inspect(at)} aria-label={"Show head " + side}>
        <span>{side === "left" ? <ArrowLeft size={17}/> : <ArrowRight size={17}/>} First {side} check</span>
        <strong>{at === undefined ? scan === "incomplete" ? "Unknown" : "Not recorded" :
          sec(at) + (at < car.start ? " · before" : at < car.end ? " · during" : " · after")}</strong>
      </button>;
    })}
    <button className="st-event" disabled={delay === null} onClick={() => inspect(Math.max(result.window.start,car.start+(delay ?? 0)))}>
      <span><FoldHorizontal size={16}/> Brake overlap</span><strong>{sec(held)} / {sec(car.end - car.start)}</strong>
    </button>
    {camera && <div className="st-event">
      <span><WheelIcon angle={-20}/> Left turn · 17.5–22.5s</span>
      <strong>{result.steeringPoint === null ? "Not assessed" : result.steeringPoint ? "Detected" : "Not detected"}</strong>
    </div>}
    {camera && gestures.length > 0 && <p className="jl-fine">Full drive · {gestures.join(" · ")}</p>}
    <div className="st-actions">
      <button className="jl-main" onClick={replay}>
        {watching ? <CirclePause size={18}/> : <Play size={16} fill="currentColor"/>}
        {watching ? "Pause replay" : midReplay ? "Resume replay" : "Replay crossing"} <kbd>R</kbd>
      </button>
      <button className="st-freeze" onClick={() => inspect(middle, true)} aria-pressed={frozen && !watching}>
        <Focus size={17}/>Freeze car<kbd>F</kbd>
      </button>
    </div>
    <p className="jl-fine">{watching ? "½ speed · " + sec(time) : "½ speed replay"} · Head movement does not confirm gaze.</p>
    <button className="jl-text" onClick={setup}><RotateCcw size={15}/>Try again</button>
  </div>;
}
