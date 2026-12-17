import type { DriverMotion, HandMarkers, Point } from "./driver-motion";

type Side = "left" | "right";
type Target = Point & { radius: number };
export type Cockpit = {
  left: Target; right: Target; wheel: Target;
  contact: Side | null; progress: number;
  angle: number;
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const touchMs = 80;

function hit(target: Target, aspect: number, ...points: (Point | undefined)[]) {
  return points.some(p => p && Math.hypot((target.x - p.x) * aspect, target.y - p.y) <= target.radius);
}

// Reserve the control strip below the preview. Nothing about the camera
// subjects influences the hub, radius or switch locations.
export const rimSpace = .25;

function layout(aspect: number, extra: number) {
  const wheel = { x: .5, y: .64, radius: Math.min(.27, (aspect * .5 - .02) / 1.11, (.34 + extra) / 1.11) };
  const offset = Math.min(.39 / aspect, .5 - .12 / aspect);
  const left = { x: .5 + offset, y: .54, radius: .095 };
  const right = { ...left, x: .5 - offset };
  return { wheel, left, right };
}

// Sensor and overlay share the same geometry. x/y are unmirrored fractions
// of the source video; radii use frame height so the targets stay circular.
export function createCockpit(extra = 0) {
  let signal: NonNullable<DriverMotion["signal"]> = "off";
  let last = -Infinity, since = 0, released = 0;
  let contact: Side | null = null, locked: Side | null = null;
  let gripAngle = 0;

  function reset() {
    signal = "off";
    last = -Infinity;
    gripAngle = 0;
    contact = locked = null;
  }

  function beginDrive() {
    // Keep the contact lock until a hand already on a switch pulls back.
    // A preview hit must not be counted again on the first driving frame.
    signal = "off";
    locked = contact ?? locked;
    released = last;
  }

  function update(input: DriverMotion, markers: HandMarkers, _pose: Point[] | undefined, aspect: number, now: number) {
    if (now < last || now - last > 400) reset();
    last = now;
    const motion = { ...input, signal };
    const { wheel, left, right } = layout(aspect, extra);
    const {left: lw, right: rw, leftTip, rightTip} = markers;
    // A pointing finger must actually reach the arrow. For an open palm,
    // accept the palm or its base, including a diagonal reach.
    const contactAt = (target: Target, tip?: Point, base?: Point, hand?: Point) => {
      if (tip || base) return hit(target, aspect, tip, base, base ? hand : undefined);
      // With no hand task, a raised wrist is usually just steering. Require
      // a deliberate hit near the centre of the arrow for the basic mode.
      return hit({ ...target, radius: .05 }, aspect, hand);
    };
    const onL = markers.leftSwitch !== false && contactAt(left, leftTip, markers.leftReach, lw);
    const onR = markers.rightSwitch !== false && contactAt(right, rightTip, markers.rightReach, rw);
    const blockSignal = input.hand === "brake" || input.brakePending || (markers.leftReach && markers.rightReach);
    const side = onL === onR || blockSignal ? null : onL ? "left" : "right";
    const gesture = input.hand === "left" || input.hand === "right" ? input.hand : null;
    if (side !== contact) { contact = side; since = now; }
    const progress = contact ? clamp((now - since) / touchMs, 0, 1) : 0;
    // The pose shortcut and a direct hit share one lock. Release after a
    // deliberate retreat, not a single missed frame on a moving hand.
    if (locked) {
      const present = locked === "left" ? lw : rw;
      const extended = locked === "left" ? markers.leftReach : markers.rightReach;
      const atSwitch = hit({ ...(locked === "left" ? left : right), radius: .15 }, aspect, present, extended);
      const withdrawn = motion.wheel || (present && !atSwitch && !extended);
      if (side === locked || gesture === locked || !withdrawn) released = now;
      if (now - released >= (motion.wheel ? 120 : 300)) locked = null;
    }
    const trigger = contact && progress === 1 ? contact : gesture;
    if (trigger && trigger !== locked && !blockSignal && !(onL && onR)) {
      signal = signal === trigger ? "off" : trigger;
      locked = trigger;
      released = now;
    }
    motion.signal = signal;
    if (side) { motion.wheel = false; motion.steering = 0; }
    if (markers.tilt !== undefined || motion.wheel) {
      gripAngle = markers.tilt ?? motion.steering;
    }
    // Keep the last visual pose through tracking loss. Never feed it back
    // into the steering controls or the response log.
    const panel: Cockpit = { left, right, wheel, contact, progress, angle: gripAngle };
    return { motion, panel };
  }
  return { update, reset, beginDrive };
}
