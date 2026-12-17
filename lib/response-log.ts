import type { DriverMotion } from "./driver-motion";
type Action = "look left" | "look right" | "signal left" | "signal right" | "steer left" | "steer right" | "brake";
export type MotionMoment = { action: Action; start: number; end: number };
type SteeringSample = { time: number; angle: number; segment: number };
export type MotionReport = {
  events: MotionMoment[];
  faceTimes: number[];
  forwardTimes?: number[];
  steering?: SteeringSample[];
};
export function createResponseLog() {
  const events: MotionMoment[] = [];
  let last = -1;
  let open: MotionMoment[] = [];
  const faceTimes: number[] = [];
  const forwardTimes: number[] = [];
  const steering: SteeringSample[] = [];
  let segment = 0;
  function pause() {
    segment++;
    open = [];
    last = -1;
  }
  function record(time: number, motion: DriverMotion) {
    if (last > time || time - last > 0.48) pause();
    last = time;
    if (motion.wheel && motion.hand === "idle" && Number.isFinite(motion.steering)) {
      steering.push({ time, angle: motion.steering, segment });
    } else segment++;
    const actions: Action[] = [];
    if (motion.calibrated && motion.head !== "unknown") faceTimes.push(time);
    if (motion.calibrated && motion.head === "forward") forwardTimes.push(time);
    if (motion.calibrated && (motion.head === "left" || motion.head === "right")) actions.push("look " + motion.head as Action);
    if (motion.hand === "brake") actions.push("brake");
    const indicator = motion.signal ?? motion.hand;
    if (indicator === "left" || indicator === "right") actions.push("signal " + indicator as Action);
    if (motion.hand === "idle" && motion.wheel && motion.steering) actions.push(motion.steering < 0 ? "steer left" : "steer right");
    // A head turn needs repeated samples of that direction, not one frame
    // followed by a missing face. Hand actions end on the release frame.
    open.forEach(item => { if (!item.action.startsWith("look ") || actions.includes(item.action)) item.end = time; });
    open = actions.map(action => {
      const match = open.find(x => x.action === action);
      if (match) return match;
      const event = { start: time, end: time, action };
      events.push(event);
      return event;
    });
  }
  return { record, pause, report: (): MotionReport => ({
    events: events.map(e => ({...e})), faceTimes: [...faceTimes], forwardTimes: [...forwardTimes],
    steering: steering.map(s => ({...s})),
  }) };
}
