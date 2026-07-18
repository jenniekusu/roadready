"use client";

import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Circle,
  CircleStop,
  Gauge,
  Keyboard,
  RotateCcw,
  ShieldAlert,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CameraAnalyser, CameraStatus, MotionSignal, SignalDirection } from "./camera-analyser";
import { RoadScene, RoadScenario } from "./road-scene";
import type { IndicatorDirection } from "@/lib/controller-store";

type TestStatus = "setup" | "running" | "complete";
type ExpectationKind = "head" | "steering" | "indicator" | "brake";

interface Expectation {
  id: string;
  label: string;
  shortLabel: string;
  kind: ExpectationKind;
  direction?: SignalDirection;
  serious?: boolean;
}

interface TestStep extends RoadScenario {
  spoken: string;
  hint: string;
  clipIndex: number;
  durationMs: number;
  expectations: Expectation[];
}

interface StepResult {
  stepIndex: number;
  passed: string[];
  missed: Expectation[];
}

interface FeedbackItem {
  id: number;
  tone: "success" | "warning" | "info";
  message: string;
}

interface DriveInput {
  steering: number;
  indicator: IndicatorDirection;
  braking: boolean;
}

interface RemoteDriveInput extends DriveInput {
  connected: boolean;
  updatedAt: number;
}

const SESSION_CODE = "DRIVE24";

const ROUTE_LIBRARY: TestStep[] = [
  {
    title: "Settle into the route",
    spoken: "Join the road and build a safe view ahead.",
    hint: "Establish a steady position",
    clipIndex: 0,
    durationMs: 10_000,
    routeLabel: "Urban road ahead",
    visualCue: "Settle into the traffic flow",
    direction: "forward",
    environment: "suburb",
    expectations: [],
  },
  {
    title: "Traffic building ahead",
    spoken: "Keep a safe following distance as traffic builds.",
    hint: "Read the traffic ahead",
    clipIndex: 0,
    durationMs: 16_000,
    routeLabel: "Bus traffic ahead",
    visualCue: "Create a safe following gap",
    direction: "forward",
    environment: "junction",
    expectations: [{ id: "city-gap-brake", label: "Following gap controlled", shortLabel: "Control the gap", kind: "brake", serious: true }],
  },
  {
    title: "Pedestrian and side-road scan",
    spoken: "Scan both pavements and side roads.",
    hint: "Keep an active view around the road",
    clipIndex: 0,
    durationMs: 14_000,
    routeLabel: "Shops and side roads",
    visualCue: "Scan the pavements and follow the road",
    direction: "forward",
    environment: "junction",
    expectations: [
      { id: "city-left-check", label: "Left pavement checked", shortLabel: "Scan left", kind: "head", direction: "left" },
      { id: "city-right-check", label: "Right side road checked", shortLabel: "Scan right", kind: "head", direction: "right", serious: true },
      { id: "city-left-curve", label: "Road line followed smoothly", shortLabel: "Follow the road", kind: "steering", direction: "left" },
    ],
  },
  {
    title: "Following city traffic",
    spoken: "Keep your distance behind the bus and traffic.",
    hint: "Leave room to stop",
    clipIndex: 0,
    durationMs: 16_000,
    routeLabel: "Traffic ahead",
    visualCue: "Maintain a safe gap",
    direction: "forward",
    environment: "suburb",
    expectations: [{ id: "bus-gap-brake", label: "Safe gap maintained", shortLabel: "Control the gap", kind: "brake" }],
  },
  {
    title: "Wet town-centre traffic", spoken: "Adjust for the wet road and meeting traffic.", hint: "Scan both sides and create space", clipIndex: 0, durationMs: 30_000,
    routeLabel: "Wet road and oncoming traffic", visualCue: "Read the road surface and meeting traffic", direction: "forward", environment: "village",
    expectations: [
      { id: "wet-road-left-check", label: "Left-side hazards checked", shortLabel: "Scan left", kind: "head", direction: "left" },
      { id: "wet-road-right-check", label: "Oncoming traffic checked", shortLabel: "Scan right", kind: "head", direction: "right" },
      { id: "wet-road-brake", label: "Speed adjusted for wet traffic", shortLabel: "Adjust speed", kind: "brake", serious: true },
    ],
  },

  {
    title: "Narrow residential road", spoken: "Meet the oncoming traffic with care.", hint: "Leave clearance from parked vehicles", clipIndex: 1, durationMs: 24_000,
    routeLabel: "Oncoming traffic", visualCue: "Hold back and leave a safe gap", direction: "forward", environment: "village",
    expectations: [{ id: "narrow-road-brake", label: "Safe gap created for traffic", shortLabel: "Hold back", kind: "brake" }],
  },
  {
    title: "Traffic building ahead", spoken: "Keep your distance and be ready to stop.", hint: "Read the brake lights ahead", clipIndex: 1, durationMs: 24_000,
    routeLabel: "Queue ahead", visualCue: "Keep distance — traffic is slowing", direction: "forward", environment: "suburb",
    expectations: [{ id: "queue-brake", label: "Following distance controlled", shortLabel: "Ease off", kind: "brake" }],
  },
  {
    title: "Slow road marking", spoken: "Reduce speed for the junction area.", hint: "Scan the side roads", clipIndex: 1, durationMs: 22_000,
    routeLabel: "SLOW marking ahead", visualCue: "Slow down and scan the junction", direction: "forward", environment: "junction",
    expectations: [
      { id: "slow-marking-brake", label: "Speed reduced at the marking", shortLabel: "Slow down", kind: "brake" },
      { id: "slow-marking-right", label: "Right side road checked", shortLabel: "Look right", kind: "head", direction: "right" },
    ],
  },
  {
    title: "Town-centre junction", spoken: "Cross only when the junction is clear.", hint: "Do not block the yellow box", clipIndex: 1, durationMs: 22_000,
    routeLabel: "Keep the junction clear", visualCue: "Yellow box — wait for space beyond", direction: "forward", environment: "junction",
    expectations: [{ id: "box-junction-brake", label: "Junction kept clear", shortLabel: "Wait for space", kind: "brake", serious: true }],
  },
  {
    title: "Busy high street", spoken: "Continue ahead and watch for pedestrians.", hint: "Scan shop fronts and side roads", clipIndex: 1, durationMs: 28_000,
    routeLabel: "Continue through shops", visualCue: "Pedestrians and side roads — keep scanning", direction: "forward", environment: "village",
    expectations: [
      { id: "high-street-left", label: "Left pavement scanned", shortLabel: "Scan left", kind: "head", direction: "left" },
      { id: "high-street-right", label: "Right pavement scanned", shortLabel: "Scan right", kind: "head", direction: "right" },
    ],
  },

  {
    title: "Meeting traffic", spoken: "Hold back for the oncoming vehicle.", hint: "Use the available passing space", clipIndex: 2, durationMs: 28_000,
    routeLabel: "Narrow road ahead", visualCue: "Oncoming car — hold back safely", direction: "forward", environment: "village",
    expectations: [{ id: "meeting-traffic-brake", label: "Oncoming vehicle given space", shortLabel: "Hold back", kind: "brake" }],
  },
  {
    title: "Parked-car corridor", spoken: "Keep a safe clearance from the parked cars.", hint: "Watch for opening doors", clipIndex: 2, durationMs: 26_000,
    routeLabel: "Parked cars both sides", visualCue: "Leave clearance and scan for doors", direction: "forward", environment: "suburb",
    expectations: [{ id: "parked-cars-left", label: "Parked-car zone observed", shortLabel: "Scan left", kind: "head", direction: "left" }],
  },
  {
    title: "Side roads and driveways", spoken: "Scan the side roads as you continue.", hint: "Look for emerging vehicles", clipIndex: 2, durationMs: 28_000,
    routeLabel: "Multiple side roads", visualCue: "Scan right for emerging traffic", direction: "forward", environment: "suburb",
    expectations: [{ id: "driveways-right", label: "Right-side hazards checked", shortLabel: "Look right", kind: "head", direction: "right" }],
  },
  {
    title: "Another oncoming vehicle", spoken: "Adjust your speed and create space.", hint: "Do not squeeze through", clipIndex: 2, durationMs: 22_000,
    routeLabel: "Passing space is limited", visualCue: "Ease off — let the vehicle pass", direction: "forward", environment: "village",
    expectations: [{ id: "second-meeting-brake", label: "Passing space managed safely", shortLabel: "Ease off", kind: "brake" }],
  },
  {
    title: "Clear road ahead", spoken: "Continue ahead and rebuild your position.", hint: "Return smoothly after the hazard", clipIndex: 2, durationMs: 16_000,
    routeLabel: "Continue straight", visualCue: "Road clear — centre the steering", direction: "forward", environment: "suburb", expectations: [],
  },

  {
    title: "High-street crossing", spoken: "Reduce speed for the pedestrian crossing.", hint: "Be ready for pedestrians", clipIndex: 3, durationMs: 24_000,
    routeLabel: "Crossing ahead", visualCue: "Pedestrian crossing — slow and scan", direction: "forward", environment: "village",
    expectations: [
      { id: "crossing-brake", label: "Speed reduced for crossing", shortLabel: "Slow down", kind: "brake", serious: true },
      { id: "crossing-left", label: "Left pavement checked", shortLabel: "Scan left", kind: "head", direction: "left" },
    ],
  },
  {
    title: "Road bends left", spoken: "Follow the road to the left.", hint: "Steer smoothly through the bend", clipIndex: 3, durationMs: 24_000,
    routeLabel: "Follow the left bend", visualCue: "Smooth left steering through the bend", direction: "left", environment: "junction",
    expectations: [{ id: "town-bend-steer", label: "Left bend followed smoothly", shortLabel: "Steer left", kind: "steering", direction: "left" }],
  },
  {
    title: "Speed humps", spoken: "Reduce speed for the speed humps.", hint: "Brake before, not on, the hump", clipIndex: 3, durationMs: 24_000,
    routeLabel: "Traffic calming", visualCue: "Speed humps — brake before each one", direction: "forward", environment: "suburb",
    expectations: [{ id: "speed-hump-brake", label: "Speed controlled before humps", shortLabel: "Brake early", kind: "brake" }],
  },
  {
    title: "Residential hazard scan", spoken: "Continue ahead and scan the parked vehicles.", hint: "Watch the side roads", clipIndex: 3, durationMs: 28_000,
    routeLabel: "Residential street", visualCue: "Parked cars and side roads — keep scanning", direction: "forward", environment: "suburb",
    expectations: [
      { id: "residential-left", label: "Left-side hazards checked", shortLabel: "Scan left", kind: "head", direction: "left" },
      { id: "residential-right", label: "Right-side hazards checked", shortLabel: "Scan right", kind: "head", direction: "right" },
    ],
  },
  {
    title: "Junction at the end", spoken: "At the junction, prepare to turn left.", hint: "Observe, signal, then steer", clipIndex: 3, durationMs: 20_000,
    routeLabel: "Turn left at the junction", visualCue: "Junction ahead — signal and turn left", direction: "left", environment: "junction",
    expectations: [
      { id: "final-left-observation", label: "Junction observed", shortLabel: "Look right", kind: "head", direction: "right", serious: true },
      { id: "final-left-signal", label: "Left indicator used", shortLabel: "Signal left", kind: "indicator", direction: "left" },
      { id: "final-left-steer", label: "Left turn completed", shortLabel: "Steer left", kind: "steering", direction: "left" },
    ],
  },
];

// MVP: one continuous 86-second route. The five entries are silent scoring
// windows inside the same video, not separate user-facing stages.
const STEPS = ROUTE_LIBRARY.slice(0, 5);

function speak(text: string) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 0.94;
  utterance.pitch = 0.92;
  utterance.lang = "en-GB";
  window.speechSynthesis.speak(utterance);
}

function useMockTest() {
  const [status, setStatus] = useState<TestStatus>("setup");
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>("idle");
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [demoAssist, setDemoAssist] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [passed, setPassed] = useState<string[]>([]);
  const [results, setResults] = useState<StepResult[]>([]);
  const [feedback, setFeedback] = useState<FeedbackItem[]>([
    { id: 0, tone: "info", message: "Pair your phone, enable the camera, then follow the road." },
  ]);
  const [stepKey, setStepKey] = useState(0);
  const [controllerUrl, setControllerUrl] = useState("");
  const [remoteInput, setRemoteInput] = useState<RemoteDriveInput>({ steering: 0, indicator: "off", braking: false, connected: false, updatedAt: 0 });
  const [localInput, setLocalInput] = useState<DriveInput>({ steering: 0, indicator: "off", braking: false });
  const passedRef = useRef<string[]>([]);
  const advancingRef = useRef(false);
  const nextFeedbackId = useRef(1);
  const currentStep = STEPS[stepIndex];
  const driveInput: DriveInput = remoteInput.connected ? remoteInput : localInput;

  useEffect(() => { passedRef.current = passed; }, [passed]);

  useEffect(() => {
    void fetch("/api/host")
      .then((response) => response.json())
      .then((data: { origin: string }) => setControllerUrl(`${data.origin}/controller?session=${SESSION_CODE}`))
      .catch(() => setControllerUrl(`${window.location.origin}/controller?session=${SESSION_CODE}`));
  }, []);

  useEffect(() => {
    const poll = () => {
      void fetch(`/api/controller/${SESSION_CODE}`, { cache: "no-store" })
        .then((response) => response.json())
        .then((data: RemoteDriveInput) => setRemoteInput(data))
        .catch(() => setRemoteInput((current) => ({ ...current, connected: false })));
    };
    poll();
    const timer = window.setInterval(poll, 250);
    return () => window.clearInterval(timer);
  }, []);

  const addFeedback = useCallback((message: string, tone: FeedbackItem["tone"] = "success") => {
    const item = { id: nextFeedbackId.current++, tone, message };
    setFeedback((items) => [item, ...items].slice(0, 4));
  }, []);

  const registerExpectation = useCallback((kind: ExpectationKind, direction?: SignalDirection) => {
    if (status !== "running") return;
    const match = STEPS[stepIndex].expectations.find((expectation) =>
      expectation.kind === kind && (!expectation.direction || expectation.direction === direction) && !passedRef.current.includes(expectation.id),
    );
    if (!match) return;
    passedRef.current = [...passedRef.current, match.id];
    setPassed(passedRef.current);
    addFeedback(match.label);
  }, [addFeedback, status, stepIndex]);

  const registerMotion = useCallback((signal: MotionSignal) => {
    if (signal.kind === "head") registerExpectation("head", signal.direction);
    if (signal.kind === "gesture") registerExpectation("indicator", signal.direction);
  }, [registerExpectation]);

  useEffect(() => {
    if (driveInput.steering < -17) registerExpectation("steering", "left");
    if (driveInput.steering > 17) registerExpectation("steering", "right");
    if (driveInput.indicator !== "off") registerExpectation("indicator", driveInput.indicator);
    if (driveInput.braking) registerExpectation("brake");
  }, [driveInput.braking, driveInput.indicator, driveInput.steering, registerExpectation]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      if (event.key === "ArrowLeft") setLocalInput((input) => ({ ...input, steering: -32 }));
      if (event.key === "ArrowRight") setLocalInput((input) => ({ ...input, steering: 32 }));
      if (event.key.toLowerCase() === "q") setLocalInput((input) => ({ ...input, indicator: input.indicator === "left" ? "off" : "left" }));
      if (event.key.toLowerCase() === "e") setLocalInput((input) => ({ ...input, indicator: input.indicator === "right" ? "off" : "right" }));
      if (event.code === "Space") setLocalInput((input) => ({ ...input, braking: true }));
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") setLocalInput((input) => ({ ...input, steering: 0 }));
      if (event.code === "Space") setLocalInput((input) => ({ ...input, braking: false }));
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => { window.removeEventListener("keydown", onKeyDown); window.removeEventListener("keyup", onKeyUp); };
  }, []);

  const finishStep = useCallback(() => {
    if (status !== "running" || advancingRef.current) return;
    advancingRef.current = true;
    const step = STEPS[stepIndex];
    const captured = [...passedRef.current];
    const missed = step.expectations.filter((expectation) => !captured.includes(expectation.id));
    setResults((previous) => [...previous, { stepIndex, passed: captured, missed }]);
    missed.forEach((item) => addFeedback(`Missing: ${item.shortLabel}`, item.serious ? "warning" : "info"));

    if (stepIndex === STEPS.length - 1) {
      window.setTimeout(() => {
        setStatus("complete");
        if (voiceEnabled) speak("The test is complete. Your report is ready.");
      }, 650);
      return;
    }

    const next = stepIndex + 1;
    advancingRef.current = false;
    passedRef.current = [];
    setPassed([]);
    setLocalInput({ steering: 0, indicator: "off", braking: false });
    setStepIndex(next);
    setStepKey((value) => value + 1);
    if (voiceEnabled) speak(STEPS[next].spoken);
  }, [addFeedback, status, stepIndex, voiceEnabled]);

  useEffect(() => {
    if (status !== "running") return;
    const timer = window.setTimeout(finishStep, demoAssist ? 8_000 : currentStep.durationMs);
    return () => window.clearTimeout(timer);
  }, [currentStep.durationMs, demoAssist, finishStep, status, stepKey]);

  useEffect(() => {
    if (status !== "running" || !demoAssist) return;
    const timers = currentStep.expectations.map((expectation, index) => window.setTimeout(() => {
      registerExpectation(expectation.kind, expectation.direction);
      if (expectation.kind === "steering") setLocalInput((input) => ({ ...input, steering: expectation.direction === "left" ? -30 : 30 }));
      if (expectation.kind === "indicator") setLocalInput((input) => ({ ...input, indicator: expectation.direction as IndicatorDirection }));
      if (expectation.kind === "brake") setLocalInput((input) => ({ ...input, braking: true }));
    }, 1200 + index * 1050));
    return () => timers.forEach(window.clearTimeout);
  }, [currentStep, demoAssist, registerExpectation, status, stepKey]);

  const start = useCallback(() => {
    if (cameraStatus !== "ready" && !demoAssist) {
      addFeedback("Enable the camera or switch on Demo assist first.", "warning");
      return;
    }
    advancingRef.current = false;
    passedRef.current = [];
    setResults([]); setStepIndex(0); setPassed([]); setStatus("running");
    setLocalInput({ steering: 0, indicator: "off", braking: false });
    setStepKey((value) => value + 1);
    setFeedback([{ id: nextFeedbackId.current++, tone: "info", message: "Route started — read the road and drive safely." }]);
    if (voiceEnabled) speak(STEPS[0].spoken);
  }, [addFeedback, cameraStatus, demoAssist, voiceEnabled]);

  const reset = useCallback(() => {
    window.speechSynthesis?.cancel();
    advancingRef.current = false;
    passedRef.current = [];
    setStatus("setup"); setStepIndex(0); setPassed([]); setResults([]);
    setLocalInput({ steering: 0, indicator: "off", braking: false });
    setFeedback([{ id: nextFeedbackId.current++, tone: "info", message: "Ready for another route." }]);
  }, []);

  const toggleVoice = useCallback(() => {
    setVoiceEnabled((enabled) => {
      const next = !enabled;
      if (next && status === "running") speak(currentStep.spoken);
      if (!next) window.speechSynthesis?.cancel();
      return next;
    });
  }, [currentStep.spoken, status]);

  const summary = useMemo(() => {
    const missed = results.flatMap((result) => result.missed);
    const serious = missed.filter((item) => item.serious);
    const minor = missed.filter((item) => !item.serious);
    const score = Math.max(0, 100 - serious.length * 18 - minor.length * 6);
    return { score, serious, minor, passed: score >= 75 && serious.length === 0 };
  }, [results]);

  const liveScore = Math.max(0, 100 - results.flatMap((result) => result.missed).reduce((sum, item) => sum + (item.serious ? 18 : 6), 0));
  const segmentCueIndex = STEPS.slice(0, stepIndex + 1).filter((step) => step.clipIndex === currentStep.clipIndex).length;
  const segmentCueTotal = STEPS.filter((step) => step.clipIndex === currentStep.clipIndex).length;

  return {
    status, cameraStatus, setCameraStatus, voiceEnabled, toggleVoice, demoAssist, setDemoAssist,
    stepIndex, currentStep, stepKey, segmentCueIndex, segmentCueTotal, passed, results, feedback, liveScore, summary,
    controllerUrl, phoneConnected: remoteInput.connected, driveInput, localInput, setLocalInput,
    start, reset, finishStep, registerMotion,
  };
}

type TestController = ReturnType<typeof useMockTest>;

function Brand({ inverse = false }: { inverse?: boolean }) {
  return <div className="flex items-center gap-3"><div className={`roadready-mark grid h-11 w-11 place-items-center rounded-[15px] ${inverse ? "bg-[#c9ff4a] text-[#10221b]" : "bg-[#10221b] text-[#c9ff4a]"}`}><Gauge size={23} strokeWidth={2.8} /></div><div><p className="text-[9px] font-black uppercase tracking-[.24em] opacity-45">AI mock driving test</p><p className="font-display text-[21px] font-black tracking-[-.05em]">Road<span className="text-[#c9ff4a]">Ready</span><span className="ml-1 text-[#ff7146]">•</span></p></div></div>;
}

function Toggle({ enabled, onChange, label, detail, inverse = false }: { enabled: boolean; onChange: () => void; label: string; detail?: string; inverse?: boolean }) {
  return <button onClick={onChange} className={`flex items-center gap-3 rounded-full px-4 py-2.5 text-xs font-bold ${inverse ? "bg-white/10 text-white" : "border border-[#10221b]/12 bg-white/75"}`}><span className={`relative h-5 w-9 rounded-full transition ${enabled ? "bg-[#c9ff4a]" : inverse ? "bg-white/25" : "bg-[#10221b]/20"}`}><span className={`absolute top-0.5 h-4 w-4 rounded-full bg-[#10221b] transition ${enabled ? "left-[18px]" : "left-0.5"}`} /></span>{label}{detail && <span className="opacity-40">{detail}</span>}</button>;
}

function PairPhone({ controller, compact = false }: { controller: TestController; compact?: boolean }) {
  return (
    <div className={`rounded-[24px] border p-4 ${controller.phoneConnected ? "border-[#c9ff4a]/40 bg-[#c9ff4a]/10" : "border-white/10 bg-white/[.055]"}`}>
      <div className="flex items-center gap-4">
        {!compact && controller.controllerUrl && <div className="shrink-0 rounded-xl bg-white p-2"><QRCodeSVG value={controller.controllerUrl} size={76} fgColor="#10221b" /></div>}
        <div className="min-w-0 flex-1"><p className="mb-1 flex items-center gap-2 text-[10px] font-black uppercase tracking-[.17em] opacity-45"><Smartphone size={13} /> Phone steering</p><p className="text-sm font-black">{controller.phoneConnected ? "Controller connected" : compact ? "Scan the QR on setup" : "Scan to pair your phone"}</p><p className="mt-1 truncate text-[10px] opacity-40">Session {SESSION_CODE}</p></div>
        <span className={`h-2.5 w-2.5 rounded-full ${controller.phoneConnected ? "bg-[#c9ff4a] shadow-[0_0_12px_#c9ff4a]" : "bg-white/25"}`} />
      </div>
    </div>
  );
}

function StartButton({ controller, light = false }: { controller: TestController; light?: boolean }) {
  const enabled = controller.cameraStatus === "ready" || controller.demoAssist;
  return <button onClick={controller.start} disabled={!enabled} className={`group flex items-center justify-center gap-3 rounded-full px-7 py-4 text-sm font-black transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-35 ${light ? "bg-[#c9ff4a] text-[#10221b]" : "bg-[#10221b] text-white"}`}>Start route<span className={`grid h-7 w-7 place-items-center rounded-full ${light ? "bg-[#10221b] text-[#c9ff4a]" : "bg-[#c9ff4a] text-[#10221b]"}`}><ChevronRight size={17} /></span></button>;
}

function StepChecks({ controller, dark = false }: { controller: TestController; dark?: boolean }) {
  return <div className="space-y-2">{controller.currentStep.expectations.map((item) => { const done = controller.passed.includes(item.id); return <div key={item.id} className={`flex items-center justify-between rounded-2xl px-4 py-3 transition ${done ? "bg-[#c9ff4a] text-[#10221b]" : dark ? "bg-white/[.06] text-white/55" : "bg-[#10221b]/[.045]"}`}><div className="flex items-center gap-3"><span className={`grid h-6 w-6 place-items-center rounded-full ${done ? "bg-[#10221b] text-[#c9ff4a]" : "border border-current/20"}`}>{done ? <Check size={14} strokeWidth={3} /> : <Circle size={7} fill="currentColor" className="opacity-25" />}</span><span className="text-sm font-bold">{item.shortLabel}</span></div><span className="text-[9px] font-black uppercase tracking-[.13em] opacity-40">{item.kind}</span></div>; })}</div>;
}

function FeedbackRail({ controller, dark = false }: { controller: TestController; dark?: boolean }) {
  return <div className="space-y-2">{controller.feedback.slice(0, 3).map((item, index) => <div key={item.id} className={`feedback-in flex items-center gap-3 rounded-2xl px-4 py-3 text-xs ${index ? "opacity-50" : ""} ${dark ? "bg-white/[.06] text-white" : "border border-[#10221b]/8 bg-white/75"}`}><span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${item.tone === "success" ? "bg-[#c9ff4a] text-[#10221b]" : item.tone === "warning" ? "bg-[#ff7146] text-white" : dark ? "bg-white/10" : "bg-[#10221b]/8"}`}>{item.tone === "success" ? <Check size={14} strokeWidth={3} /> : item.tone === "warning" ? <ShieldAlert size={14} /> : <Sparkles size={13} />}</span><span className="font-bold">{item.message}</span></div>)}</div>;
}

function DesktopControls({ controller, dark = false }: { controller: TestController; dark?: boolean }) {
  const setSteer = (steering: number) => controller.setLocalInput((input) => ({ ...input, steering }));
  const toggleIndicator = (indicator: Exclude<IndicatorDirection, "off">) => controller.setLocalInput((input) => ({ ...input, indicator: input.indicator === indicator ? "off" : indicator }));
  return <div className={`flex flex-wrap items-center gap-2 rounded-2xl p-2 ${dark ? "bg-white/[.06]" : "border border-[#10221b]/10 bg-white/70"}`}><span className="flex items-center gap-2 px-2 text-[9px] font-black uppercase tracking-[.16em] opacity-35"><Keyboard size={14} /> Demo controls</span><button onPointerDown={() => setSteer(-30)} onPointerUp={() => setSteer(0)} className={`rounded-xl px-3 py-2 text-xs font-black ${dark ? "bg-white/10" : "bg-[#10221b]/7"}`}><ArrowLeft size={14} /></button><button onClick={() => toggleIndicator("left")} className={`rounded-xl px-3 py-2 text-xs font-black ${controller.localInput.indicator === "left" ? "bg-[#c9ff4a] text-[#10221b]" : dark ? "bg-white/10" : "bg-[#10221b]/7"}`}>Signal L</button><button onPointerDown={() => controller.setLocalInput((input) => ({ ...input, braking: true }))} onPointerUp={() => controller.setLocalInput((input) => ({ ...input, braking: false }))} className={`rounded-xl px-3 py-2 text-xs font-black ${controller.localInput.braking ? "bg-[#ff7146] text-white" : dark ? "bg-white/10" : "bg-[#10221b]/7"}`}><CircleStop size={14} /></button><button onClick={() => toggleIndicator("right")} className={`rounded-xl px-3 py-2 text-xs font-black ${controller.localInput.indicator === "right" ? "bg-[#c9ff4a] text-[#10221b]" : dark ? "bg-white/10" : "bg-[#10221b]/7"}`}>Signal R</button><button onPointerDown={() => setSteer(30)} onPointerUp={() => setSteer(0)} className={`rounded-xl px-3 py-2 text-xs font-black ${dark ? "bg-white/10" : "bg-[#10221b]/7"}`}><ArrowRight size={14} /></button></div>;
}

function Report({ controller, dark = false }: { controller: TestController; dark?: boolean }) {
  const { summary } = controller;
  return <main className={`dot-grid min-h-screen p-5 md:p-10 ${dark ? "bg-[#10221b] text-white" : "bg-[#f4f2ea] text-[#10221b]"}`}><div className="mx-auto max-w-5xl"><div className="mb-8 flex items-center justify-between"><Brand inverse={dark} /><button onClick={controller.reset} className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold ${dark ? "bg-white/10" : "bg-white"}`}><RotateCcw size={14} /> New route</button></div><div className={`overflow-hidden rounded-[34px] ${dark ? "bg-white/[.06]" : "border border-[#10221b]/10 bg-white/90 shadow-xl"}`}><div className={`grid gap-8 p-8 md:grid-cols-2 md:p-12 ${summary.passed ? "bg-[#c9ff4a] text-[#10221b]" : "bg-[#ff7146] text-white"}`}><div><p className="mb-7 text-xs font-black uppercase tracking-[.2em]">Scene test result</p><div className="flex items-center gap-5"><BadgeCheck size={55} /><h1 className="font-display text-7xl font-black uppercase">{summary.passed ? "Pass" : "Retry"}</h1></div></div><div className="flex items-end justify-between md:border-l md:border-current/20 md:pl-12"><div><p className="text-sm font-bold opacity-55">Overall score</p><p className="font-display text-8xl font-black leading-none">{summary.score}</p></div><p className="pb-2 text-lg font-black opacity-50">/100</p></div></div><div className="grid gap-8 p-8 md:grid-cols-2 md:p-12"><div><p className="mb-4 text-xs font-black uppercase tracking-[.2em] opacity-40">Examiner summary</p><h2 className="font-display text-5xl font-black leading-[.9]">{summary.passed ? "You read the road and acted safely." : "Build a clearer observation routine."}</h2><p className="mt-5 text-sm leading-6 opacity-55">The route combined visible road cues, observations, steering, signals and braking.</p></div><div className="space-y-3"><div className={`rounded-2xl p-5 ${dark ? "bg-white/[.06]" : "bg-[#f4f2ea]"}`}><p className="text-3xl font-black">{summary.minor.length}</p><p className="text-xs font-bold opacity-45">Driving faults</p></div><div className={`rounded-2xl p-5 ${dark ? "bg-white/[.06]" : "bg-[#f4f2ea]"}`}><p className="text-3xl font-black">{summary.serious.length}</p><p className="text-xs font-bold opacity-45">Serious faults</p></div><button onClick={controller.reset} className={`flex w-full items-center justify-center gap-2 rounded-full py-4 text-sm font-black ${dark ? "bg-[#c9ff4a] text-[#10221b]" : "bg-[#10221b] text-white"}`}><RotateCcw size={16} /> Drive again</button></div></div></div></div></main>;
}

function VariantA({ controller }: { controller: TestController }) {
  if (controller.status === "complete") return <Report controller={controller} dark />;
  return (
    <main className="roadready-shell min-h-screen pb-24 text-white">
      <header className="relative z-20 flex items-center justify-between border-b border-white/10 bg-[#07130f]/70 px-5 py-4 backdrop-blur-xl md:px-7">
        <Brand inverse />
        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-2 rounded-full border border-[#5c46ff]/35 bg-[#5c46ff]/15 px-4 py-2 text-[10px] font-black uppercase tracking-[.15em] text-[#c8beff] md:flex"><span className="h-2 w-2 animate-pulse rounded-full bg-[#c9ff4a]" /> Scene sync</div>
          <Toggle enabled={controller.demoAssist} onChange={() => controller.setDemoAssist((value) => !value)} label="Demo assist" inverse />
          <div className="rounded-full bg-[#c9ff4a] px-4 py-2 text-[#10221b]"><span className="font-display text-xl font-black">{controller.liveScore}</span><span className="ml-1 text-[9px] font-black uppercase tracking-widest">XP</span></div>
        </div>
      </header>

      <div className="relative z-10 grid min-h-[calc(100vh-76px)] gap-5 p-4 lg:grid-cols-[minmax(0,1fr)_350px] lg:p-5">
        <section className="roadready-road-frame relative min-h-[600px] overflow-hidden rounded-[36px] border border-white/15 bg-[#09110e] p-1.5 shadow-[0_35px_100px_rgba(0,0,0,.45)]">
          <RoadScene scenario={controller.currentStep} clipIndex={controller.currentStep.clipIndex} cueDurationMs={controller.currentStep.durationMs} steering={controller.driveInput.steering} indicator={controller.driveInput.indicator} braking={controller.driveInput.braking} running={controller.status === "running"} progressKey={controller.stepKey} voiceEnabled={controller.voiceEnabled} onVoiceToggle={controller.toggleVoice} />
        </section>

        <aside className="flex flex-col gap-4">
          <div className="h-[260px] overflow-hidden rounded-[28px] border border-white/10 bg-white/[.045] p-1"><CameraAnalyser compact active={controller.status === "running"} onSignal={controller.registerMotion} onStatusChange={controller.setCameraStatus} /></div>
          {controller.status === "setup" ? (
            <>
              <PairPhone controller={controller} />
              <div className="roadready-quest-card relative overflow-hidden rounded-[28px] border border-[#c9ff4a]/25 p-6">
                <div className="absolute -right-8 -top-10 font-display text-[130px] font-black leading-none text-white/[.035]">R</div>
                <p className="mb-3 text-[9px] font-black uppercase tracking-[.25em] text-[#c9ff4a]">Road quest 01 · UK urban route</p>
                <h1 className="font-display text-5xl font-black leading-[.84] tracking-[-.04em]">Ready for the road,<br /><span className="text-[#c9ff4a]">not just the test.</span></h1>
                <p className="mt-4 text-xs leading-5 text-white/50">One continuous 86-second front-POV route. Drive naturally: observations, steering, signals and braking are assessed silently in the background.</p>
                <div className="mt-5 flex flex-wrap gap-2"><Toggle enabled={controller.voiceEnabled} onChange={controller.toggleVoice} label="Voice" inverse /><StartButton controller={controller} light /></div>
              </div>
            </>
          ) : (
            <>
              <div className="rounded-[28px] border border-white/10 bg-[#13241d]/92 p-5 shadow-xl backdrop-blur-xl">
                <p className="text-[9px] font-black uppercase tracking-[.2em] text-[#c9ff4a]">Silent assessment · 86 second route</p>
                <h2 className="font-display mt-2 text-3xl font-black leading-[.95]">Read the road and drive naturally.</h2>
                <p className="mt-3 text-xs leading-5 text-white/45">No prompts or answers are shown during the drive. Your observations and controls are checked against the road events, then reported at the end.</p>
              </div>
              <PairPhone controller={controller} compact />
            </>
          )}
          {controller.status === "setup" && <div className="mt-auto"><FeedbackRail controller={controller} dark /></div>}
          <DesktopControls controller={controller} dark />
        </aside>
      </div>
    </main>
  );
}

function VariantD({ controller }: { controller: TestController }) {
  if (controller.status === "complete") return <Report controller={controller} dark />;
  return <main className="min-h-screen bg-[#0e1b16] pb-24 text-white"><header className="flex items-center justify-between border-b border-white/8 px-5 py-4 md:px-7"><Brand inverse /><div className="flex items-center gap-3"><Toggle enabled={controller.demoAssist} onChange={() => controller.setDemoAssist((value) => !value)} label="Demo assist" inverse /><span className="hidden rounded-full bg-white/8 px-4 py-2 text-xs font-bold text-white/45 md:inline">{controller.liveScore} points</span></div></header><div className="grid min-h-[calc(100vh-74px)] gap-4 p-4 xl:grid-cols-[minmax(0,1fr)_340px] xl:p-5"><section className="min-h-[580px]"><RoadScene scenario={controller.currentStep} clipIndex={controller.stepIndex} steering={controller.driveInput.steering} indicator={controller.driveInput.indicator} braking={controller.driveInput.braking} running={controller.status === "running"} progressKey={controller.stepKey} voiceEnabled={controller.voiceEnabled} onVoiceToggle={controller.toggleVoice} /></section><aside className="flex flex-col gap-4"><div className="h-[220px]"><CameraAnalyser compact active={controller.status === "running"} onSignal={controller.registerMotion} onStatusChange={controller.setCameraStatus} /></div>{controller.status === "setup" ? <><PairPhone controller={controller} /><div className="rounded-[24px] bg-white/[.06] p-5"><p className="mb-2 text-[10px] font-black uppercase tracking-[.18em] text-[#c9ff4a]">Scene-led test</p><h1 className="font-display text-4xl font-black leading-[.9]">Read the road. Show the examiner.</h1><p className="mt-3 text-xs leading-5 text-white/45">Four front-POV segments · 2 minutes each. Voice guidance is off by default.</p><div className="mt-5 flex flex-wrap gap-2"><Toggle enabled={controller.voiceEnabled} onChange={controller.toggleVoice} label="Voice" inverse /><StartButton controller={controller} light /></div></div></> : <><div className="rounded-[24px] bg-white/[.06] p-5"><div className="mb-4 flex items-center justify-between"><div><p className="text-[9px] font-black uppercase tracking-[.18em] text-white/35">Scene {controller.stepIndex + 1} / {STEPS.length} · 2 min</p><h2 className="font-display mt-1 text-3xl font-black leading-[.9]">{controller.currentStep.title}</h2></div><button onClick={controller.finishStep} className="rounded-full bg-white/8 px-3 py-2 text-[10px] font-black">Next clip</button></div><StepChecks controller={controller} dark /></div><PairPhone controller={controller} compact /></>}<div className="mt-auto"><FeedbackRail controller={controller} dark /></div><DesktopControls controller={controller} dark /></aside></div></main>;
}

function VariantB({ controller }: { controller: TestController }) {
  if (controller.status === "complete") return <Report controller={controller} />;
  return <main className="dot-grid min-h-screen bg-[#f4f2ea] p-4 pb-24 text-[#10221b] md:p-6"><header className="mx-auto mb-5 flex max-w-[1500px] items-center justify-between"><Brand /><div className="flex items-center gap-2"><Toggle enabled={controller.voiceEnabled} onChange={controller.toggleVoice} label="Voice" /><Toggle enabled={controller.demoAssist} onChange={() => controller.setDemoAssist((value) => !value)} label="Assist" /></div></header><div className="mx-auto grid max-w-[1500px] gap-4 xl:grid-cols-[250px_minmax(0,1fr)_300px]"><aside className="rounded-[28px] bg-white p-5"><p className="mb-5 text-[10px] font-black uppercase tracking-[.18em] opacity-35">Route timeline</p>{STEPS.map((step, index) => <div key={step.title} className="mb-5 flex gap-3"><span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-black ${index < controller.stepIndex ? "bg-[#c9ff4a]" : index === controller.stepIndex ? "bg-[#10221b] text-white" : "bg-[#10221b]/7 opacity-40"}`}>{index < controller.stepIndex ? <Check size={14} /> : index + 1}</span><div><p className={`text-sm font-black ${index !== controller.stepIndex ? "opacity-35" : ""}`}>{step.title}</p><p className="text-[10px] opacity-35">{step.routeLabel}</p></div></div>)}<PairPhone controller={controller} compact /></aside><section className="min-h-[650px]"><RoadScene scenario={controller.currentStep} clipIndex={controller.stepIndex} steering={controller.driveInput.steering} indicator={controller.driveInput.indicator} braking={controller.driveInput.braking} running={controller.status === "running"} progressKey={controller.stepKey} voiceEnabled={controller.voiceEnabled} onVoiceToggle={controller.toggleVoice} /></section><aside className="flex flex-col gap-4"><div className="h-[230px]"><CameraAnalyser compact active={controller.status === "running"} onSignal={controller.registerMotion} onStatusChange={controller.setCameraStatus} /></div>{controller.status === "setup" ? <><PairPhone controller={controller} /><StartButton controller={controller} /></> : <div className="rounded-[24px] bg-white p-5"><p className="mb-3 text-[10px] font-black uppercase tracking-[.18em] opacity-35">Examiner checks</p><StepChecks controller={controller} /></div>}<FeedbackRail controller={controller} /><DesktopControls controller={controller} /></aside></div></main>;
}

function VariantC({ controller }: { controller: TestController }) {
  if (controller.status === "complete") return <Report controller={controller} dark />;
  return <main className="min-h-screen bg-[#10221b] pb-24 text-white"><div className="relative min-h-screen p-4 md:p-6"><div className="absolute left-10 top-10 z-30"><Brand inverse /></div><div className="h-[calc(100vh-48px)] min-h-[700px]"><RoadScene scenario={controller.currentStep} clipIndex={controller.stepIndex} steering={controller.driveInput.steering} indicator={controller.driveInput.indicator} braking={controller.driveInput.braking} running={controller.status === "running"} progressKey={controller.stepKey} voiceEnabled={controller.voiceEnabled} onVoiceToggle={controller.toggleVoice} /></div><div className="absolute right-10 top-28 z-20 w-[290px] space-y-3"><div className="h-[190px]"><CameraAnalyser compact active={controller.status === "running"} onSignal={controller.registerMotion} onStatusChange={controller.setCameraStatus} /></div>{controller.status === "setup" ? <><PairPhone controller={controller} /><div className="flex gap-2"><Toggle enabled={controller.demoAssist} onChange={() => controller.setDemoAssist((value) => !value)} label="Assist" inverse /><StartButton controller={controller} light /></div></> : <div className="rounded-[24px] bg-[#10221b]/85 p-5 backdrop-blur"><p className="mb-3 text-[10px] font-black uppercase tracking-[.18em] text-white/40">Examiner checks</p><StepChecks controller={controller} dark /></div>}<FeedbackRail controller={controller} dark /></div><div className="absolute bottom-10 left-10 z-20"><DesktopControls controller={controller} dark /></div></div></main>;
}

const VARIANTS = [{ key: "A", name: "RoadReady quest" }, { key: "B", name: "Route dashboard" }, { key: "C", name: "Full-screen road" }, { key: "D", name: "Classic cockpit" }] as const;

function PrototypeSwitcher({ current, onChange }: { current: string; onChange: (value: string) => void }) {
  const index = Math.max(0, VARIANTS.findIndex((variant) => variant.key === current));
  const cycle = useCallback((delta: number) => onChange(VARIANTS[(index + delta + VARIANTS.length) % VARIANTS.length].key), [index, onChange]);
  useEffect(() => { const handler = (event: KeyboardEvent) => { if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return; if (event.key === "[") cycle(-1); if (event.key === "]") cycle(1); }; window.addEventListener("keydown", handler); return () => window.removeEventListener("keydown", handler); }, [cycle]);
  return <div className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/15 bg-[#0b1511]/95 p-1.5 text-white shadow-2xl backdrop-blur-xl"><button onClick={() => cycle(-1)} className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10" aria-label="Previous variant"><ChevronLeft size={18} /></button><div className="min-w-[190px] px-3 text-center"><p className="text-[9px] font-bold uppercase tracking-[.2em] text-white/35">UI prototype</p><p className="text-xs font-bold">{VARIANTS[index].key} — {VARIANTS[index].name}</p></div><button onClick={() => cycle(1)} className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10" aria-label="Next variant"><ChevronRight size={18} /></button></div>;
}

export function DriveExaminer() {
  const controller = useMockTest();
  const router = useRouter();
  const pathname = usePathname();
  const [variant, setVariant] = useState("A");
  useEffect(() => { const fromUrl = new URLSearchParams(window.location.search).get("variant")?.toUpperCase(); if (!VARIANTS.some((item) => item.key === fromUrl)) return; const timer = window.setTimeout(() => setVariant(fromUrl!), 0); return () => window.clearTimeout(timer); }, []);
  const changeVariant = useCallback((next: string) => { setVariant(next); const params = new URLSearchParams(window.location.search); params.set("variant", next); router.replace(`${pathname}?${params.toString()}`, { scroll: false }); }, [pathname, router]);
  return <>{variant === "A" && <VariantA controller={controller} />}{variant === "B" && <VariantB controller={controller} />}{variant === "C" && <VariantC controller={controller} />}{variant === "D" && <VariantD controller={controller} />}{process.env.NODE_ENV !== "production" && <PrototypeSwitcher current={variant} onChange={changeVariant} />}</>;
}
