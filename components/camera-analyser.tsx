"use client";

import { Camera, CameraOff, LoaderCircle, ScanFace } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

export type SignalDirection = "left" | "right" | "forward";
export type CameraStatus = "idle" | "loading" | "ready" | "error";

export interface MotionSignal {
  kind: "head" | "gesture";
  direction: SignalDirection;
  confidence: number;
}

interface CameraAnalyserProps {
  active: boolean;
  onSignal: (signal: MotionSignal) => void;
  onStatusChange: (status: CameraStatus) => void;
  compact?: boolean;
}

type VisionModule = typeof import("@mediapipe/tasks-vision");

export function CameraAnalyser({ active, onSignal, onStatusChange, compact = false }: CameraAnalyserProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationRef = useRef<number | null>(null);
  const detectorsRef = useRef<{
    face: Awaited<ReturnType<VisionModule["FaceLandmarker"]["createFromOptions"]>>;
    pose: Awaited<ReturnType<VisionModule["PoseLandmarker"]["createFromOptions"]>>;
  } | null>(null);
  const callbackRef = useRef(onSignal);
  const [status, setStatus] = useState<CameraStatus>("idle");
  const [detail, setDetail] = useState("Camera is off");
  const [headDirection, setHeadDirection] = useState<SignalDirection>("forward");
  const [gestureDirection, setGestureDirection] = useState<SignalDirection | null>(null);
  const neutralNoseRef = useRef<number | null>(null);
  const lastFaceSignalRef = useRef({ direction: "forward" as SignalDirection, at: 0 });
  const lastGestureRef = useRef({ direction: "forward" as SignalDirection, at: 0 });
  const wristTrailRef = useRef<Array<{ x: number; at: number }>>([]);

  useEffect(() => {
    callbackRef.current = onSignal;
  }, [onSignal]);

  const updateStatus = useCallback((next: CameraStatus, message: string) => {
    setStatus(next);
    setDetail(message);
    onStatusChange(next);
  }, [onStatusChange]);

  const stopCamera = useCallback(() => {
    if (animationRef.current) cancelAnimationFrame(animationRef.current);
    animationRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    try { detectorsRef.current?.face.close(); } catch { /* detector was already released */ }
    try { detectorsRef.current?.pose.close(); } catch { /* detector was already released */ }
    detectorsRef.current = null;
  }, []);

  const emit = useCallback((signal: MotionSignal) => {
    const now = performance.now();
    if (signal.kind === "head") {
      if (lastFaceSignalRef.current.direction === signal.direction && now - lastFaceSignalRef.current.at < 900) return;
      lastFaceSignalRef.current = { direction: signal.direction, at: now };
      setHeadDirection(signal.direction);
    } else {
      if (lastGestureRef.current.direction === signal.direction && now - lastGestureRef.current.at < 1200) return;
      lastGestureRef.current = { direction: signal.direction, at: now };
      setGestureDirection(signal.direction);
      window.setTimeout(() => setGestureDirection(null), 1000);
    }
    callbackRef.current(signal);
  }, []);

  const startCamera = useCallback(async () => {
    if (status === "loading" || status === "ready") return;
    stopCamera();
    updateStatus("loading", "Loading on-device vision…");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) throw new Error("Video element unavailable");
      video.srcObject = stream;
      await video.play();

      const vision = await import("@mediapipe/tasks-vision");
      const fileset = await vision.FilesetResolver.forVisionTasks("/mediapipe/wasm");
      const createDetectors = async (delegate?: "GPU") => {
        const baseOptions = (modelAssetPath: string) => ({ modelAssetPath, ...(delegate ? { delegate } : {}) });
        const [face, pose] = await Promise.all([
          vision.FaceLandmarker.createFromOptions(fileset, {
            baseOptions: baseOptions("/models/face_landmarker.task"),
            runningMode: "VIDEO",
            numFaces: 1,
            minFaceDetectionConfidence: 0.55,
            minTrackingConfidence: 0.5,
          }),
          vision.PoseLandmarker.createFromOptions(fileset, {
            baseOptions: baseOptions("/models/pose_landmarker_lite.task"),
            runningMode: "VIDEO",
            numPoses: 1,
            minPoseDetectionConfidence: 0.5,
            minTrackingConfidence: 0.5,
          }),
        ]);
        return { face, pose };
      };

      try {
        detectorsRef.current = await createDetectors("GPU");
      } catch {
        detectorsRef.current = await createDetectors();
      }
      updateStatus("ready", "Face + pose tracking active");
    } catch (error) {
      console.error(error);
      stopCamera();
      const message = error instanceof DOMException && error.name === "NotAllowedError"
        ? "Camera permission blocked — allow access and try again"
        : error instanceof DOMException && error.name === "NotReadableError"
          ? "Camera is busy in another tab — close it and try again"
          : "Camera could not start — try again or use Demo assist";
      updateStatus("error", message);
    }
  }, [status, stopCamera, updateStatus]);

  useEffect(() => {
    if (!active || status !== "ready" || !detectorsRef.current) return;
    let lastFrameAt = 0;

    const analyse = () => {
      const video = videoRef.current;
      const detectors = detectorsRef.current;
      const now = performance.now();
      if (!video || !detectors || video.readyState < 2) {
        animationRef.current = requestAnimationFrame(analyse);
        return;
      }

      if (now - lastFrameAt > 90) {
        lastFrameAt = now;
        try {
          const faceResult = detectors.face.detectForVideo(video, now);
          const landmarks = faceResult.faceLandmarks[0];
          if (landmarks) {
            const nose = landmarks[1];
            const leftCheek = landmarks[234];
            const rightCheek = landmarks[454];
            const midpoint = (leftCheek.x + rightCheek.x) / 2;
            const faceWidth = Math.max(Math.abs(rightCheek.x - leftCheek.x), 0.08);
            const rawYaw = (nose.x - midpoint) / faceWidth;
            if (neutralNoseRef.current === null || Math.abs(rawYaw - neutralNoseRef.current) < 0.04) {
              neutralNoseRef.current = neutralNoseRef.current === null
                ? rawYaw
                : neutralNoseRef.current * 0.96 + rawYaw * 0.04;
            }
            const yaw = rawYaw - (neutralNoseRef.current ?? 0);
            const direction: SignalDirection = yaw > 0.105 ? "left" : yaw < -0.105 ? "right" : "forward";
            emit({ kind: "head", direction, confidence: Math.min(0.99, 0.68 + Math.abs(yaw) * 1.4) });
          }

          const poseResult = detectors.pose.detectForVideo(video, now);
          const pose = poseResult.landmarks[0];
          if (pose) {
            const leftWrist = pose[15];
            const rightWrist = pose[16];
            const leftShoulder = pose[11];
            const rightShoulder = pose[12];
            const candidates = [leftWrist, rightWrist].filter((point) => (point.visibility ?? 1) > 0.55);
            const activeWrist = candidates.sort((a, b) => (a.y ?? 1) - (b.y ?? 1))[0];
            if (activeWrist) {
              const trail = wristTrailRef.current.filter((point) => now - point.at < 650);
              trail.push({ x: activeWrist.x, at: now });
              wristTrailRef.current = trail;
              const start = trail[0];
              const delta = activeWrist.x - start.x;
              const shoulderMin = Math.min(leftShoulder.x, rightShoulder.x);
              const shoulderMax = Math.max(leftShoulder.x, rightShoulder.x);
              const leftPose = activeWrist.x > shoulderMax + 0.12;
              const rightPose = activeWrist.x < shoulderMin - 0.12;
              if (delta > 0.16 || leftPose) emit({ kind: "gesture", direction: "left", confidence: 0.86 });
              if (delta < -0.16 || rightPose) emit({ kind: "gesture", direction: "right", confidence: 0.86 });
            }
          }
        } catch (error) {
          console.warn("Vision frame skipped", error);
        }
      }
      animationRef.current = requestAnimationFrame(analyse);
    };

    animationRef.current = requestAnimationFrame(analyse);
    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, [active, emit, status]);

  useEffect(() => () => stopCamera(), [stopCamera]);

  return (
    <div className={`relative h-full min-h-[260px] overflow-hidden bg-[#17251f] text-white ${compact ? "rounded-[22px]" : "rounded-[30px]"}`}>
      <video ref={videoRef} className={`h-full w-full object-cover scale-x-[-1] ${status === "ready" ? "opacity-100" : "opacity-20"}`} playsInline muted />
      {status === "ready" && <div className="camera-scan absolute inset-0" />}
      <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4">
        <div className="flex items-center gap-2 rounded-full bg-[#10221b]/80 px-3 py-2 text-[11px] font-bold uppercase tracking-[.16em] backdrop-blur">
          <span className={`h-2 w-2 rounded-full ${status === "ready" ? "bg-[#c9ff4a] shadow-[0_0_12px_#c9ff4a]" : status === "error" ? "bg-[#ff7146]" : "bg-white/45"}`} />
          {status === "ready" ? "Vision live" : status}
        </div>
        {status === "ready" && (
          <div className="flex gap-2 text-[11px] font-bold uppercase tracking-[.12em]">
            <span className="rounded-full bg-white/90 px-3 py-2 text-[#10221b]">Head: {headDirection}</span>
            {gestureDirection && <span className="rounded-full bg-[#c9ff4a] px-3 py-2 text-[#10221b]">Gesture: {gestureDirection}</span>}
          </div>
        )}
      </div>
      {status !== "ready" && (
        <div className="absolute inset-0 grid place-items-center p-6 text-center">
          <div className="max-w-[300px]">
            <button type="button" onClick={startCamera} disabled={status === "loading"} aria-label={status === "error" ? "Retry camera" : "Open camera"} className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full border border-white/20 bg-white/10 transition hover:scale-105 hover:border-[#c9ff4a]/60 disabled:cursor-wait">
              {status === "loading" ? <LoaderCircle className="animate-spin" /> : status === "error" ? <CameraOff /> : <Camera />}
            </button>
            <p className="mb-1 text-lg font-bold">{status === "idle" ? "Let the examiner see you" : detail}</p>
            <p className="mb-5 text-sm leading-6 text-white/60">Video stays on this device and is never recorded.</p>
            {status !== "loading" && (
              <button onClick={startCamera} className="rounded-full bg-[#c9ff4a] px-5 py-3 text-sm font-bold text-[#10221b] transition hover:scale-[1.03]">
                {status === "error" ? "Try camera again" : "Enable camera"}
              </button>
            )}
          </div>
        </div>
      )}
      {status === "ready" && (
        <div className="absolute inset-x-4 bottom-4 flex items-center justify-between rounded-2xl border border-white/15 bg-[#10221b]/75 px-4 py-3 text-xs backdrop-blur-md">
          <span className="flex items-center gap-2 text-white/65"><ScanFace size={15} /> {detail}</span>
          <button onClick={() => { neutralNoseRef.current = null; setDetail("Position calibrated"); }} className="font-bold text-[#c9ff4a]">Recalibrate</button>
        </div>
      )}
    </div>
  );
}
