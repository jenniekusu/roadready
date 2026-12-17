"use client";

import type { FaceLandmarker, HandLandmarker, PoseLandmarker } from "@mediapipe/tasks-vision";
import { LoaderCircle, ScanFace, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createDriverMotion, neutralMotion, type DriverMotion, type Point } from "@/lib/driver-motion";
import { WristOverlay } from "./wrist-overlay";
import { createCockpit, rimSpace, type Cockpit } from "@/lib/cockpit";

type CameraStatus = "loading" | "ready" | "error";
interface DriverCameraProps {
  driving: boolean;
  onMotion: (motion: DriverMotion, nowMs: number) => void;
  onStatus: (status: CameraStatus) => void;
  onClose: () => void;
}

function cameraMessage(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError") return "Allow camera access in your browser, then retry.";
    if (error.name === "NotFoundError") return "No camera found. Connect a camera and retry.";
    if (error.name === "NotReadableError") return "Camera busy. Close other camera apps and retry.";
  }
  return "Tracking unavailable. Retry or use the keyboard.";
}

function idlePreview(aspect: number) {
  const { motion, panel } = createCockpit(rimSpace).update(neutralMotion, {}, undefined, aspect, 0);
  return { motion, aspect, cockpit: panel };
}

export function DriverCamera({ driving, onMotion, onStatus, onClose }: DriverCameraProps) {
  const video = useRef<HTMLVideoElement>(null);
  const callbacks = useRef({ onMotion, onStatus });
  const [detector] = useState(createDriverMotion);
  const [cockpit] = useState(() => createCockpit(rimSpace));
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<CameraStatus>("loading");
  const [message, setMessage] = useState("Waiting for camera access…");
  const [overlay, setOverlay] = useState<{
    left?: Point; right?: Point; motion: DriverMotion; aspect: number; cockpit: Cockpit;
  }>(() => idlePreview(16 / 9));
  const [basic, setBasic] = useState(false);

  useEffect(() => { callbacks.current = { onMotion, onStatus }; }, [onMotion, onStatus]);
  useEffect(() => { if (driving) cockpit.beginDrive(); }, [driving, cockpit]);

  useEffect(() => {
    const preview = video.current!;
    const events = new AbortController();
    const { signal } = events;
    let track: MediaStreamTrack | undefined;
    let face: FaceLandmarker | undefined;
    let pose: PoseLandmarker | undefined;
    let hands: HandLandmarker | undefined;
    let timer: number | undefined;
    let lastFrame = 0;

    function reset() {
      detector.reset();
      cockpit.reset();
      setOverlay(idlePreview(preview.videoWidth / preview.videoHeight || 16 / 9));
      callbacks.current.onMotion(neutralMotion, performance.now());
    }

    function release() {
      events.abort();
      window.clearInterval(timer);
      track?.stop();
      preview.srcObject = null;
      face?.close();
      pose?.close();
      hands?.close();
      face = pose = hands = undefined;
    }

    function update(next: CameraStatus, text: string) {
      setMessage(text);
      setStatus(next);
      callbacks.current.onStatus(next);
    }

    function fail(reason: string) {
      if (signal.aborted) return;
      release();
      reset();
      update("error", reason);
    }

    function visibility() {
      if (track) track.enabled = !document.hidden;
      lastFrame = performance.now();
      if (document.hidden) reset();
    }

    async function start() {
      if (signal.aborted) return;
      reset();
      setBasic(false);
      update("loading", "Waiting for camera access…");
      if (!navigator.mediaDevices?.getUserMedia) {
        fail("Open this page on localhost or HTTPS to use the camera.");
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 960 }, height: { ideal: 540 } },
        audio: false,
      });
      if (signal.aborted) {
        stream.getTracks().forEach(item => item.stop());
        return;
      }
      track = stream.getVideoTracks()[0];
      if (!track || track.readyState === "ended") return fail("Camera disconnected. Reconnect and retry.");
      track.addEventListener("ended", () => fail("Camera disconnected. Reconnect and retry."), { signal });
      track.addEventListener("mute", reset, { signal });
      document.addEventListener("visibilitychange", visibility, { signal });
      visibility();
      preview.srcObject = stream;
      setMessage("Starting on-device tracking…");
      await preview.play();
      if (signal.aborted) return;
      const vision = await import("@mediapipe/tasks-vision");
      const files = await vision.FilesetResolver.forVisionTasks("/mediapipe/wasm");
      if (signal.aborted) return;
      face = await vision.FaceLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: "/models/face_landmarker.task" },
        numFaces: 1, runningMode: "VIDEO",
      });
      if (signal.aborted) return face.close();
      pose = await vision.PoseLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: "/models/pose_landmarker_lite.task" },
        numPoses: 1, runningMode: "VIDEO",
      });
      if (signal.aborted) return pose.close();
      // The local pose pipeline remains usable if the additional hand
      // task is unavailable on this device.
      try {
        hands = await vision.HandLandmarker.createFromOptions(files, {
          baseOptions: { modelAssetPath: "/models/hand_landmarker.task" },
          numHands: 2, runningMode: "VIDEO",
          minHandDetectionConfidence: 0.45, minHandPresenceConfidence: 0.45,
        });
      } catch {
        if (!signal.aborted) setBasic(true);
      }
      if (signal.aborted) return hands?.close();
      update("ready", "");

      let lastTime = -1;
      lastFrame = performance.now();
      let lost = false;
      timer = window.setInterval(() => {
        if (document.hidden || !face || !pose) return;
        const now = performance.now();
        if (track?.muted || preview.readyState < 2 || preview.currentTime === lastTime) {
          if (!lost && now - lastFrame > 350) {
            lost = true;
            reset();
          }
          if (now - lastFrame > 3000) fail("Camera feed interrupted. Retry to reconnect.");
          return;
        }
        lastTime = preview.currentTime;
        lastFrame = now;
        lost = false;
        try {
          // The mirrored preview is CSS only. Inference uses the raw camera coordinates.
          const landmarks = face.detectForVideo(preview, now).faceLandmarks[0];
          const body = pose.detectForVideo(preview, now);
          try {
            const aspect = preview.videoWidth / preview.videoHeight || 16 / 9;
            let palms: Point[][] = [];
            if (hands) {
              try {
                palms = hands.detectForVideo(preview, now).landmarks;
              } catch {
                hands.close();
                hands = undefined;
                setBasic(true);
              }
            }
            const posePoints = body.landmarks[0];
            const input = detector.update(landmarks, posePoints, now, aspect, palms, !hands);
            const { motion, panel } = cockpit.update(input, detector.markers, posePoints, aspect, now);
            setOverlay({ ...detector.markers, motion, aspect, cockpit: panel });
            callbacks.current.onMotion(motion, now);
          } finally {
            body.close();
          }
        } catch {
          fail("Tracking interrupted. Retry or use the keyboard.");
        }
      }, 50);
    }

    // Defer until after StrictMode's initial mount/cleanup pair.
    queueMicrotask(() => { void start().catch(error => fail(cameraMessage(error))); });
    return release;
  }, [attempt, detector, cockpit]);

  function recenter() {
    detector.reset();
    cockpit.reset();
    setOverlay(idlePreview(overlay.aspect));
    onMotion(neutralMotion, performance.now());
  }

  return (
    <div className="relative w-full overflow-hidden rounded-2xl bg-[#081611] text-white"
      style={{ aspectRatio: 16 / 9 / (1 + rimSpace) }}>
      <div className="relative w-full" style={{ height: 100 / (1 + rimSpace) + "%" }}>
        <video ref={video} aria-label="Mirrored driver preview" className="h-full w-full scale-x-[-1] object-contain" muted playsInline />
        {status === "ready" && <WristOverlay {...overlay}/>}
      </div>
      {status === "ready" && basic && <span className="absolute top-2 left-2 rounded-lg bg-[#081611]/90 px-2 py-1 text-xs">Wrist tracking</span>}
      {status === "ready" ? (
        <button type="button" onClick={recenter} className="absolute bottom-2 left-2 flex items-center gap-1 rounded-full bg-[#081611]/85 px-3 py-2 text-xs font-semibold text-[#c9ff4a]">
          <ScanFace size={15} /> Recenter
        </button>
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#081611]/85 px-8 text-center text-xs" role="status">
          {status === "loading" && <LoaderCircle className="animate-spin text-[#c9ff4a]" size={20} />}
          <span>{message}</span>
          {status === "error" && (
            <button type="button" onClick={() => setAttempt(n => n + 1)} className="rounded-full bg-[#c9ff4a] px-4 py-2 font-semibold text-[#081611]">
              Retry camera
            </button>
          )}
        </div>
      )}
      <button type="button" onClick={onClose} aria-label="Close camera" className="absolute right-2 top-2 grid size-8 place-items-center rounded-full bg-[#081611]/85 hover:text-[#c9ff4a]">
        <X size={16} />
      </button>
    </div>
  );
}
