const clampSteering = (value: number) => Math.max(-42, Math.min(42, value));

function shortestAngleDelta(value: number, baseline: number) {
  return ((value - baseline + 540) % 360) - 180;
}

export function orientationToSteering(angle: number, baseline: number, usesAlpha: boolean) {
  const delta = usesAlpha ? shortestAngleDelta(angle, baseline) : angle - baseline;
  return Math.round(clampSteering(-delta * 1.35));
}
