import assert from "node:assert/strict";
import { createDriverMotion } from "../lib/driver-motion.ts";
import { createCockpit, rimSpace } from "../lib/cockpit.ts";

function run(aspect = 16/9) {
  const tracker = createDriverMotion(), cockpit = createCockpit(rimSpace);
  let time = 0;
  return (hands, pose, count = 1) => {
    let result;
    for (let i=0; i<count; i++) {
      const m = tracker.update(undefined, pose, time, aspect, hands, hands === undefined);
      result = cockpit.update(m, tracker.markers, pose, aspect, time);
      time += 80;
    }
    return { ...result, markers:tracker.markers };
  };
}

function body(l, r) {
  const p = [];
  p[11]={x:.66,y:.49,visibility:.99};
  p[12]={x:.34,y:.50,visibility:.94};
  p[15]=l;
  p[16]=r;
  return p;
}
const left = [{x:.697,y:.595,visibility:0}];
const right = [{x:.466,y:.706,visibility:0}];
const frame = run();
frame(undefined,body({x:.56,y:.68},{x:.27,y:.66}),5);
const shifted = frame([right,left],body(),5);
const noPose = frame([left,right],undefined,3);
const lost = frame([left],body(),5);
assert.equal(shifted.panel.wheel.x,.5,"off-centre grip must not move the wheel");
assert.equal(shifted.markers.left.x,left[0].x);
assert.equal(shifted.markers.right.x,right[0].x);
assert.ok(noPose.panel && noPose.motion.steering>0, "two hands can steer even when shoulders drop out");
assert.equal(lost.motion.signal, "off", "dropping a hand does not switch on the other indicator");

const basic = run();
const stationary = {x:.328,y:.53};
assert.ok(basic(undefined, body({x:.64,y:.69},stationary),6).motion.steering < 0);
assert.equal(basic(undefined,body(undefined,stationary),6).motion.signal,"off",
  "a stationary wrist cannot signal just because the other wrist was lost");

// Reproduce offset wrists, mirrored camera order and low knuckles without
// storing any camera frames. The two hands need not straddle the torso.
function fist(x, y, sign) {
  const hand = [{x:x+sign*.05,y:y+.18,visibility:0}];
  for (const i of [5,9,13,17]) {
    hand[i]={x:x+sign*.04,y:y+(i-11)*.01};
    hand[i+1]={x:x-sign*.04,y:y+(i-11)*.01};
    hand[i+3]={x:x-sign*.02,y:y+(i-11)*.01+.04};
  }
  return hand;
}
const a = fist(.69,.85,1), b = fist(.28,.75,-1);
const inverted = body();
[inverted[11],inverted[12]] = [inverted[12],inverted[11]];
const hands = run();
const own = hands([a,b],inverted,5);
assert.ok(own.motion.steering<0, "a reversed shoulder guess must not reverse steering");
assert.ok(Math.abs(own.markers.left.y - .85) < 1e-6);
assert.ok(Math.abs(own.markers.right.x - .28) < 1e-6);
assert.deepEqual(own.panel.wheel,shifted.panel.wheel);
assert.ok(own.panel.wheel.y + own.panel.wheel.radius*1.11 < 1 + rimSpace);
assert.equal(own.motion.signal,"off");
const occluded = hands([a],body({x:.2,y:.2},{x:.22,y:.53}),2);
assert.equal(occluded.motion.wrists,1);
assert.equal(occluded.motion.steering,0);
assert.deepEqual(occluded.panel.wheel,own.panel.wheel);
assert.equal(occluded.panel.angle,own.motion.steering);
const later = hands([a],undefined,6);
assert.deepEqual(later.panel?.wheel,own.panel.wheel,"keep the wheel parked without hands or shoulders");
assert.equal(later.motion.steering,0);
assert.equal(later.motion.wheel,false);
const again = hands([fist(.37,.68,-1),fist(.79,.51,1)],undefined,4);
assert.ok(again.motion.steering>0 && Math.abs(again.markers.left.x-.79)<1e-6);
assert.deepEqual(again.panel.wheel,own.panel.wheel);
assert.equal(again.motion.signal,"off");
const phantom = hands([],body({x:.78,y:.55},{x:.49,y:.32}),8);
assert.equal(phantom.motion.wrists,0);
assert.equal(phantom.motion.signal,"off");
assert.equal(phantom.motion.steering,0);

const hit = run();
const gripL = fist(.78,.56,1), gripR = fist(.38,.69,-1);
const held = hit([gripL,gripR],body(),8);
assert.equal(held.motion.signal,"off","a fist on the switch is still steering");
assert.ok(held.motion.steering>0);
const point = fist(.65,.62,1);
point[5] = {x:.66,y:.60};
point[6] = {x:.68,y:.58};
point[8] = held.panel.left;
assert.equal(hit([point,gripR],body(),4).motion.signal,"left","deliberate fingertip contact");
hit([gripR],body(),4);
assert.equal(hit([point,gripR],body(),4).motion.signal,"left",
  "loss of the signalling hand is not a deliberate release and second tap");
assert.equal(hit([gripL,gripR],body(),5).motion.signal,"left","latched while steering");
assert.equal(hit([point,gripR],body(),4).motion.signal,"off","second touch cancels");
const parked = run();
const ready = parked([],undefined,5);
assert.ok(ready.panel && ready.panel.wheel.radius>.1 && ready.panel.wheel.x===.5);
assert.equal(ready.motion.wheel,false);
// The hand task can miss the lower fist or put both detections on the upper one.
const turn = run();
const lower = fist(.62,.84,1), upper = fist(.25,.45,-1);
const anchor = turn([lower,upper],body(),4);
const support = body({x:.61,y:.91,visibility:.92},{x:.24,y:.57,visibility:.92});
for (const i of [17,19,21]) support[i]={x:.62,y:.82,visibility:.91};
for (const i of [18,20,22]) support[i]={x:.25,y:.43,visibility:.92};
for (const detected of [[upper],[upper,fist(.28,.46,-1)],[upper],[lower,upper]]) {
  const f = turn(detected,support);
  assert.ok(f.motion.steering < -20, "follow a confirmed turn with independent pose support");
  assert.equal(f.motion.signal,"off");
  assert.deepEqual(f.panel.wheel,anchor.panel.wheel);
  if (!detected.includes(lower)) assert.equal(f.markers.left,undefined,"do not draw estimated fists");
}
assert.equal(turn([upper],body()).motion.steering,0,"no supporting observations: stop scoring");
assert.ok(turn([lower,upper],body()).panel.angle < -20,"no flash to zero on recovery");
const one = run();
const xLeft = fist(.46,.6,1), xRight = fist(.21,.57,-1);
one([xLeft,xRight],body(),4);
const onlyLeft = one([xLeft],undefined,2);
assert.ok(onlyLeft.markers.left && !onlyLeft.markers.right,"preserve the side when both fists were off-centre");
const fine = run();
fine([fist(.68,.60,1),fist(.32,.60,-1)],body(),4);
assert.ok(fine([fist(.68,.62,1),fist(.32,.58,-1)],body(),3).motion.steering<0,
  "sustained small fist rotations should steer");
console.log("Knuckle position, dropouts, shoulder loss, turn and intentional switch contact passed.");
