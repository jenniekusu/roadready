import assert from "node:assert/strict";
import { createCockpit, rimSpace } from "../lib/cockpit.ts";
import { createDriverMotion } from "../lib/driver-motion.ts";

const tracker = createDriverMotion(), controls = createCockpit(rimSpace);
let time = 0;
function step(hands, centre = .5, width = .4, count = 1) {
  const body = [];
  body[11] = { x: centre + width/2, y: .52 };
  body[12] = { x: centre - width/2, y: .52 };
  let frame;
  for (let i = 0; i < count; ++i) {
    const input = tracker.update(undefined, body, time, 16/9, hands, false);
    frame = controls.update(input, tracker.markers, body, 16/9, time);
    time += 50;
  }
  return frame;
}
function fist(x,y) {
  const h = [{ x, y: y + .12 }];
  for (const i of [5,9,13,17]) {
    h[i] = {x:x+.024, y:y+(i-11)*.009};
    h[i+1] = {x:x-.024, y:y+(i-11)*.009};
    h[i+3] = {x, y:y+(i-11)*.009+.03};
  }
  return h;
}
const idle = step([]);
const moved = step([fist(.64,.7),fist(.23,.48)],.4,.35,4);
const point = fist(.62,.66);
point[5] = {x:.63,y:.65};
point[6] = {x:.66,y:.62};
point[8] = {x:.72,y:.57};
const reach = [point,fist(.36,.66)];
assert.equal(step(reach).motion.signal,"off","one-frame switch contact");
const tap = step(reach,.5,.4,2);
assert.deepEqual(moved.panel.wheel, idle.panel.wheel);
assert.deepEqual(moved.panel.left,idle.panel.left);
assert.deepEqual(moved.panel.right,idle.panel.right);
assert.ok(moved.panel.angle<0 && moved.motion.steering<0);
assert.equal(tap.motion.signal, "left");
assert.equal(step(reach,.5,.6,8).motion.signal,"left","holding does not repeat");
const mirror = hand => hand.map(p => ({...p, x:1-p.x}));
const right = [mirror(point),fist(.64,.66)];
const grips = [fist(.72,.54),fist(.28,.68)];
const turning = step(grips,.5,.5,6);
assert.ok(turning.motion.steering>0 && turning.panel.angle>0);
assert.equal(turning.motion.signal,"left","fists on a switch must not toggle it");
assert.equal(step(right,.5,.5,3).motion.signal,"right","100 ms right touch");
assert.equal(step([],.45,.5,8).motion.signal,"right");
assert.equal(step(right,.5,.5,5).motion.signal,"right","loss does not rearm a switch");
step(grips,.5,.5,6);
assert.equal(step(right,.5,.5,3).motion.signal,"off","deliberate second touch");
controls.reset();
tracker.reset();
assert.equal(step([point,mirror(point)],.5,.4,6).motion.signal,"off","ambiguous reach");
const gap = step([],.3,.5,10);
assert.deepEqual(gap.panel.wheel,idle.panel.wheel);
assert.equal(gap.motion.steering,0);
assert.equal(gap.motion.wheel,false);
assert.equal(step(grips,.5,.4).motion.steering,0,"reacquire before scoring");
assert.ok(step(grips,.5,.4,3).motion.steering>0);
console.log("Fixed wheel, left/right taps, no repeated or ambiguous signals, loss and recovery passed.");
