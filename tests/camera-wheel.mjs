import assert from "node:assert/strict";
import { createDriverMotion } from "../lib/driver-motion.ts";

const point = (x,y,visibility=1) => ({x,y,visibility});
function body(left, right) {
  const pose = [];
  pose[11] = point(.65,.50);
  pose[12] = point(.35,.50);
  pose[15] = left;
  pose[16] = right;
  return pose;
}
function hold(pose, aspect = 16/9) {
  const motion = createDriverMotion();
  let last;
  for (let ms=0; ms<=600; ms+=100) last=motion.update(undefined,pose,ms,aspect);
  return last;
}
const held = (left,right) => hold(body(left,right));

const signal = [
  held(point(.72,.50),point(.35,.86)).hand,
  held(point(.65,.86),point(.28,.50)).hand,
];
assert.deepEqual(signal, ["left","right"], "one hand reaches out at shoulder height");
assert.equal(held(point(.72,.50,.5), undefined).hand, "left");
assert.equal(held(undefined, point(.28,.44)).hand, "right");
assert.equal(held(point(.82,.53),point(.36,.71)).hand,"left","clear lateral reach with other hand at chest");
assert.equal(held(point(.62,.70),point(.18,.46)).hand,"right","other hand need not leave the frame");
const outside = body(point(1.02,.48),undefined);
outside[13] = point(.83,.5);
assert.equal(hold(outside).hand, "left", "extended elbow when wrist is cropped");
outside[13] = point(.67,.7);
assert.equal(hold(outside).hand, "idle", "elbow hanging down");

const flat = body(point(.62,.66),point(.38,.66));
const left = body(point(.62,.75),point(.38,.55));
const right = body(point(.62,.55),point(.38,.75));
const brake = body(point(.55,.64),point(.45,.65));
const down = body(point(.68,.87),point(.31,.88));
const mirror = pose => pose.map(p => ({ ...p, x: 1 - p.x }));
for (const p of [flat,left,right,mirror(left),mirror(right)]) {
  const state = hold(p);
  assert.equal(state.wheel, true);
  assert.equal(state.hand, "idle");
  const expected = Math.atan2(p[16].y-p[15].y,.24*16/9)*180/Math.PI;
  assert.ok(Math.abs(state.steering-expected)<2,"driver direction & degrees");
}
assert.ok(hold(left,4/3).steering < hold(left).steering, "use camera aspect");
assert.equal(held(point(.62,.65),point(.38,.67)).steering,0,"small jitter");
assert.equal(held(point(.38,.64),point(.62,.72)).wheel,false,"crossed arms");
assert.equal(held(point(.65,.8),point(.35,.48)).hand, "idle", "wide wheel tilt is not a signal");
assert.ok(held(point(.65,.8),point(.35,.48)).steering < 0);
for (const p of [brake, down, undefined, body(left[15], undefined)]) {
  assert.equal(hold(p).wheel,false);
  assert.equal(hold(p).steering,0);
}
const detector = createDriverMotion();
let time=0;
const sample = p => detector.update(undefined,p,time+=100);
assert.equal(sample(left).steering,0,"ignore a single frame");
sample(left);
assert.ok(sample(left).steering<0);
assert.equal(sample(flat).steering,0);
sample(right);
assert.ok(sample(right).steering>0);
assert.equal(sample(undefined).steering,0);
assert.equal(sample(brake).steering,0);
assert.equal(sample(brake).hand,"brake");
for (let i=0;i<7;i++) assert.equal(sample(left).hand, "idle", "no signal on brake release");
assert.ok(sample(left).steering<0);
time+=800;
assert.equal(sample(right).steering,0);
console.log("Single-arm signals, wheel direction, jitter, brake transitions and camera loss passed.");
