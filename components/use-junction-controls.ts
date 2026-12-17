"use client";

import { useCallback, useEffect, useEffectEvent, useMemo, useState } from "react";
import type { ControllerState } from "@/lib/controller-store";
import type { DriverMotion } from "@/lib/driver-motion";

export type JunctionControls = Omit<ControllerState, "updatedAt">;
const idle: JunctionControls = { steering: 0, indicator: "off", braking: false };

function usableHost(url: URL) {
  return /^https?:$/.test(url.protocol) &&
    !/^(?:.*\.)?localhost\.?$|^127\.|^0\.0\.0\.0$|^\[::1?\]$/i.test(url.hostname);
}

export function useJunctionControls(active: boolean, onChange: (controls: JunctionControls) => void,
  motion: DriverMotion | null = null, allowPhone = true) {
  const [phoneUrl, setPhoneUrl] = useState("");
  const [phone, setPhone] = useState<JunctionControls | null>(null);
  const [manual, setManual] = useState(idle);

  useEffect(() => {
    if (!allowPhone) return;
    const session = Array.from(crypto.getRandomValues(new Uint8Array(12)),
      byte => byte.toString(16).padStart(2, "0")).join("");
    const abort = new AbortController();
    const { signal } = abort;
    let timer: number;

    async function pair() {
      let host = new URL(window.location.origin);
      if (!usableHost(host)) {
        const response = await fetch("/api/host", { signal, cache: "no-store" });
        if (!response.ok) return;
        host = new URL((await response.json()).origin);
      }
      if (signal.aborted || !usableHost(host)) return;
      setPhoneUrl(`${host.origin}/controller?session=${session}`);

      // Phone heartbeats arrive every 180 ms. Release stale grips promptly,
      // even when the server's more generous connection timeout hasn't fired.
      let lastUpdate = 0;
      let lastSeen = 0;
      async function poll() {
        try {
          const response = await fetch(`/api/controller/${session}`, {
            signal: AbortSignal.any([signal, AbortSignal.timeout(1200)]),
            cache: "no-store",
          });
          if (!response.ok) throw new Error("Controller unavailable");
          const state: ControllerState & { connected: boolean } = await response.json();
          if (signal.aborted) return;
          if (state.updatedAt !== lastUpdate) {
            lastUpdate = state.updatedAt;
            lastSeen = performance.now();
          }
          if (!state.connected || performance.now() - lastSeen > 850) setPhone(null);
          else {
            const { steering, indicator, braking } = state;
            setPhone(previous => previous && previous.steering === steering &&
              previous.indicator === indicator && previous.braking === braking
              ? previous : { steering, indicator, braking });
          }
        } catch {
          if (!signal.aborted) setPhone(null);
        }
        if (!signal.aborted) timer = window.setTimeout(poll, 160);
      }
      void poll();
    }
    void pair().catch(() => { /* Local controls remain available without a LAN address. */ });
    return () => {
      abort.abort();
      window.clearTimeout(timer);
    };
  }, [allowPhone]);

  const setBrake = useCallback((braking: boolean) => {
    if (active) setManual(state => ({ ...state, braking }));
  }, [active]);
  const setSteering = useCallback((steering: number) => {
    if (active) setManual(state => ({ ...state, steering }));
  }, [active]);
  const toggleIndicator = useCallback((direction: "left" | "right") => {
    if (active) setManual(state => ({ ...state, indicator: state.indicator === direction ? "off" : direction }));
  }, [active]);

  useEffect(() => {
    if (!active) return;
    const held = new Set<string>();
    function release() {
      held.clear();
      setManual(idle);
    }
    function key(event: KeyboardEvent) {
      const down = event.type === "keydown";
      const code = event.code;
      if (down && (event.metaKey || event.ctrlKey || event.altKey ||
        (event.target instanceof HTMLElement && (event.target.isContentEditable ||
          event.target.matches("input, textarea, select"))))) return;
      if (!["KeyQ", "KeyE", "ArrowLeft", "ArrowRight", "Space"].includes(code)) return;
      event.preventDefault();
      if (event.repeat || (!down && !held.has(code))) return;
      if (down) held.add(code);
      else held.delete(code);
      if (code === "Space") setBrake(down);
      else if (code === "ArrowLeft" || code === "ArrowRight") {
        setSteering((Number(held.has("ArrowRight")) - Number(held.has("ArrowLeft"))) * 32);
      } else if (down) toggleIndicator(code === "KeyQ" ? "left" : "right");
    }
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", release);
      release();
    };
  }, [active, setBrake, setSteering, toggleIndicator]);

  const hand = motion?.hand;
  const steering = manual.steering || phone?.steering || (motion?.wheel ? motion.steering : 0);
  const braking = hand === "brake" || manual.braking || !!phone?.braking;
  const signal = motion?.signal ?? hand;
  const indicator = signal === "left" || signal === "right" ? signal :
    manual.indicator !== "off" ? manual.indicator : phone?.indicator ?? "off";
  const controls = useMemo(() => active ? { steering, braking, indicator } : idle,
    [active, steering, braking, indicator]);
  const report = useEffectEvent(onChange);
  useEffect(() => {
    if (active) report(controls);
  }, [active, controls]);

  return { controls, phoneUrl, connected: !!phone, setBrake, setSteering, toggleIndicator };
}
