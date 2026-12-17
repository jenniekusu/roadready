import assert from "node:assert/strict";
import {createDriverMotion} from "../lib/driver-motion.ts";
import {createCockpit} from "../lib/cockpit.ts";
import {createResponseLog} from "../lib/response-log.ts";

for (const aspect of [16/9, 4/3]) {
  const camera = createDriverMotion(), cockpit = createCockpit();
  let t = 0;
  const l = {x:.62,y:.68}, r = {x:.38,y:.68};
  function frame(left, right, count=1, tips={}) {
    let state;
    for(let i=0;i<count;i++){
      const p = [];
      p[11]={x:.65,y:.5}; p[12]={x:.35,y:.5};
      p[15]=left;p[16]=right;
      const motion = camera.update(undefined,p,t,aspect);
      state=cockpit.update(motion,{...camera.markers,...tips},p,aspect,t);
      t+=80;
    }
    return state;
  }
  const {panel} = frame(l,r,5);
  assert.ok(panel.left.x>l.x && panel.right.x<r.x);
  assert.equal(panel.wheel.x,.5);
  assert.deepEqual(frame(undefined,undefined).panel.wheel,panel.wheel);
  assert.equal(frame(panel.left,r).motion.signal,"off","one frame is not a tap");
  assert.equal(frame(panel.left,r,4).motion.signal,"left");
  assert.equal(frame(panel.left,r,12).motion.signal,"left","hold doesn't repeat");
  assert.equal(frame(l,r,5).motion.signal,"left","latched while centred");
  const turn = frame({...l,y:.75},{...r,y:.55},5).motion;
  assert.ok(turn.steering<0 && turn.signal==="left");
  const log=createResponseLog();
  log.record(2,turn);
  assert.deepEqual(log.report().events.map(e=>e.action).sort(),["signal left","steer left"]);
  assert.equal(frame(panel.left,r,5).motion.signal,"off","second tap cancels");
  frame(l,r,5);
  assert.equal(frame(l,r,5,{rightTip:panel.right}).motion.signal,"right","fingertip contact");
  frame(l,r,5);
  assert.equal(frame(panel.left,r,5).motion.signal,"left","opposite switch");
  cockpit.beginDrive();
  assert.equal(frame(panel.left,r,6).motion.signal,"off","still touching when starting");
  frame(l,r,5);
  assert.equal(frame(panel.left,r,5).motion.signal,"left","deliberate touch after starting");
  const brake=frame({x:.55,y:.66},{x:.45,y:.66},5).motion;
  assert.equal(brake.hand,"brake");
  assert.equal(brake.signal,"left");
  cockpit.reset();
  assert.equal(frame(l,r,6).motion.signal,"off","practice does not leak");
  assert.equal(frame(panel.left,panel.right,6).motion.signal,"off","simultaneous touches");
  frame(l,r,5);
  assert.equal(frame({...l,y:.77},{...r,y:.53},6).motion.signal,"off","turn safely inside");
  assert.equal(frame(l,r,4).motion.signal,"off");
  assert.equal(frame(l,r,6,{leftTip:panel.left}).motion.signal,"left");
  frame(l,r,5);
  assert.equal(frame(l,r,5,{leftTip:panel.left}).motion.signal,"off","second fingertip touch");
}
console.log("Cockpit: visual targets, trigger, latch, cancel, turn, brake and reset passed.");
