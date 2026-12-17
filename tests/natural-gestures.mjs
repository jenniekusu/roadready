import assert from "node:assert/strict";
import { createDriverMotion } from "../lib/driver-motion.ts";

const point = (x, y, visibility = 1) => ({ x, y, visibility });
function pose(left, right) {
  const p = [];
  p[11] = point(.65, .50);
  p[12] = point(.35, .50);
  p[15] = left;
  p[16] = right;
  return p;
}
function observe(p, count = 6) {
  const motion = createDriverMotion();
  const actions = [];
  for (let i = 0; i < count; i++) {
    const m = motion.update(undefined, typeof p === "function" ? p(i) : p, i * 100);
    actions.push(m.steering ? (m.steering < 0 ? "turn left" : "turn right") : m.hand);
  }
  return actions;
}
const examples = {
  "signal L": [pose(point(.70,.56),point(.36,.72)), "left"],
  "signal R": [pose(point(.64,.72),point(.30,.56)), "right"],
  "small wheel L": [pose(point(.63,.68),point(.37,.63)), "turn left"],
  "small wheel R": [pose(point(.63,.63),point(.37,.68)), "turn right"],
  "jitter L": [i => pose(point(.75,.48,i % 2 ? .37 : .8),point(.35,.9)), "left"],
  "jitter wheel": [i => pose(point(.62,.74),point(.38,.56,i % 2 ? .38 : .8)), "turn left"],
};
const failures = [];
for (const [name,[sample,want]] of Object.entries(examples)) {
  const got = observe(sample).slice(-2);
  if (got.some(value => value !== want)) failures.push([name, got.join(",")]);
}
assert.deepEqual(failures, [], "ordinary gestures should be recognised and held");
const level = pose(point(.63,.66),point(.37,.66));
const wide = pose(point(.65,.80),point(.35,.48));
const weak = pose(point(.65,.80,.18),point(.35,.48));
const sequence = frames => observe(i => frames[i], frames.length);
assert.deepEqual(sequence([level,level,pose(point(.63,.69),point(.37,.62)),level]),
  ["idle","idle","idle","idle"], "one noisy frame must not log a turn");
assert.ok(!sequence([wide,wide,wide,weak,weak,weak,weak]).includes("right"),
  "losing one wrist during steering must not trigger the opposite indicator");
assert.equal(observe(pose(point(.63,.72,.3),point(.37,.55,.3))).at(-1),"idle");
assert.equal(observe(pose(point(.65,.39,.3),point(.35,.45,.3))).at(-1),"idle");
function palm(x,y,open=true) {
  // The hand task may not populate per-joint visibility (zero sentinel).
  const hand = [point(x,y,0)];
  for (const i of [5,9,13,17]) {
    const dx = (i-11)/180;
    hand[i] = point(x+dx,y-.08);
    hand[i+1] = point(x+dx,y-.12);
    hand[i+3] = point(x+dx,y-(open ? .19 : .06));
  }
  return hand;
}
function withHands(body, hands) {
  const detector = createDriverMotion();
  let last;
  for (let i=0;i<6;i++) last = detector.update(undefined,body,i*100,16/9,hands);
  return last;
}
const cropped = pose(undefined,undefined);
assert.equal(withHands(cropped,[palm(.61,.52)]).hand,"left");
assert.equal(withHands(cropped,[palm(.39,.51)]).hand,"right");
assert.equal(withHands(cropped,[palm(.50,.5)]).hand,"idle","central wave");
assert.equal(withHands(cropped,[palm(.62,.42),palm(.38,.42)]).hand,"idle");
assert.equal(withHands(cropped,[palm(.55,.70,false),palm(.45,.70,false)]).hand,"brake");
assert.ok(withHands(cropped,[palm(.38,.56,false),palm(.62,.73,false)]).steering < 0);
assert.ok(withHands(cropped,[palm(.62,.56,false),palm(.38,.73,false)]).steering > 0);
assert.equal(withHands(cropped,[palm(.62,.52,false)]).hand,"idle");
console.log("Natural steering, independent hand tracking, single-palm signals and jitter passed.");
