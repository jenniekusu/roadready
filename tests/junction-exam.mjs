import assert from "node:assert/strict";
import { reviewCrossing } from "../lib/junction-review.ts";
import { createResponseLog } from "../lib/response-log.ts";

const car = {start:12.5, end:14};
const signal = (time, indicator = "left") => ({time, indicator, braking:false, steering:0});
const early = [signal(5), signal(6,"off")];
const look = (time, side, duration = .2) => [[time,side],[time+duration,side]];
const first = [...look(9,"right"), ...look(10,"left")];
const twice = [...first, ...look(12,"right"), ...look(15,"left")];

function grade(inputs, samples, crossing = car) {
  const log = createResponseLog();
  for (const [time, head, indicator = "off"] of samples) {
    if (head === "pause") log.pause();
    else log.record(time, {head, signal:indicator, hand:"idle", calibrated:true, steering:0, wheel:false});
  }
  return reviewCrossing(crossing, inputs, log.report()).exam;
}

const full = {score:100, completed:true, signalAt:5, signalPoints:50, left:2, right:2, lookPoints:50};
assert.deepEqual(grade(early,twice), full);
assert.deepEqual(grade([],[[5,"forward","left"], ...twice]), full, "camera signal alone");
assert.deepEqual(grade(early,first), {...full, left:1, right:1, lookPoints:0, score:50, completed:false});
assert.equal(grade(early,twice.slice(0,-2)).score,50,"one side short");
assert.equal(grade(early,[]).score,50,"camera off");
assert.equal(grade([],[]).score,0,"no evidence");
assert.equal(grade([signal(8,"right")],twice).score,50,"wrong direction");
assert.equal(grade([signal(12.499)],twice).score,100);
assert.equal(grade([signal(12.5)],twice).score,50,"not before crossing");
assert.equal(grade([signal(14)],twice).score,50);
assert.equal(grade([signal(14)],twice).signalAt,14,"show late time");
assert.equal(grade([signal(12.4)],twice,{start:12.3,end:14}).score,50,"use actual crossing");
assert.equal(grade([{...signal(12,"off"),braking:true,steering:-30}],[]).score,0);

const recheck = [
  ...look(8.5,"left",.15), [9,"forward"], ...look(10,"left"),
  ...look(11,"right"), [12,"forward"], ...look(15.8,"right"),
];
assert.deepEqual(grade(early,recheck),full,"same side can count again after facing forward");
for (const missing of ["unknown","pause"]) {
  const lost = recheck.map(([t,d]) => [t,d === "forward" ? missing : d]);
  assert.deepEqual(grade(early,lost),grade(early,first),"dropout is not a new look");
}
assert.equal(grade(early,[...first,...look(13,"right",.1),...look(15,"left")]).score,50,"brief jitter");
assert.equal(grade(early,[...look(8,"left"),...first,...look(13,"right")]).left,1,"too early");
assert.equal(grade(early,[...first,...look(13,"right"),...look(15.9,"left")]).left,1,"too late");
assert.equal(grade(early,[...look(9,"left"),...look(10,"left"),...look(11,"left"),...look(12,"left")]).left,1);
assert.equal(grade(early,[...twice,...look(15.5,"right")]).score,100,"no extra points");
console.log("Junction exam: signal timing, head checks, dropouts and 0/50/100 scores passed.");
