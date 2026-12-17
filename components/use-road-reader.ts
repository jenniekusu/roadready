"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RoadReading } from "@/lib/astra-road";

export type Reading = RoadReading & { from: number; to: number; count: number; elapsedMs: number };
type Phase = "approach" | "crossing";
type Readings = { approach?: Reading; crossing?: Reading; error?: string; pending?: Phase };
const messages: Record<string, string> = {
  billing: "API billing inactive",
  quota: "API quota unavailable",
  access: "Check API access",
  unconfigured: "API key unavailable",
  timeout: "Analysis timed out",
  rate: "Request limit reached",
  clip: "Frame capture unavailable",
  unclear: "No clear reading",
};

// One read on approach, one when the local detector sees the near lane clear.
// The server extracts only past frames of the fixed clip. No webcam data is sent.
export function useRoadReader() {
  const current = useRef<AbortController | null>(null);
  const approach = useRef<Promise<void> | null>(null);
  const requested = useRef(false);
  const [state, setState] = useState<Readings>({});
  const begin = useCallback((enabled: boolean) => {
    current.current?.abort();
    current.current = enabled ? new AbortController() : null;
    approach.current = null;
    requested.current = false;
    setState({});
  }, []);
  useEffect(() => () => current.current?.abort(), []);

  const read = useCallback(async (phase: Phase, at: number, controller: AbortController) => {
    const { signal } = controller;
    if (signal.aborted) return;
    setState(s => ({ ...s, pending: phase, error: undefined }));
    let failure = "offline";
    try {
      const res = await fetch("/junction/analyse", { method: "POST", signal: AbortSignal.any([signal, AbortSignal.timeout(21000)]),
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({phase, at}) });
      const value = await res.json();
      if (signal.aborted) return;
      if (!res.ok) {
        failure = value.error;
        throw new Error("Reading failed");
      }
      setState(s => ({ ...s, pending: undefined, [phase]: value }));
    } catch (error) {
      if (signal.aborted) return;
      if (error instanceof Error && error.name === "TimeoutError") failure = "timeout";
      setState(s => ({ ...s, pending: undefined, error: messages[failure] || "Astra unavailable" }));
      // A slow/unclear approach need not suppress the important crossing.
      if (phase === "crossing" || !["timeout", "unclear"].includes(failure)) controller.abort();
    }
  }, []);

  const observe = useCallback((at: number, crossing: boolean) => {
    const controller = current.current;
    if (!controller || controller.signal.aborted || requested.current) return;
    if (crossing) {
      requested.current = true;
      void Promise.resolve(approach.current).then(() => read("crossing", at, controller));
    } else if (at >= 3 && !approach.current) {
      approach.current = read("approach", at, controller);
    }
  }, [read]);

  return { state, begin, observe };
}
