"use client";

import { ArrowLeft, ArrowRight, Camera, ChevronRight, CirclePause, Gauge, Play, RotateCcw, ScanLine, Smartphone, FoldHorizontal, MoveHorizontal, ScanFace, Sparkles } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import Link from "next/link";
import { useCallback, useEffect, useEffectEvent, useRef, useState, type PointerEvent } from "react";
import { createCrossTrafficDetector } from "@/lib/cross-traffic";
import { describeBrake, reviewCrossing, sidcupReference, type Crossing, type InputRecord } from "@/lib/junction-review";
import { AstraStrip, JunctionScore, MotionPanel, StudioTools, StudioReview, WheelIcon } from "./studio";
import { DriverCamera } from "./driver-camera";
import { useRoadReader } from "./use-road-reader";
import { neutralMotion, type DriverMotion } from "@/lib/driver-motion";
import { createResponseLog } from "@/lib/response-log";
import { useJunctionControls, type JunctionControls } from "./use-junction-controls";

type Mode = "ready" | "driving" | "review" | "missed";
const timeLabel = (s: number) => "00:" + Math.floor(s).toString().padStart(2, "0");
const seconds = (s: number) => s.toFixed(1) + "s";

function turnTiming(at: number | undefined, car: Crossing, uncertain: boolean) {
  if (at === undefined) return uncertain ? "Unknown" : "Not recorded";
  return seconds(at) + (at < car.start ? " · before" : at < car.end ? " · during" : " · after");
}

function hold(handler: (pressed: boolean) => void) {
  return {
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      handler(true);
    },
    onLostPointerCapture: () => handler(false),
    onPointerCancel: () => handler(false),
    onPointerUp: () => handler(false),
  };
}

export function Junction({ studio = false }: { studio?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const inputs = useRef<InputRecord[]>([]);
  const detector = useRef(createCrossTrafficDetector());
  const found = useRef<Crossing | null>(null);
  const [mode, setMode] = useState<Mode>("ready");
  const [time, setTime] = useState(0);
  const [checkpoint, setCheckpoint] = useState<Crossing | null>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [camera, setCamera] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [pose, setPose] = useState<DriverMotion>(neutralMotion);
  const movement = useRef(createResponseLog());
  const [withAstra, setWithAstra] = useState(studio);
  const [reference, setReference] = useState(false);
  const [seen, setSeen] = useState<string[]>([]);
  const [previewHidden, setPreviewHidden] = useState(false);
  const [frozen, setFrozen] = useState(false);
  const [billingIssue, setBillingIssue] = useState(false);
  const { state: reader, begin, observe } = useRoadReader();
  const [pairedOpen, setPairedOpen] = useState(false);
  const [result, setResult] = useState<ReturnType<typeof reviewCrossing>>();
  const [watching, setWatching] = useState(false);
  const [replayed, setReplayed] = useState(false);
  const [cameraUsed, setCameraUsed] = useState(false);
  const [duration, setDuration] = useState(24);
  const driving = mode === "driving";
  const reviewing = mode === "review" && checkpoint && result;
  const active = driving && playing;
  const from = result?.window.start ?? 0;
  const to = result?.window.end ?? duration;
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [mode]);
  const record = useCallback((controls: JunctionControls) => {
    const player = video.current;
    if (player && !player.paused) inputs.current.push({ time: player.currentTime, ...controls });
  }, []);
  const { controls, setBrake, setSteering, toggleIndicator, connected, phoneUrl } = useJunctionControls(active, record, camera ? pose : null, !studio);

  function closeCamera() {
    setCamera(false);
    setPose(neutralMotion);
    setCameraStatus("idle");
    setSeen([]);
    movement.current.pause();
  }

  function motion(next: DriverMotion) {
    setPose(previous => previous.head === next.head && previous.hand === next.hand && previous.signal === next.signal &&
      previous.brakePending === next.brakePending &&
      previous.wheel === next.wheel && previous.steering === next.steering && previous.wrists === next.wrists &&
      previous.bodyVisible === next.bodyVisible && previous.calibrated === next.calibrated ? previous : next);
    if (mode === "ready") {
      const checks: string[] = [];
      if (next.calibrated && (next.head === "left" || next.head === "right")) checks.push(next.head);
      if (next.hand === "brake") checks.push("brake");
      if (next.signal && next.signal !== "off") checks.push("signal " + next.signal);
      if (next.steering) checks.push("wheel");
      if (checks.length) setSeen(old => checks.every(c => old.includes(c)) ? old : [...new Set([...old, ...checks])]);
    }
    const player = video.current;
    if (!active || !player || player.paused || player.seeking) return;
    movement.current.record(player.currentTime, next);
  }

  // The video clock is the only time base for sensor logs, detection and replay.
  useEffect(() => {
    const player = video.current;
    if (!player || !playing) return;
    const canvas = document.createElement("canvas");
    canvas.width = 160;
    canvas.height = 90;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    let last = -1;
    let handle: number;
    function tick(now: number, frame?: VideoFrameCallbackMetadata) {
      if (!player || player.paused || player.ended) return;
      const t = frame?.mediaTime ?? player.currentTime;
      if (t - last >= 0.10 || t < last) {
        last = t;
        setTime(t);
        if (driving && !found.current && !player.seeking && player.readyState >= 2) {
          ctx?.drawImage(player, 0, 0, 160, 90);
          const detected = ctx && detector.current.push(ctx.getImageData(0, 0, 160, 90).data, t);
          const event = detected ?? (studio ? sidcupReference(t, player.duration) : null);
          observe(event?.end ?? t, !!event);
          if (event) {
            found.current = event;
            setReference(!detected);
            setCheckpoint(event);
          }
        }
        if (mode === "review" && t >= to) {
          player.pause();
          setTime(to);
          setWatching(false);
          return;
        }
      }
      schedule();
    }
    const useVideoFrames = typeof player.requestVideoFrameCallback === "function";
    function schedule() {
      handle = useVideoFrames ? player!.requestVideoFrameCallback(tick) : requestAnimationFrame(tick);
    }
    schedule();
    return () => {
      if (useVideoFrames) player.cancelVideoFrameCallback(handle);
      else cancelAnimationFrame(handle);
    };
  }, [playing, driving, mode, to, observe, studio]);

  useEffect(() => {
    const onHide = () => { if (document.hidden) video.current?.pause(); };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, []);

  function play() {
    const player = video.current!;
    void player.play().catch(error => {
      if (error.name !== "AbortError") setFailed(true);
    });
  }
  function start() {
    const player = video.current!;
    setBillingIssue(false);
    player.pause();
    player.playbackRate = 1;
    player.currentTime = 0;
    detector.current = createCrossTrafficDetector();
    found.current = null;
    setReference(false);
    setFrozen(false);
    begin(withAstra);
    movement.current = createResponseLog();
    setPose(previous => ({ ...previous, hand: "idle", signal: "off" }));
    inputs.current = [];
    setCheckpoint(null);
    setResult(undefined);
    setWatching(false);
    setReplayed(false);
    setCameraUsed(camera && cameraStatus === "ready");
    setMode("driving");
    setTime(0);
    play();
  }
  function replay() {
    if (!checkpoint) return;
    const player = video.current!;
    player.playbackRate = 0.5;
    if (!replayed || player.currentTime >= to - 0.05 || player.currentTime < from) player.currentTime = from;
    setReplayed(true);
    setFrozen(false);
    setTime(player.currentTime);
    setWatching(true);
    play();
  }
  function inspect(at: number, car = false) {
    const player = video.current!;
    player.pause();
    setWatching(false);
    setReplayed(false);
    setFrozen(car);
    player.currentTime = at;
    setTime(at);
  }
  function finish() {
    if (!driving) return;
    setTime(duration);
    closeCamera();
    const event = found.current ?? (studio ? sidcupReference(duration, duration) : null);
    if (!event) return setMode("missed");
    if (!found.current) {
      setReference(true);
      observe(event.end, true);
    }
    const review = reviewCrossing(event, inputs.current, movement.current.report());
    setCheckpoint(event);
    setResult(review);
    setMode("review");
    setFrozen(true);
    video.current!.currentTime = event.start + (event.end - event.start) / 2;
    setTime(video.current!.currentTime);
  }
  function pause() {
    const player = video.current!;
    if (driving) {
      movement.current.pause();
      inputs.current.push({ time: player.currentTime, braking: false, indicator: "off", steering: 0 });
    }
    setPlaying(false);
    setWatching(false);
  }
  function setup() {
    const player = video.current!;
    player.pause();
    player.playbackRate = 1;
    player.currentTime = 0;
    closeCamera();
    if (reader.error === "API billing inactive") {
      setWithAstra(false);
      setBillingIssue(true);
    }
    begin(false);
    setTime(0);
    setFrozen(false);
    setResult(undefined);
    setCheckpoint(null);
    setMode("ready");
    setPairedOpen(false);
  }
  const { braking, steering, indicator } = controls;
  const replayBrake = reviewing && result.spans.some(span => time >= span.start && time < span.end);
  const overCar = reviewing && time >= checkpoint.start && time < checkpoint.end;
  const status = failed ? "Video unavailable" : mode === "ready" ? "Ready" : driving ? playing ? "Observing" : "Paused" :
    mode === "missed" ? "Check capture" : watching ? "Replay · ½×" : "Review";

  const reading = reader.crossing;
  const matched = reading?.direction === "right_to_left" && /white|silver|light/i.test(reading.subject);
  const statusNote = reader.error ? reader.error + " · Local mode" :
    reader.pending ? "Astra is reading road frames…" : reading ? "Astra · " + seconds(reading.elapsedMs / 1000) + " response" :
    reader.approach ? "Astra · Approach analysed" : withAstra ? "Astra enabled" : "Local mode";
  const meaningful = result?.events.filter(e => e.end > from && e.start < to) ?? [];
  const extraRows = new Set(meaningful.filter(e => e.action.startsWith("signal ") || e.action.startsWith("steer ")).map(e => e.action)).size;
  const midReplay = replayed && time > from && time < to;
  const replayKey = useEffectEvent(() => watching ? video.current?.pause() : replay());
  useEffect(() => {
    if (!studio || !reviewing || !checkpoint) return;
    const event = checkpoint;
    function keys(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (e.code === "KeyF") inspect((event.start + event.end) / 2, true);
      if (e.code === "KeyR") replayKey();
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [studio, reviewing, checkpoint]);
  const position = (value: number) => Math.min(100, Math.max(0, (value - from) / (to - from) * 100));
  function bar(span: Crossing) {
    return { left: position(span.start) + "%", width: position(span.end) - position(span.start) + "%" };
  }

  return (
    <main className={"jl jl-" + mode + (camera ? " jl-cam-active" : "") + (studio ? " studio" : "")}>
      <header className="jl-top">
        <div><span className="jl-logo"><Gauge size={22} /></span>RoadReady<span className="jl-lab">Junction Lab</span></div>
        {studio ? <StudioTools ready={mode === "ready"} /> :
          <Link href="/?variant=A"><ArrowLeft size={15} /> Original drive</Link>}
      </header>
      <div className="jl-grid">
        <section>
          <div className="jl-meta">
            <span>Sidcup, UK <i /> Automatic</span>
            <span className="jl-live"><ScanLine size={15}/> {status}</span>
          </div>
          <div className="jl-screen" data-extra-rows={extraRows}>
            <video ref={video} muted playsInline preload="auto" poster="/junction/clip?cover" src="/junction/clip"
              onPlaying={() => setPlaying(true)} onPause={pause} onEnded={finish}
              onError={() => setFailed(true)} onLoadedMetadata={e => setDuration(e.currentTarget.duration)} />
            {failed && <div role="alert">Road clip unavailable. Reopen RoadReady on this Mac.
              <button onClick={() => { setFailed(false); video.current?.load(); setup(); }}>Reload clip</button></div>}
            {studio && reviewing && <span className="st-cue">
              {watching ? "½× replay" : frozen ? "Crossing" : "Paused"} · {seconds(time)}
              {overCar && <><ArrowLeft size={16}/> Right to left</>}
            </span>}
          </div>
          <div className="jl-transport">
            {driving && <button aria-label={playing ? "Pause drive" : "Resume drive"} onClick={() => playing ? video.current?.pause() : play()}>
              {playing ? <CirclePause size={23} /> : <Play size={20} />}</button>}
            <span>{timeLabel(time)}</span><progress max={duration} value={time} /><span>{timeLabel(duration)}</span>
          </div>
          {studio && mode !== "ready" && <AstraStrip reader={reader} enabled={withAstra} time={time}
            matched={matched} car={checkpoint} reference={reference} />}
          {reviewing ? (
            <div className="jl-analysis">
              <div className="jl-line"><span>Moment replay</span><span>{seconds(from)} – {seconds(to)}</span></div>
              <div className="jl-track">
                <div className={overCar ? "lit" : ""}>White car</div>
                <div><b style={bar(checkpoint)} /><i style={{left: position(time) + "%"}} /></div>
                {cameraUsed && (["look left", "look right", "signal left", "signal right", "steer left", "steer right"] as const).map(action => {
                  const row = (action.startsWith("look") ? result.turns : meaningful).filter(e => e.action === action);
                  if (!row.length && !action.startsWith("look")) return null;
                  return <div className="jl-event-row" data-action={action} key={action}>
                    <span className={row.some(e => e.start <= time && time < e.end) ? "lit" : ""}>{action.replace("look", "head")}</span>
                    <div>{row.map((span, i) => <b key={i} style={bar(span)}/>)}<i style={{left: position(time) + "%"}} /></div>
                  </div>;
                })}
                <div className={replayBrake ? "lit" : ""}>Your brake</div>
                <div>{result.spans.filter(e => e.end > from && e.start < to).map((span, i) => <b key={i} style={bar(span)} />)}<i style={{left: position(time) + "%"}} /></div>
              </div>
            </div>
          ) : (!studio && (driving || mode === "ready")) && (
            <div className="jl-keys">
              <div><button disabled={!active} aria-pressed={indicator === "left"} onClick={() => toggleIndicator("left")}>Q</button>
                <button disabled={!active} aria-pressed={indicator === "right"} onClick={() => toggleIndicator("right")}>E</button><small>Signal</small></div>
              <div><button disabled={!active} aria-label="Steer left" aria-pressed={steering < 0} {...hold(down => setSteering(down ? -32 : 0))}><ArrowLeft size={18}/></button>
                <button disabled={!active} aria-label="Steer right" aria-pressed={steering > 0} {...hold(down => setSteering(down ? 32 : 0))}><ArrowRight size={18}/></button><small>Steer</small></div>
              <div><button disabled={!active} aria-pressed={braking} {...hold(setBrake)}>{braking ? "Braking" : "Space"}</button><small>Hold to brake</small></div>
            </div>
          )}
          {mode === "ready" && <div className="jl-map">
            <div><ScanFace/><span>Look<small>Turn twice each way</small></span></div>
            <div><WheelIcon/><span>Steer<small>Tilt both fists at chest level</small></span></div>
            <div><MoveHorizontal/><span>Signal<small>Point at an arrow to toggle</small></span></div>
            <div><FoldHorizontal/><span>Brake<small>Hold fists together at chest level</small></span></div>
          </div>}
          {!studio && mode !== "ready" && <p role="status" className="jl-reader">
            <Sparkles size={15}/> {statusNote}
          </p>}
          {!studio && mode === "review" && (reading || reader.approach) && <div className="jl-reading">
            <strong>Astra · Road observations</strong>
            {reader.approach && <p>Approach · {reader.approach.observation}</p>}
            {reading && <p>{matched ? reading.observation : "No matching vehicle confirmed. Review uses the local crossing detector."}</p>}
          </div>}
        </section>

        <aside className="jl-panel">
          {mode === "ready" && <>
            <p className="jl-kicker">{studio ? "24 seconds  /  Camera practice" : "24 seconds  ·  Sidcup"}</p>
            {(!studio || !camera) && <h1>Read the junction<span>.</span></h1>}
            {!camera && <>
              <p className="jl-copy">Signal left before the white car appears. At the junction, turn your head twice each way. Each task is worth 50 points. You can also practise steering and braking.</p>
              <button className="jl-enable" onClick={() => { setCamera(true); setCameraStatus("loading"); setPairedOpen(false); setPreviewHidden(false); }}>
                <Camera size={19}/> Enable camera <ChevronRight size={17}/>
              </button>
              <p className="jl-fine">Fixed road video · Camera stays on this device.</p>
            </>}
          </>}
          {camera && (mode === "ready" || driving) &&
            <div className={"jl-camera" + (previewHidden ? " st-private" : "")}>
              <DriverCamera driving={driving} onMotion={motion} onStatus={status => {
                setCameraStatus(status);
                if (driving && status === "ready") setCameraUsed(true);
              }} onClose={closeCamera} />
              {cameraStatus === "ready" && <MotionPanel motion={pose} controls={driving ? controls : undefined}
                hidden={previewHidden} toggle={() => setPreviewHidden(!previewHidden)} checks={mode === "ready" ? seen : undefined} />}
            </div>}
          {mode === "ready" && <>
            <label className="jl-option">
              <input type="checkbox" checked={withAstra} onChange={e => setWithAstra(e.target.checked)} />
              {studio ? "Analyse with GPT-6.3 Astra" : "Analyse with Astra"}
            </label>
            <p className="jl-fine">{withAstra ? "Sends up to 9 road frames to OpenAI per run. API charges may apply." :
              billingIssue ? "API billing inactive last run. Re-enable Astra to retry." : "Local mode · No frames sent to OpenAI."}</p>
            <button className="jl-main" disabled={failed || cameraStatus === "loading" || (cameraStatus === "ready" && !pose.calibrated)} onClick={start}>Start drive <Play fill="currentColor" size={17} /></button>
            {studio && camera && <p className="jl-fine">Hold both fists side by side at your chest to brake. Spread them to steer. Tap an arrow with your finger to signal; tap again to cancel.</p>}
            {phoneUrl && <div className="jl-extras"><button onClick={() => setPairedOpen(!pairedOpen)}>
              <Smartphone size={15} /> {connected ? "Connected" : pairedOpen ? "Hide QR" : "Pair phone"}</button></div>}
            {pairedOpen && phoneUrl && <div className="jl-qr"><QRCodeSVG size={144} value={phoneUrl} marginSize={3} /></div>}
          </>}
          {driving && <>
            {(!playing || cameraStatus !== "ready") && <p className="jl-kicker">{playing ? studio ? "On-device inputs" : "Live inputs" : "Paused"}</p>}
            {cameraStatus !== "ready" && <dl className="jl-data">
              <div><dt>Steering</dt><dd>{Math.abs(Math.round(steering))}° {steering < 0 ? "left" : steering > 0 ? "right" : ""}</dd></div>
              <div><dt>Signal</dt><dd className={indicator !== "off" ? "lit" : ""}>{indicator}</dd></div>
              <div><dt>Brake</dt><dd className={braking ? "lit" : ""}>{braking ? "Held" : "Released"}</dd></div>
            </dl>}
            {studio && <div className="st-manual">
              <button disabled={!active} aria-pressed={braking} {...hold(setBrake)}>{braking ? "Braking" : "Hold brake"} <kbd>Space</kbd></button>
              <button onClick={() => playing ? video.current?.pause() : play()}>{playing ? "Pause" : "Continue"}</button>
            </div>}
            {!playing && <button className="jl-main" onClick={play}>Resume <Play size={17} /></button>}
            <button className="jl-text" onClick={setup}><RotateCcw size={15}/> Back to setup</button>
          </>}
          {studio && reviewing && <StudioReview result={result} car={checkpoint} camera={cameraUsed}
            watching={watching} midReplay={midReplay} frozen={frozen} time={time}
            replay={() => watching ? video.current?.pause() : replay()} inspect={inspect} setup={setup} />}
          {!studio && reviewing && <>
            <JunctionScore result={result} camera={cameraUsed}/>
            <p className="jl-copy">The white car crossed right to left at {seconds(checkpoint.start)}–{seconds(checkpoint.end)}. {describeBrake(result)}</p>
            {cameraUsed && <>
              <div className="jl-line"><span>Head left</span><strong>{turnTiming(result.leftAt, checkpoint, result.scan === "incomplete")}</strong></div>
              <div className="jl-line"><span>Head right</span><strong>{turnTiming(result.rightAt, checkpoint, result.scan === "incomplete")}</strong></div>
              <div className="jl-line"><span>Left turn · 17.5–22.5s</span><strong>{result.steeringPoint === null ? "Not assessed" : result.steeringPoint ? "Detected" : "Not detected"}</strong></div>
            </>}
            <div className="jl-line"><span>Brake overlap</span><strong>{seconds(result.held)} / {seconds(checkpoint.end - checkpoint.start)}</strong></div>
            <p className="jl-fine">{!cameraUsed ? "Camera off · Head turns not assessed." :
              result.scan === "incomplete" ? "Tracking dropped out. Only recorded checks count." :
              "First sustained turn to each side during the replay window. Head direction does not confirm gaze."}</p>
            <button className="jl-main" onClick={watching ? () => video.current?.pause() : replay}>{watching ? "Pause replay" : midReplay ? "Resume replay" : "Replay at ½ speed"} {watching ? <CirclePause size={20} /> : <RotateCcw size={18}/>}</button>
            <button className="jl-text" onClick={setup}>Try again <ArrowRight size={15}/></button>
          </>}
          {mode === "missed" && <>
            <h1>Let’s retry<span>.</span></h1>
            <p className="jl-copy">We didn’t capture a clear crossing. Keep this tab visible during playback.</p>
            <button className="jl-main" onClick={setup}>Back to setup <RotateCcw size={18}/></button>
          </>}
        </aside>
      </div>
      {!studio && <footer>
        <details className="jl-voice">
          <summary>Voice shortcuts with Skydive</summary>
          <p>Optional · If you have Skydive in ChatGPT for Mac, use it separately with this window in view.
            Try “Click Start drive”, “Click Pause drive” or “Click Try again”.</p>
          <p>RoadReady does not use your microphone. Skydive can see your screen, including any visible camera preview.</p>
        </details>
        <span>Practice only · Fixed route · Camera processed on device</span>
      </footer>}
    </main>
  );
}
