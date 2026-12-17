import assert from "node:assert/strict";
import { describeBrake, reviewCrossing, sidcupReference } from "../lib/junction-review.ts";
import { createResponseLog } from "../lib/response-log.ts";

const test = (samples, looks = []) => {
  const log = createResponseLog();
  for (const [time, head] of looks) {
    log.record(time, {head, hand:"idle", bodyVisible:true, calibrated:true});
  }
  return reviewCrossing(
  { start: 12.5, end: 14 }, samples.map(([time, braking]) =>
    ({ time, braking, steering: 0, indicator: "off" })), log.report());
};
assert.equal(test([]).brake, "none");
assert.match(describeBrake(test([])), /No brake input/);
assert.match(describeBrake(test([[0,false]])), /No brake input/);
assert.match(describeBrake(test([[13,true]])), /0\.5s after/);
assert.match(describeBrake(test([[10,true]])), /throughout/);
assert.match(describeBrake(test([[10,true],[13,false]])), /released/);
assert.equal(test([[1,true],[2,false]]).held, 0);
assert.equal(test([[10,true],[12.5,false]]).brake, "none");
assert.equal(test([[10,true],[14,false]]).brake, "held");
assert.equal(test([[10,true],[12,true],[13,false],[13.5,true]]).held, 1);
assert.equal(test([[10,true],[13,false],[13.5,true]]).brake, "released");
assert.equal(test([[13,true]]).delay, 0.5);
assert.equal(test([[14,true]]).brake, "none");
const both = test([], [[9,"right"],[9.2,"right"],[11,"left"],[11.3,"left"]]);
assert.equal(both.leftAt,11);
assert.equal(both.rightAt,9);
// A turn after the white car passes belongs to the same junction, not to the approach.
const recheck = test([], [[9,"right"],[9.2,"right"],[14.2,"left"],[14.5,"left"]]);
assert.equal(recheck.leftAt,14.2);
assert.equal(recheck.rightAt,9);
assert.deepEqual(recheck.turns.map(e=>e.action),["look right","look left"]);
assert.equal(sidcupReference(14,24),null);
assert.equal(sidcupReference(14.7,30),null);
assert.deepEqual(sidcupReference(14.7,24),{start:12.5,end:14});
const jitter = test([], [[4,"left"],[4.3,"left"],[10,"left"],[10.05,"forward"],[15.99,"right"],[16.2,"right"]]);
assert.equal(jitter.leftAt,undefined);
assert.equal(jitter.rightAt,undefined);
assert.deepEqual(jitter.turns,[]);
const steady = Array.from({length:76}, (_,i) => [8.5 + i / 10,i >= 10 && i < 16 ? "left" : "forward"]);
assert.equal(test([],steady).scan,"left");
assert.equal(test([],steady.filter(([time]) => time < 12 || time > 13)).scan,"incomplete");
assert.equal(test([],[]).scan,"incomplete");
assert.equal(both.scan,"both");
assert.equal(recheck.scan,"both");
assert.equal(test([],steady.map(([t])=>[t,"forward"])).scan,"neither");
assert.equal(test([],steady.map(([t,d])=>[t,d === "left" ? "right" : d])).scan,"right");
assert.equal(test([],[[8.2,"left"],[8.5,"left"],[8.8,"left"]]).leftAt,undefined);
assert.equal(test([],[[11,"left"],[11.3,"left"],[17,"right"],[17.5,"right"]]).rightAt,undefined);
// A held brake remains visible on the timeline after the car has passed;
// only the overlap is scored.
const braking = test([[12.1,true],[15,false]]);
assert.equal(braking.held,1.5);
assert.deepEqual(braking.spans,[{start:12.1,end:15}]);

function steer(samples) {
  const log = createResponseLog();
  for (const [time, angle] of samples) {
    if (angle === "pause") log.pause();
    else log.record(time, {hand:"idle", wheel:angle !== null, steering:angle ?? 0});
  }
  return reviewCrossing({start:12.5,end:14}, [], log.report()).steeringPoint;
}
assert.equal(steer([[18,-6],[18.1,-7],[18.15,-8]]),1,"sustained camera left turn");
assert.equal(steer([[18,-10],[18.1,null],[18.2,-12]]),null,"no bridging lost hands");
assert.equal(steer([[18,-10],[18.1,"pause"],[18.2,-12]]),null,"no bridging paused samples");
assert.equal(steer([[18,-10],[18.4,-10]]),null,"sparse samples do not establish a turn");
assert.equal(steer([[18,-10],[18.1,0],[18.2,-10]]),null,"no combining two spikes");
assert.equal(steer([[17.4,-10],[17.55,-10],[22.4,-10],[22.6,-10]]),null,"clip window bounds");
assert.equal(steer([[22.3,-10],[22.4,-10],[22.5,-10]]),1,"inclusive window end");
assert.equal(steer([]),null,"no camera observations");
const observed = Array.from({length:51}, (_,i) => [17.5 + i/10, i === 20 ? -15 : 0]);
assert.equal(steer(observed),0,"a single spike earns no point");
assert.equal(steer(observed.map(([t])=>[t,10])),0,"right does not earn the left-turn point");
assert.equal(steer(observed.map(([t])=>[t,-5])),0,"small drift earns no point");
assert.equal(steer(observed.slice(10)),null,"missing start");
assert.equal(steer(observed.slice(0,-10)),null,"missing end");
assert.equal(steer(observed.filter(([t])=>t < 19 || t > 20)),null,"missing middle");
assert.equal(steer(observed.map(([t,a])=>[t, t === 20 ? null : a])),null,"explicit tracking gap");
console.log("Junction input timing checks passed.");
