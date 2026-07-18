"use client";

import { ArrowLeft, ArrowRight, CircleStop, Volume2, VolumeX } from "lucide-react";
import type { IndicatorDirection } from "@/lib/controller-store";

export interface RoadScenario {
  title: string;
  routeLabel: string;
  visualCue: string;
  direction: "forward" | "left" | "right" | "park";
  environment: "suburb" | "junction" | "village" | "park";
}

interface RoadSceneProps {
  scenario: RoadScenario;
  clipIndex: number;
  cueDurationMs?: number;
  steering: number;
  indicator: IndicatorDirection;
  braking: boolean;
  running: boolean;
  progressKey: number;
  voiceEnabled: boolean;
  onVoiceToggle: () => void;
}

const ROAD_CLIPS = [
  { start: 30, end: 150, label: "2-minute practice route" },
] as const;

export function RoadScene({ clipIndex, steering, indicator, braking, running, voiceEnabled, onVoiceToggle }: RoadSceneProps) {
  const videoId = "3QlvkSi7XKI";
  const clip = ROAD_CLIPS[clipIndex % ROAD_CLIPS.length];
  const videoUrl = `https://www.youtube.com/embed/${videoId}?start=${clip.start}&end=${clip.end}&autoplay=1&mute=1&controls=0&disablekb=1&playsinline=1&rel=0&loop=1&playlist=${videoId}`;

  return (
    <div className={`road-scene relative h-full min-h-[480px] overflow-hidden rounded-[30px] bg-[#09110e] ${running ? "is-driving" : ""} ${braking ? "is-braking" : ""}`}>
      <div
        role="img"
        aria-label="Real UK driving route preview"
        className="absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: `url(https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg)` }}
      />
      {running && (
        <iframe
          key={`${videoId}-${clip.start}`}
          src={videoUrl}
          title="Sidcup UK driving test route — front POV"
          className="pointer-events-none absolute left-1/2 top-1/2 h-[56.25vw] min-h-full w-[177.78vh] min-w-full -translate-x-1/2 -translate-y-1/2 border-0"
          allow="autoplay; encrypted-media; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      )}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(5,12,9,.38)_0%,transparent_31%,transparent_62%,rgba(5,12,9,.72)_100%)]" />
      {!running && <div className="absolute inset-0 grid place-items-center bg-[#09110e]/45 backdrop-blur-[2px]"><div className="rounded-full border border-white/20 bg-[#10221b]/85 px-5 py-3 text-xs font-black text-white shadow-xl">Start route to play the real road clip</div></div>}

      <div className="absolute inset-x-0 top-0 flex justify-end p-5">
        <button onClick={onVoiceToggle} className={`flex items-center gap-2 rounded-full px-4 py-3 text-xs font-black backdrop-blur ${voiceEnabled ? "bg-[#c9ff4a] text-[#10221b]" : "bg-[#10221b]/75 text-white"}`}>
          {voiceEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />} Voice {voiceEnabled ? "on" : "off"}
        </button>
      </div>

      <div className="absolute inset-x-5 bottom-5 flex items-end justify-between gap-4">
        <div className="flex gap-2">
          <span className={`flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-black backdrop-blur ${indicator === "left" ? "bg-[#c9ff4a] text-[#10221b]" : "bg-[#10221b]/65 text-white/45"}`}><ArrowLeft size={15} /> Left</span>
          <span className={`flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-black backdrop-blur ${indicator === "right" ? "bg-[#c9ff4a] text-[#10221b]" : "bg-[#10221b]/65 text-white/45"}`}>Right <ArrowRight size={15} /></span>
          <span className={`flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-black backdrop-blur ${braking ? "bg-[#ff7146] text-white" : "bg-[#10221b]/65 text-white/45"}`}><CircleStop size={15} /> Brake</span>
        </div>
        <div className="rounded-2xl bg-[#10221b]/82 px-5 py-3 text-right text-white backdrop-blur">
          <p className="text-[9px] font-bold uppercase tracking-[.18em] text-white/45">Steering angle</p>
          <p className="font-display text-3xl font-black">{steering > 3 ? `+${steering}` : steering}°</p>
          <a href={`https://www.youtube.com/watch?v=${videoId}&t=${clip.start}s`} target="_blank" rel="noreferrer" className="mt-1 block text-[9px] font-bold text-white/40 hover:text-white">{clip.label}</a>
        </div>
      </div>
      {braking && <div className="pointer-events-none absolute inset-0 border-[12px] border-[#ff7146]/45" />}
    </div>
  );
}
