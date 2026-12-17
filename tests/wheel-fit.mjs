import assert from "node:assert/strict";
import { createDriverMotion } from "../lib/driver-motion.ts";
import { createCockpit } from "../lib/cockpit.ts";

function preview(aspect = 16 / 9) {
  const detector = createDriverMotion(), cockpit = createCockpit();
  let time = 0;
  return (height, span, frames = 4, palms = false) => {
    const pose = [];
    pose[11] = { x: .65, y: .50 };
    pose[12] = { x: .35, y: .50 };
    pose[15] = { x: .50 + span / 2, y: height };
    pose[16] = { x: .50 - span / 2, y: height };
    let frame;
    for (let i = 0; i < frames; i++) {
      const hands = palms ? pose.slice(15, 17).map(wrist => {
        const hand = [wrist];
        hand[9] = { x: wrist.x, y: wrist.y - .08 };
        return hand;
      }) : [];
      const input = detector.update(undefined, pose, time, aspect, hands);
      frame = cockpit.update(input, detector.markers, pose, aspect, time);
      time += 80;
    }
    return frame;
  };
}

const show = preview();
const low = show(.76, .34);
const raised = show(.45, .26);
const bottom = low.panel.wheel.y + 1.11 * low.panel.wheel.radius;
assert.deepEqual(raised.panel.wheel,low.panel.wheel,"raising hands must not move the wheel");
assert.ok(bottom < 1, "the entire outer rim must fit in the preview");
assert.equal(raised.motion.hand, "idle");
const squeezed = show(.68, .10);
assert.equal(squeezed.motion.hand, "brake");
assert.deepEqual(squeezed.panel.wheel, low.panel.wheel);
assert.equal(low.motion.wheel, true);
const released = show(.94, .26);
assert.deepEqual(released.panel.wheel, low.panel.wheel, "return to the last grip when hands leave the wheel");
for (const aspect of [16 / 9, 4 / 3, 9 / 16]) {
  const frame = preview(aspect);
  for (const [height, span] of [[.42,.26],[.75,.34],[.20,.37],[.67,.24]]) {
    const { wheel } = frame(height,span).panel;
    const extent = 1.11 * wheel.radius;
    assert.ok(1 - wheel.y - extent >= .019 && wheel.y - extent >= .019);
    assert.ok(Math.min(wheel.x,1-wheel.x) * aspect - extent >= .019);
  }
  const palmGrip = frame(.67,.24,4,true);
  assert.deepEqual(palmGrip.panel.wheel,frame(.44,.32).panel.wheel);
  assert.equal(palmGrip.motion.steering,0);
}
