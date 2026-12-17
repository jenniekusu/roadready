import assert from "node:assert/strict";
import { createDriverMotion } from "../lib/driver-motion.ts";

const point = (x, y, visibility = 1) => ({ x, y, visibility });
function face(nose = 0.5) {
  const points = [];
  points[1] = point(nose, 0.3);
  points[234] = point(0.4, 0.3);
  points[454] = point(0.6, 0.3);
  return points;
}

const motion = createDriverMotion();
let time = 0;
function sample(head, body, frames = 1) {
  let result;
  for (let i = 0; i < frames; i++) result = motion.update(head, body, time += 100);
  return result;
}

assert.equal(sample(face(0.55), undefined, 10).calibrated, false, "do not calibrate while turned");
assert.equal(sample(face(), undefined, 8).head, "forward");
assert.equal(sample(face(0.46)).head, "forward", "ignore one bad frame");
assert.equal(sample(face(0.46), undefined, 3).head, "right", "viewer’s left is driver's right");
assert.equal(sample(face(0.483), undefined, 3).head, "right", "hold through small yaw jitter");
assert.equal(sample(face(0.5), undefined, 3).head, "forward");
assert.equal(sample(face(0.54), undefined, 3).head, "left");
const missing = sample(undefined);
assert.equal(missing.head, "unknown", "a lost face must not extend the previous turn by even one frame");
assert.equal(missing.calibrated, true, "preserve the centre through a temporary occlusion");
assert.equal(sample(face(0.46)).head, "unknown", "reacquisition requires fresh agreement");
assert.equal(sample(face(0.46)).head, "right", "reacquire using the calibrated centre");
assert.equal(sample(face(0.54)).head, "right", "one frame does not reverse a stable turn");
assert.equal(sample(face(1.1)).head, "unknown", "a nose outside the frame also ends the turn");
assert.equal(sample(face(0.54)).head, "unknown", "do not count a candidate from before the occlusion");
assert.equal(sample(face(0.54)).head, "left");
assert.equal(sample(undefined, undefined, 4).head, "unknown");
assert.equal(sample(face(), undefined, 2).head, "forward", "recover when the face returns");
motion.reset();
assert.equal(sample(face()).calibrated, false);
assert.equal(sample(face(), undefined, 8).head, "forward");

function pose(left, right) {
  const points = [];
  points[11] = point(0.65, 0.5);
  points[12] = point(0.35, 0.5);
  points[15] = left;
  points[16] = right;
  return points;
}

const down = pose(point(0.68, 0.87), point(0.31, 0.88));
const up = pose(point(0.55, 0.68), point(0.45, 0.69));
assert.equal(sample(face(), down, 4).bodyVisible, true);
assert.equal(sample(face(), up).hand, "idle", "one ambiguous frame must not brake");
assert.equal(sample(face(), up, 3).hand, "brake");
assert.equal(sample(face(), up, 10).hand, "brake", "hold continuously");
assert.equal(sample(undefined, up).hand, "brake", "face loss alone does not reset hand tracking");
assert.equal(sample(face(), down, 2).hand, "idle", "separating hands releases brake");
sample(face(), up, 3);
assert.equal(sample(face(), undefined, 4).hand, "idle", "lost tracking must release brake");
assert.equal(sample(face(), undefined).bodyVisible, false);
const uncertain = pose(point(0.55, 0.68), point(0.45, 0.69, 0.3));
assert.equal(sample(face(), uncertain, 5).hand, "idle", "an uncertain hand cannot press brake");

const left = pose(point(0.8, 0.55), down[16]);
const right = pose(down[15], point(0.2, 0.56));
assert.equal(sample(face(), left, 4).hand, "left");
assert.equal(sample(face(), down, 2).hand, "idle");
assert.equal(sample(face(), right, 4).hand, "right");
assert.equal(sample(face(), pose(point(0.62, 0.33), down[16]), 4).hand, "idle", "central wave");
assert.equal(sample(face(), pose(point(0.83, 0.9), down[16]), 4).hand, "idle", "resting wrist");
assert.equal(sample(face(), pose(point(0.83, 0.5, 0.2), down[16]), 4).hand, "idle", "low visibility");
assert.equal(sample(face(), pose(point(0.8, 0.62), point(0.2, 0.62)), 4).hand, "idle", "ambiguous spread");
assert.equal(sample(face(), left, 2).hand, "idle", "a staggered lift should not signal");
assert.equal(sample(face(), up, 3).hand, "brake");
assert.equal(sample(face(), right, 4).hand, "idle", "a staggered release should not signal");
assert.equal(sample(face(), right, 5).hand, "right", "intentional signal after release");
const mirror = points => points.map(p => ({ ...p, x: 1 - p.x }));
assert.equal(sample(face(), mirror(left), 4).hand, "left", "use anatomical wrist identity");
assert.equal(sample(face(), mirror(right), 4).hand, "right");
const occluded = pose(left[15], down[16]);
occluded[12].visibility = 0.2;
assert.equal(sample(face(), occluded, 4).hand, "idle");
assert.equal(sample(face(), occluded).bodyVisible, false);
assert.equal(sample(face(), up, 4).hand, "brake");
time += 1000;
assert.equal(sample(face(), up).hand, "idle", "a camera gap must not leave a stuck brake");
assert.equal(sample(face(), up).calibrated, false, "recalibrate after a camera gap");
motion.reset();
assert.deepEqual(sample(undefined, undefined), { head: "unknown", hand: "idle", calibrated: false, bodyVisible: false, wheel: false, steering: 0, wrists: 0 });
console.log("Driver motion regression checks passed.");
