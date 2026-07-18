"use client";

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Gauge, RotateCcw, ShieldCheck, Smartphone } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from "react";
import type { IndicatorDirection } from "@/lib/controller-store";
import { orientationToSteering } from "@/lib/steering";

interface OrientationEventWithPermission {
  requestPermission?: () => Promise<"granted" | "denied">;
}

type ConnectionState = "connecting" | "live" | "offline";
type MotionAccess = "checking" | "available" | "needs-https";
type GripSide = "left" | "right";

const subscribeSecureContext = () => () => undefined;
const readSecureContext = (): MotionAccess => window.isSecureContext ? "available" : "needs-https";
const readServerSecureContext = (): MotionAccess => "checking";

export function PhoneController({ session }: { session: string }) {
  const [steering, setSteering] = useState(0);
  const [indicator, setIndicator] = useState<IndicatorDirection>("off");
  const [braking, setBraking] = useState(false);
  const [motionEnabled, setMotionEnabled] = useState(false);
  const motionAccess = useSyncExternalStore(subscribeSecureContext, readSecureContext, readServerSecureContext);
  const [brakeGrips, setBrakeGripsState] = useState({ left: false, right: false });
  const [connectionState, setConnectionState] = useState<ConnectionState>("connecting");
  const [message, setMessage] = useState("Hold the phone landscape like a steering wheel");
  const baselineRef = useRef<number | null>(null);
  const indicatorGestureRef = useRef<{ pointerId: number; startY: number } | null>(null);
  const brakeGripsRef = useRef({ left: false, right: false });
  const latestRef = useRef({ steering: 0, indicator: "off" as IndicatorDirection, braking: false });

  useEffect(() => {
    latestRef.current = { steering, indicator, braking };
  }, [braking, indicator, steering]);

  useEffect(() => {
    const send = () => {
      void fetch(`/api/controller/${session}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(latestRef.current),
      })
        .then((response) => {
          if (!response.ok) throw new Error("Controller sync failed");
          setConnectionState("live");
        })
        .catch(() => {
          setConnectionState("offline");
          setMessage("Waiting for the examiner screen…");
        });
    };
    send();
    const timer = window.setInterval(send, 180);
    return () => window.clearInterval(timer);
  }, [session]);

  const enableMotion = useCallback(async () => {
    if (!window.isSecureContext) {
      setMessage("Motion steering needs an HTTPS controller link");
      return;
    }
    try {
      const orientationApi = DeviceOrientationEvent as unknown as OrientationEventWithPermission;
      if (orientationApi.requestPermission) {
        const permission = await orientationApi.requestPermission();
        if (permission !== "granted") throw new Error("Motion permission declined");
      }
      baselineRef.current = null;
      setMotionEnabled(true);
      setMessage("Motion steering active — turn the phone");
      navigator.vibrate?.(30);
    } catch {
      setMessage("Motion permission was not granted — use touch steering");
    }
  }, []);

  useEffect(() => {
    if (!motionEnabled) return;
    const onOrientation = (event: DeviceOrientationEvent) => {
      const angle = event.alpha ?? event.gamma;
      if (angle === null) return;
      if (baselineRef.current === null) baselineRef.current = angle;
      setSteering(orientationToSteering(angle, baselineRef.current, event.alpha !== null));
    };
    window.addEventListener("deviceorientation", onOrientation);
    return () => window.removeEventListener("deviceorientation", onOrientation);
  }, [motionEnabled]);

  const toggleIndicator = useCallback((next: Exclude<IndicatorDirection, "off">) => {
    setIndicator((current) => current === next ? "off" : next);
    setMessage(`${next === "left" ? "Left" : "Right"} indicator ${indicator === next ? "cancelled" : "on"}`);
    navigator.vibrate?.([22, 35, 22]);
  }, [indicator]);

  const beginIndicatorGesture = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    indicatorGestureRef.current = { pointerId: event.pointerId, startY: event.clientY };
    setMessage("Swipe up or down with your left thumb");
  };

  const finishIndicatorGesture = (event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = indicatorGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const travel = event.clientY - gesture.startY;
    indicatorGestureRef.current = null;
    if (Math.abs(travel) < 34) {
      setMessage("Swipe a little further to signal");
      return;
    }
    toggleIndicator(travel > 0 ? "left" : "right");
  };

  const cancelIndicatorGesture = () => {
    indicatorGestureRef.current = null;
  };

  const setBrakeGrip = (side: GripSide, pressed: boolean) => {
    const next = { ...brakeGripsRef.current, [side]: pressed };
    brakeGripsRef.current = next;
    setBrakeGripsState(next);
    const active = next.left && next.right;
    setBraking(active);
    if (active) {
      setMessage("Brake applied — hold both grips");
      navigator.vibrate?.(45);
    } else if (braking) {
      setMessage("Brake released");
    }
  };

  const centreControls = () => {
    setSteering(0);
    setIndicator("off");
    setBraking(false);
    brakeGripsRef.current = { left: false, right: false };
    setBrakeGripsState({ left: false, right: false });
    baselineRef.current = null;
    setMessage(motionEnabled ? "Controls centred — turn the phone" : "Controls centred");
    navigator.vibrate?.(18);
  };

  const steerTo = (angle: number) => {
    setSteering(angle);
    setMessage(angle < 0 ? "Touch steering left" : "Touch steering right");
    navigator.vibrate?.(20);
  };

  return (
    <main className="min-h-[100svh] bg-[#0d1a15] p-3 text-white select-none sm:p-4">
      <header className="mx-auto flex max-w-5xl items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-2xl bg-[#c9ff4a] text-[#10221b]"><Gauge size={21} /></div>
          <div><p className="text-[9px] font-bold uppercase tracking-[.2em] text-white/40">Automatic · Landscape gamepad</p><p className="font-display text-base font-black sm:text-lg">Road<span className="text-[#c9ff4a]">Ready</span></p></div>
        </div>
        <div className="flex items-center gap-2">
          <span className={`rounded-full px-3 py-2 text-[9px] font-black tracking-[.14em] ${connectionState === "live" ? "bg-[#c9ff4a] text-[#10221b]" : connectionState === "offline" ? "bg-[#ff7146]" : "bg-white/8 text-white/50"}`}>{connectionState === "live" ? "LIVE" : connectionState === "offline" ? "OFFLINE" : "CONNECTING"}</span>
          <span className="hidden rounded-full bg-white/8 px-3 py-2 text-[9px] font-black tracking-[.14em] text-[#c9ff4a] sm:inline">{session}</span>
        </div>
      </header>

      <section className="mx-auto mt-3 grid max-w-5xl gap-3 landscape:grid-cols-[minmax(145px,.72fr)_minmax(270px,1.55fr)_minmax(150px,.76fr)]">
        <div
          className={`touch-none rounded-[26px] border p-4 transition ${indicator !== "off" ? "border-[#c9ff4a]/65 bg-[#c9ff4a]/10" : "border-white/10 bg-[#14271f]"}`}
          onPointerDown={beginIndicatorGesture}
          onPointerUp={finishIndicatorGesture}
          onPointerCancel={cancelIndicatorGesture}
        >
          <p className="text-[9px] font-black uppercase tracking-[.16em] text-white/35">Left thumb stalk</p>
          <div className="mt-3 grid min-h-40 place-items-center rounded-2xl border border-dashed border-white/15 bg-black/10 landscape:h-[calc(100svh-310px)] landscape:min-h-40">
            <div className="text-center">
              <ArrowUp className={`mx-auto ${indicator === "right" ? "text-[#c9ff4a]" : "text-white/50"}`} size={32} />
              <p className="mt-1 text-xs font-black">SWIPE UP · RIGHT</p>
              <div className="mx-auto my-4 h-12 w-1 rounded-full bg-white/15" />
              <p className="mb-1 text-xs font-black">SWIPE DOWN · LEFT</p>
              <ArrowDown className={`mx-auto ${indicator === "left" ? "text-[#c9ff4a]" : "text-white/50"}`} size={32} />
            </div>
          </div>
        </div>

        <div className="rounded-[28px] bg-[#14271f] p-4 shadow-[0_24px_70px_rgba(0,0,0,.32)]">
          <div className="flex items-center justify-between gap-3"><span className="text-xs font-bold text-white/45">{message}</span><span className="shrink-0 text-sm font-black text-[#c9ff4a]">{steering > 4 ? `RIGHT ${steering}°` : steering < -4 ? `LEFT ${Math.abs(steering)}°` : "CENTRED"}</span></div>
          <div className="relative mx-auto mt-3 grid aspect-[16/8] max-h-[42vh] min-h-40 place-items-center overflow-hidden rounded-[24px] border border-white/10 bg-[#09130f] landscape:h-[calc(100svh-310px)] landscape:aspect-auto">
            <div className="absolute inset-0 opacity-30 [background:radial-gradient(circle_at_center,#315142_0,transparent_58%)]" />
            <div className="relative text-center">
              <Smartphone className="mx-auto text-white/25" size={42} style={{ transform: `rotate(${90 + steering}deg)`, transition: "transform 100ms linear" }} />
              <p className="mt-4 font-display text-4xl font-black">{steering > 0 ? "+" : ""}{steering}°</p>
              <p className="mt-1 text-[10px] font-black uppercase tracking-[.16em] text-white/35">Turn the whole phone like a wheel</p>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button onPointerDown={() => steerTo(-32)} onPointerUp={() => setSteering(0)} onPointerCancel={() => setSteering(0)} className="touch-none rounded-2xl border border-white/10 bg-white/7 py-3 text-xs font-black"><ArrowLeft className="mx-auto mb-1" size={18} />TOUCH FALLBACK</button>
            <button onPointerDown={() => steerTo(32)} onPointerUp={() => setSteering(0)} onPointerCancel={() => setSteering(0)} className="touch-none rounded-2xl border border-white/10 bg-white/7 py-3 text-xs font-black"><ArrowRight className="mx-auto mb-1" size={18} />TOUCH FALLBACK</button>
          </div>
        </div>

        <div className="flex flex-col gap-3 rounded-[26px] border border-white/10 bg-[#14271f] p-4">
          <div><p className="text-[9px] font-black uppercase tracking-[.16em] text-white/35">Motion steering</p><h2 className="mt-1 text-xl font-black leading-tight">{motionAccess === "needs-https" ? "Touch mode only on this link." : "Hold landscape. Turn naturally."}</h2><p className="mt-2 text-xs leading-5 text-white/40">{motionAccess === "needs-https" ? "This controller is using HTTP, so iPhone blocks its steering sensor. Use the touch fallback until an HTTPS link is enabled." : "Tap once to grant sensor permission, then keep the phone level and rotate it like a wheel."}</p></div>
          <button disabled={motionAccess !== "available"} onClick={enableMotion} className={`mt-auto flex items-center justify-center gap-2 rounded-full px-4 py-4 text-xs font-black disabled:cursor-not-allowed ${motionAccess === "needs-https" ? "bg-[#ffb24a]/15 text-[#ffb24a]" : motionEnabled ? "bg-white/10 text-[#c9ff4a]" : "bg-[#c9ff4a] text-[#10221b]"}`}><RotateCcw size={16} />{motionAccess === "needs-https" ? "HTTPS required for motion" : motionEnabled ? "Recalibrate wheel" : "Enable motion steering"}</button>
          <button onClick={centreControls} className="rounded-full border border-white/15 px-4 py-3 text-xs font-black">Centre all controls</button>
        </div>
      </section>

      <section className="mx-auto mt-3 grid max-w-5xl grid-cols-2 gap-3">
        {(["left", "right"] as GripSide[]).map((side) => (
          <button
            key={side}
            aria-label={`${side === "left" ? "Left" : "Right"} brake grip`}
            onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); setBrakeGrip(side, true); }}
            onPointerUp={() => setBrakeGrip(side, false)}
            onPointerCancel={() => setBrakeGrip(side, false)}
            onContextMenu={(event) => event.preventDefault()}
            className={`touch-none rounded-[22px] border py-4 transition ${brakeGrips[side] || braking ? "scale-[.98] border-[#ff7146] bg-[#ff7146]" : "border-white/10 bg-white/7"}`}
          >
            <ShieldCheck className="mx-auto mb-1" size={20} /><span className="text-xs font-black">HOLD {side.toUpperCase()} GRIP</span>
          </button>
        ))}
      </section>
      <p className="mx-auto mt-2 max-w-3xl text-center text-[10px] leading-4 text-white/35">Automatic car · Brake: hold both bottom grips together · Signal: swipe down for left, up for right · Motion steering requires HTTPS.</p>
    </main>
  );
}
