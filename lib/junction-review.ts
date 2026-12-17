import type { MotionMoment, MotionReport } from "./response-log";

export type Crossing = { start: number; end: number };
type Scan = "both" | "left" | "right" | "neither" | "incomplete";
export type InputRecord = {
  time: number;
  braking: boolean;
  steering: number;
  indicator: "left" | "right" | "off";
};

// The recorded car turns left after the crossing in this Sidcup clip.
function sidcupSteeringPoint({ steering = [] }: MotionReport): 1 | 0 | null {
  let leftSince: number | undefined;
  const start = 17.5, end = 22.5, maxGap = .25;
  let last = start, previousSegment: number | undefined;
  let complete = true;
  for (const {time, angle, segment} of steering) {
    if (time < start || time > end) continue;
    if ((previousSegment !== undefined && segment !== previousSegment) || time > last + maxGap) {
      leftSince = undefined;
      complete = false;
    }
    previousSegment = segment;
    last = time;
    if (angle > -6) leftSince = undefined;
    else {
      leftSince ??= time;
      if (time >= leftSince + .15) return 1;
    }
  }
  // Missing observations cannot disprove a turn. A confirmed turn still
  // earns its point even if another part of the window was obscured.
  return complete && last + maxGap >= end ? 0 : null;
}

// Score only this drive's evidence. Controls include phone and keyboard input;
// the camera log also has the original frame time before React updates the HUD.
function scoreJunction(start: number, input: InputRecord[], report: MotionReport, turns: MotionMoment[]) {
  const control = input.find(s => s.indicator === "left" && s.time >= 0);
  const camera = report.events.find(e => e.action === "signal left" && e.start >= 0);
  const first = Math.min(control?.time ?? Infinity, camera?.start ?? Infinity);
  const signalAt = Number.isFinite(first) ? first : null;
  const signalPoints = signalAt !== null && signalAt < start ? 50 : 0;

  let left = 0, right = 0;
  for (const [index, turn] of turns.entries()) {
    const previous = turns[index - 1];
    // A pause or missing face can split one sustained look into several events.
    // Require a confirmed return to centre or a check the other way to re-arm.
    if (previous?.action !== turn.action ||
      report.forwardTimes?.some(t => t > previous.end && t < turn.start)) {
      if (turn.action === "look left") left++;
      else right++;
    }
  }
  const lookPoints = left >= 2 && right >= 2 ? 50 : 0;
  const score = signalPoints + lookPoints;
  return { score, completed: score === 100, signalAt, signalPoints, left, right, lookPoints };
}

export function reviewCrossing(crossing: Crossing, input: InputRecord[], report: MotionReport) {
  const { start, end } = crossing;
  const spans: Crossing[] = [];
  let pressed: number | undefined;
  for (const sample of input) {
    if (sample.braking) pressed ??= sample.time;
    else if (pressed !== undefined) {
      spans.push({ start: pressed, end: sample.time });
      pressed = undefined;
    }
  }
  if (pressed !== undefined) spans.push({ start: pressed, end: Math.max(end + 2, input.at(-1)!.time) });
  const during = spans.filter(span => span.start < end && span.end > start);
  const first = during[0];
  const held = during.reduce((sum, span) => sum + (Math.min(end, span.end) - Math.max(start, span.start)), 0);
  const brake = !first ? "none" : first.start > start ? "after" : first.end < end ? "released" : "held";
  // Practice window for this recording: approach, passing car, then the short
  // gap before the camera vehicle pulls into the road. Not a test standard.
  const window = { start: Math.max(0, start - 4), end: end + 2 };
  const turns = report.events.filter(e => e.action.startsWith("look ") &&
    e.start >= window.start && Math.min(e.end, window.end) >= e.start + 0.15);
  const leftAt = turns.find(e => e.action === "look left")?.start;
  const rightAt = turns.find(e => e.action === "look right")?.start;
  const samples = [window.start, ...report.faceTimes.filter(t => t >= window.start && t <= window.end), window.end];
  const gap = samples.some((time, i) => i > 0 && time - samples[i - 1] > 0.48);
  const scan: Scan = leftAt !== undefined && rightAt !== undefined ? "both" : gap ? "incomplete" :
    leftAt !== undefined ? "left" : rightAt !== undefined ? "right" : "neither";
  return { brake, held, spans, delay: first ? first.start - start : null, leftAt, rightAt,
    window, scan, turns, events: report.events, steeringPoint: sidcupSteeringPoint(report),
    exam: scoreJunction(start, input, report, turns) };
}

// This is the annotated reference for the single 24-second Sidcup recording.
// Only use it when playback has passed the event and live sampling dropped it.
export function sidcupReference(time: number, duration: number): Crossing | null {
  return time >= 14.65 && Math.abs(duration - 24) < 0.15 ? { start: 12.5, end: 14 } : null;
}

export function describeBrake({ brake, delay }: ReturnType<typeof reviewCrossing>) {
  if (brake === "held") return "You held the brake throughout.";
  if (brake === "released") return "You released the brake while the car was still in view.";
  if (brake === "after" && delay !== null) {
    return "Brake input began " + delay.toFixed(1) + "s after the car appeared.";
  }
  return "No brake input during the crossing.";
}
