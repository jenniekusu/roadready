import assert from "node:assert/strict";
import { createDriverMotion } from "../lib/driver-motion.ts";
import { createCockpit } from "../lib/cockpit.ts";
import { createResponseLog } from "../lib/response-log.ts";

function fist(x,y=.68,open=false) {
  const hand = [{x,y,visibility:0}];
  for (const i of [5,9,13,17]) {
    const dx = (i-11)/180;
    hand[i] = {x:x+dx,y:y-.08};
    hand[i+1] = {x:x+dx,y:y-.12};
    hand[i+3] = {x:x+dx,y:y-(open ? .19 : .06)};
  }
  return hand;
}
const near = [fist(.55),fist(.45)];
const wide = [fist(.64),fist(.36)];
const left = [fist(.63,.79),fist(.37,.56)];
const right = [fist(.63,.56),fist(.37,.79)];

function session(basic=false, driving=false, aspect=16/9) {
  const tracker=createDriverMotion(), cockpit=createCockpit(), log=createResponseLog();
  if (driving) cockpit.beginDrive();
  let t=0;
  function step(hands, count=1, {nose=.50,poseHands=hands,shoulders=true}={}) {
    const body=[], face=[];
    if (shoulders) {
      body[11]={x:.65,y:.50}; body[12]={x:.35,y:.50};
    }
    poseHands.forEach((h,i)=>{body[15+i]={...h[0],visibility:.95};});
    face[1]={x:nose,y:.33}; face[234]={x:.4,y:.3}; face[454]={x:.6,y:.3};
    let result;
    for(let i=0;i<count;i++){
      const input=tracker.update(face,body,t,aspect,basic?[]:hands,basic);
      result=cockpit.update(input,tracker.markers,body,aspect,t).motion;
      if(driving) log.record(t/1000,result);
      t+=50;
    }
    return result;
  }
  return {step,log};
}

for(const basic of [false,true]) for(const driving of [false,true]) for(const aspect of [16/9,4/3]) {
  const {step,log}=session(basic,driving,aspect);
  assert.equal(step(wide,20).head,"forward");
  if (basic) assert.notEqual(step([near[1],near[0]],6).hand,"brake","crossed wrists");
  assert.ok(step(left,5).steering<0);
  assert.ok(step(right,5).steering>0);
  assert.equal(step(near).hand,"idle","debounce");
  assert.equal(step(near).brakePending,true);
  assert.equal(step(wide).hand,"idle");
  const hold=step(near,6);
  assert.equal(hold.hand,"brake",JSON.stringify({basic,driving,aspect}));
  assert.equal(hold.signal,"off");
  assert.equal(hold.wheel,false);
  assert.equal(hold.steering,0);
  assert.equal(step(near,6,{nose:.46}).head,"right");
  const check=step(near,6,{nose:.54});
  assert.equal(check.head,"left");
  assert.equal(check.hand,"brake");
  assert.equal(check.signal,"off");
  assert.equal(step(wide).hand,"idle","release on separation");
  assert.ok(step(left,5).steering<0);
  assert.equal(log.report().events.filter(e=>e.action==="brake").length,Number(driving));
  assert.equal(log.report().events.some(e=>e.action.startsWith("signal ")),false);
}

const palmL=fist(.72,.52,true), palmR=fist(.28,.52,true);
const noisyPalm=fist(.28,.52,true);
noisyPalm[8].y=noisyPalm[12].y=.42;
for (const hands of [
  [palmL,palmR], [palmL,noisyPalm], [fist(.55,.67,true),fist(.45,.67,true)],
  [near[0]], [near[0],near[0]], [near[0],fist(.45,.84)], [fist(.57,.96),fist(.47,.96)],
]) {
  const m=session().step(hands,8);
  assert.notEqual(m.hand,"brake");
  assert.equal(m.signal,"off","no ambiguous signal");
}
const test=session();
const {step}=test;
assert.equal(step([near[1],near[0]],6,{shoulders:false}).hand,"brake","two clear hands, no shoulder dependency");
assert.equal(step([near[0]]).hand,"brake","one missed frame");
assert.equal(step(near,2).hand,"brake");
assert.equal(step([near[0]],5).hand,"idle","no stuck brake");
assert.equal(step(near).hand,"idle");
assert.equal(step(near,4).hand,"brake");
assert.equal(step([fist(.58),fist(.42)],2).hand,"brake","hysteresis");
assert.equal(step(wide).hand,"idle");
assert.equal(step(near,6,{nose:.46}).head,"right");
assert.equal(step([],6).hand,"idle");
assert.equal(step([near[0]],6,{poseHands:near}).hand,"idle","no guessed brake from one hand");
assert.equal(step(near,5).hand,"brake");
assert.equal(step(left,5).hand,"idle");
assert.ok(step(right,5).steering>0);
assert.equal(step([palmL,wide[1]],6).signal,"left");
assert.equal(step(near,6).signal,"left","leave indicator latched");
assert.equal(step(near).hand,"brake");
assert.equal(step(wide,8).signal,"left");
assert.equal(step([wide[0],palmR],6).signal,"right");
for (const direction of [-1,1]) {
  const turn=session(true).step([fist(.668,.69+direction*.125),fist(.332,.69-direction*.125)],8);
  assert.equal(turn.signal,"off","symmetrical wrist steering is not a reach");
  assert.notEqual(turn.hand,"brake");
  assert.ok(turn.steering*direction<0);
}
const gap=session();
assert.equal(gap.step(near,5).hand,"brake");
assert.equal(gap.step(wide).hand,"idle");
assert.equal(gap.step([palmL,wide[1]],2).signal,"off","no release tap");
assert.equal(gap.step([palmL,wide[1]],8).signal,"left","intentional signal after release");
console.log("Brake: close, hold, release, turns, signals, tracking gaps and head checks passed.");
