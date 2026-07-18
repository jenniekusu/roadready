import assert from "node:assert/strict";
import { orientationToSteering } from "../lib/steering.ts";

assert.equal(
  orientationToSteering(120, 100, true),
  -27,
  "turning the landscape phone left must produce negative/LEFT steering",
);
assert.equal(
  orientationToSteering(80, 100, true),
  27,
  "turning the landscape phone right must produce positive/RIGHT steering",
);
assert.equal(orientationToSteering(5, 355, true), -13, "left steering must remain correct across 360 degrees");

console.log("steering direction regression: pass");
