import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createCrossTrafficDetector } from "../lib/cross-traffic.ts";

const size = 160 * 90 * 4;
function frame(x) {
  const pixels = new Uint8ClampedArray(size);
  if (x !== undefined) {
    for (let y = 60; y < 72; y++) {
      const i = (y * 160 + x) * 4;
      pixels.fill(210, i, i + 20 * 4);
    }
  }
  return pixels;
}

function observe(frames, fps = 8, offset = 0) {
  const detector = createCrossTrafficDetector();
  const events = [];
  for (const [i, pixels] of frames.entries()) {
    const event = detector.push(pixels, offset + i / fps);
    if (event) events.push(event);
  }
  return events;
}

const [clear, right, centre, left] = [undefined, 130, 70, 10].map(frame);
const passage = [clear, right, right, centre, left, clear, clear];
assert.deepEqual(observe([...passage, ...passage], 8, 37), [
  { start: 37.125, end: 37.625 },
  { start: 38, end: 38.5 },
]);
assert.deepEqual(observe([...passage].reverse()), []);
assert.deepEqual(observe([clear, right, new Uint8ClampedArray(size).fill(255), left, clear]), []);
assert.deepEqual(observe([clear, right, ...Array(24).fill(centre), left, clear]), []);
for (const jump of [-3, 5]) {
  const detector = createCrossTrafficDetector();
  passage.forEach((pixels, i) => {
    assert.equal(detector.push(pixels, i / 8 + (i >= 4 ? jump : 0)), null);
  });
}
console.log("Cross-traffic synthetic checks passed.");

// Optionally provide the private Sidcup clip as the first argument. Requires ffmpeg.
if (process.argv[2]) {
  for (const fps of [6, 8, 10]) {
    const data = execFileSync("ffmpeg", [
      "-v", "error", "-i", process.argv[2], "-vf", `fps=${fps},scale=160:90`,
      "-f", "rawvideo", "-pix_fmt", "rgba", "pipe:1",
    ], { maxBuffer: 64e6 });
    const frames = Array.from({ length: data.length / size }, (_, i) =>
      new Uint8ClampedArray(data.buffer, data.byteOffset + i * size, size)
    );
    const events = observe(frames, fps);
    assert.equal(events.length, 1, JSON.stringify(events));
    const [{ start, end }] = events;
    assert.ok(Math.abs(start - 12.5) < 0.3 && Math.abs(end - 14) < 0.3);
    assert.deepEqual(observe(frames, fps, 40), [{ start: 40 + start, end: 40 + end }]);
    console.log(`${fps} Hz: ${start.toFixed(2)}–${end.toFixed(2)} s`);
  }
}
