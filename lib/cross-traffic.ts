// Calibrated to the near lane of this Sidcup shot, not a general vehicle detector.
// A bright patch must traverse three windows in order and then leave the frame.
function occupied(pixels: Uint8ClampedArray, x: number) {
  let bright = 0;
  for (let y = 59; y < 77; y++) {
    const row = (y * 160 + x) * 4;
    for (let i = row; i < row + 40 * 4; i += 4) {
      if (pixels[i] + pixels[i + 1] + pixels[i + 2] < 3 * 124) continue;
      bright++;
      if (bright >= 45) return true;
    }
  }
  return false;
}

export function createCrossTrafficDetector() {
  let phase: "reset" | "clear" | "right" | "middle" | "left" = "reset";
  let previous = -Infinity;
  let start = 0;

  return {
    // 160 × 90 RGBA, sampled at about 8 Hz. Use media time, not wall time.
    push(pixels: Uint8ClampedArray, timeSec: number): { start: number; end: number } | null {
      const skipped = timeSec < previous || timeSec - previous > 0.45;
      const timedOut = phase !== "clear" && timeSec - start > 2.5;
      if (skipped || timedOut) phase = "reset";
      previous = timeSec;

      const right = occupied(pixels, 120);
      const middle = occupied(pixels, 60);
      const left = occupied(pixels, 0);
      if (!right && !middle && !left) {
        const crossed = phase === "left";
        phase = "clear";
        return crossed ? { start, end: timeSec } : null;
      }

      if (right && left) {
        phase = "reset"; // Broad lighting change, not a passing object.
      } else if (phase === "clear") {
        phase = right && !middle ? "right" : "reset";
        start = timeSec;
      } else if (phase === "right" && middle && !left) {
        phase = "middle";
      } else if (phase === "middle" && left) {
        phase = "left";
      }
      return null;
    },
  };
}
