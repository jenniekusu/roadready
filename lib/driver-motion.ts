export type Point = { x: number; y: number; visibility?: number };
export type HandMarkers = {
  left?: Point; right?: Point;
  leftTip?: Point; rightTip?: Point;
  leftReach?: Point; rightReach?: Point;
  tilt?: number;
  leftSwitch?: boolean; rightSwitch?: boolean;
};
export type DriverMotion = {
  head: "left" | "right" | "forward" | "unknown";
  hand: "left" | "right" | "brake" | "idle";
  brakePending?: boolean;
  signal?: "left" | "right" | "off";
  wheel: boolean;
  steering: number;
  wrists: number;
  calibrated: boolean;
  bodyVisible: boolean;
};

export const neutralMotion: DriverMotion = {
  head: "unknown", hand: "idle", calibrated: false, bodyVisible: false,
  wheel: false, steering: 0, wrists: 0,
};

function inFrame(point?: Point): point is Point {
  return !!point && point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1;
}

function visible(point?: Point): point is Point {
  return inFrame(point) && (point.visibility ?? 1) >= 0.6;
}

function gap(a: Point, b: Point, aspect: number) {
  return Math.hypot((a.x - b.x) * aspect, a.y - b.y);
}

// Use the distance between knuckles, not the offset of the wrists. The
// thresholds scale with the driver, but stay bounded if shoulders disappear.
function together(a: Point, b: Point, aspect: number, centre: number, span: number, held: boolean) {
  const dx = Math.abs(a.x - b.x) * aspect;
  const dy = Math.abs(a.y - b.y);
  const scale = Math.min(.66, span * aspect);
  const height = (a.y + b.y) / 2;
  return dx >= Math.min(.065, aspect * .06) && dx <= scale * (held ? .65 : .49) &&
    dy <= Math.min(held ? .13 : .09, dx * (held ? .8 : .55)) &&
    Math.abs((a.x + b.x) / 2 - centre) * aspect <= scale * .43 &&
    height >= .34 && height <= .84;
}

// Independent pose landmarks can still see a low fist when the hand task
// loses its wrist crop. Never fill a gap from a wrist or past position alone.
function poseGrip(pose: Point[] | undefined, wrist: 15 | 16, aspect: number) {
  const base = pose?.[wrist];
  if (!base || (base.visibility ?? 0) < .68 || base.y > 1.10 || base.y < 0) return;
  const fingers = [2,4,6].map(i => pose?.[wrist+i]).filter(visible)
    .filter(p => (p.visibility ?? 0) >= .68 && gap(base,p,aspect) < .32);
  if (fingers.length < 2) return;
  const mean = (axis: "x"|"y") => fingers.reduce((n,p) => n + p[axis],0) / fingers.length;
  const point = { x: .25*base.x + .75*mean("x"), y: .25*base.y + .75*mean("y") };
  if (inFrame(point)) return point;
}

// Keep a slightly uncertain wrist for one tracking hiccup, but never use
// weak detections alone to acquire a grip or initiate braking.
function trackWrist() {
  let last: Point | undefined;
  let seen = -Infinity;
  return {
    reset() { last = undefined; seen = -Infinity; },
    read(point: Point | undefined, now: number, width: number) {
      if (inFrame(point)) {
        const confidence = point.visibility ?? 1;
        if (confidence >= 0.45) {
          last = point;
          seen = now;
          return point;
        }
        if (confidence >= 0.32 && last && now - seen <= 155 &&
          Math.hypot(last.x - point.x, last.y - point.y) < width * 0.25) return point;
      }
    },
  };
}

// The wrist is below and outside a closed fist and can even leave the frame.
// Average the two rows of knuckles, not the fingertips that curl across them.
function readHand(hand: Point[], aspect: number) {
  // Use complete rows at the edge too. Dropping just the off-screen row
  // would pull the marker inwards, or jump it all the way to the wrist.
  const knuckles = [5,6,9,10,13,14,17,18].map(i => hand[i]).filter(p => p &&
    p.x >= -.10 && p.x <= 1.10 && p.y >= -.15 && p.y <= 1.15);
  const full = knuckles.length >= 4;
  if (hand.length >= 21 && !full) return;
  const centre = full ? {
    x: knuckles.reduce((n,p) => n + p.x, 0) / knuckles.length,
    y: knuckles.reduce((n,p) => n + p.y, 0) / knuckles.length,
  } : hand[0];
  if (!inFrame(centre)) return;
  // Tiny foreshortened finger predictions on a fist are not deliberate
  // switch gestures. Check extension in frame-height units.
  const open = palmUp(hand, aspect);
  const pointing = inFrame(hand[5]) && inFrame(hand[6]) && inFrame(hand[8]) &&
    gap(hand[5], hand[8], aspect) > .09 &&
    gap(hand[5], hand[8], aspect) > 1.65 * gap(hand[5], hand[6], aspect) &&
    gap(centre, hand[8], aspect) > gap(centre, hand[6], aspect) + .025;
  // HandLandmarker filters presence for the entire hand. Its per-point
  // visibility can be zero even for a clear detection.
  return { hand, point: {x: centre.x, y: centre.y}, full, open, pointing };
}

function palmUp(hand: Point[], aspect: number) {
  if (!hand[0] || !inFrame(hand[9]) || gap(hand[0],hand[9],aspect) < .065) return false;
  const wrist = hand[0];
  return [5, 9, 13, 17].filter(i => {
    const base = hand[i], joint = hand[i + 1], tip = hand[i + 3];
    return inFrame(base) && inFrame(joint) && inFrame(tip) &&
      wrist.y > base.y && base.y > joint.y && joint.y > tip.y &&
      gap(wrist,tip,aspect) > .16 && gap(base,tip,aspect) > 1.65 * gap(base,joint,aspect);
  }).length >= 3;
}

// An extended arm can leave a narrow webcam frame. Only fall back to the
// elbow if it is clearly extended too, never for an arm hanging at rest.
function reaching(wrist: Point | undefined, elbow: Point | undefined, shoulder: Point, span: number,
  opposite: Point, other: Point | undefined, open: boolean) {
  const width = Math.abs(span);
  const drop = other ? (other.y - opposite.y) / width : Infinity;
  if (wrist) {
    const dy = (wrist.y - shoulder.y) / width;
    const out = (wrist.x - shoulder.x) / span;
    if (dy < -1.25 || dy > 0.78) return false;
    if (open && out >= -0.30 && dy < 0.5 && drop > 0.38 && drop - dy > 0.23) return true;
    if (out >= 0.32) return drop > 0.27 && drop - dy > 0.12;
    if (out >= 0.12) return drop > 0.42 && drop - dy > 0.22;
    return !!other && out >= 0.025 && dy < 0.33 && drop > 0.86;
  }
  return drop > 0.35 && visible(elbow) && Math.abs(elbow.y - shoulder.y) <= 0.50 * width &&
    (elbow.x - shoulder.x) / span > 0.36;
}

// Use the driver's anatomical left and right, not the mirrored preview.
// Normalised y and x are different units; convert to a common pixel scale.
function wheelAngle(left: Point, right: Point, lw: Point, rw: Point, aspect: number) {
  const span = left.x - right.x;
  const width = Math.abs(span);
  const separation = (lw.x - rw.x) / span;
  const offset = (lw.x + rw.x - left.x - right.x) / (2 * width);
  const height = (lw.y + rw.y - left.y - right.y) / (2 * width);
  if (separation < 0.28 || separation > 1.65 || Math.abs(offset) > 0.42 ||
    height < 0.10 || height > 1.08) return;
  const hands = Math.atan2(rw.y - lw.y, Math.abs(lw.x - rw.x) * aspect);
  const shoulders = Math.atan2(right.y - left.y, width * aspect);
  return Math.max(-60, Math.min(60, (hands - shoulders) * 180 / Math.PI));
}

// Use unmirrored camera input, even when CSS mirrors the self-view.
function faceOffset(face?: Point[]) {
  const nose = face?.[1], a = face?.[234], b = face?.[454];
  if (!inFrame(nose) || !inFrame(a) || !inFrame(b)) return;
  const width = Math.abs(a.x - b.x);
  if (width < 0.05) return;
  return (nose.x - (a.x + b.x) / 2) / width;
}

// Require agreement across multiple frames and a minimum elapsed time.
function stable<T>(initial: T) {
  let value = initial, candidate = initial, since = 0;
  return {
    get value() { return value; },
    push(next: T, now: number, dwell: number) {
      if (next !== candidate) {
        candidate = next;
        since = now;
      } else if (now - since >= dwell) value = next;
      return value;
    },
    reset() { value = candidate = initial; },
  };
}

export function createDriverMotion() {
  const head = stable<DriverMotion["head"]>("unknown");
  const hand = stable<DriverMotion["hand"]>("idle");
  const grip = stable(false);
  const leftTrack = trackWrist(), rightTrack = trackWrist();
  let markers: HandMarkers = {};
  let pendingTurn = 0;
  let lastPair = -Infinity;
  let pair: { left: Point; right: Point } | undefined;
  let angle = 0;
  let previous = -Infinity;
  let signalAfter = -Infinity;
  let brakeSince: number | undefined;
  let brakeSeen = -Infinity;
  let brakeHeld = false;
  let neutral: number | undefined;
  let baseline = 0, samples = 0, start = 0;

  function resetHands() {
    hand.reset();
    grip.reset();
    leftTrack.reset();
    rightTrack.reset();
    markers = {};
    lastPair = -Infinity;
    pair = undefined;
    brakeSince = undefined;
    brakeSeen = -Infinity;
    brakeHeld = false;
    angle = pendingTurn = 0;
  }

  function reset() {
    head.reset();
    resetHands();
    neutral = undefined;
    previous = signalAfter = -Infinity;
    samples = 0;
  }

  function observeFace(offset: number | undefined, now: number) {
    if (offset === undefined) {
      samples = 0;
      // A missing frame cannot confirm a turn. Retain calibration and hands,
      // but require fresh head samples when the face comes back.
      head.reset();
      return head.value;
    }
    if (neutral === undefined) {
      if (Math.abs(offset) > 0.095) { samples = 0; return "unknown"; }
      if (!samples || Math.abs(offset - baseline) > 0.035) {
        start = now;
        baseline = offset;
        samples = 0;
      }
      baseline += (offset - baseline) / ++samples;
      if (samples < 4 || now - start < 500) return "unknown";
      neutral = baseline;
    }
    const yaw = offset - neutral;
    const direction = yaw > (head.value === "left" ? 0.065 : 0.11) ? "left"
      : yaw < (head.value === "right" ? -0.065 : -0.11) ? "right" : "forward";
    return head.push(direction, now, 80);
  }

  function observeHands(pose: Point[] | undefined, now: number, aspect: number, hands: Point[][], basicMode: boolean) {
    const left = pose?.[11], right = pose?.[12];
    const span = left && right ? left.x - right.x : 0;
    const width = Math.abs(span);
    const bodyVisible = visible(left) && visible(right) && width >= .09;

    // Assign both detections together. Both fists can cross the shoulder
    // midline; neither model result order nor selfie labels identify a side.
    // A raw webcam frame always has the driver's left on its right. Pose
    // can briefly swap shoulders, especially during a shoulder check.
    const found = hands.map(h => readHand(h, aspect)).filter(h => !!h)
      .sort((a,b) => b.point.x - a.point.x);
    const poseL = poseGrip(pose, 15, aspect), poseR = poseGrip(pose, 16, aspect);
    const supported = poseL && poseR && (poseL.x - poseR.x) * aspect > .13 &&
      gap(poseL, poseR, aspect) > .26;
    const mid = bodyVisible ? (left.x + right.x) / 2 : .5;
    // Test the brake before the steering duplicate filter: neighbouring fists
    // are expected here. A single hand or a predicted grip never starts it.
    const [a,b] = found;
    const twoFists = a?.full && b?.full && !a.open && !b.open && !a.pointing && !b.pointing;
    const wristL = pose?.[15], wristR = pose?.[16];
    const basicPair = ((basicMode && !found.length) || (a && b && !a.full && !b.full)) &&
      bodyVisible && visible(wristL) && visible(wristR) && (wristL.x - wristR.x) * span > 0;
    const pa = twoFists ? a.point : basicPair ? wristL : undefined;
    const pb = twoFists ? b.point : basicPair ? wristR : undefined;
    // A wide, well-observed pose can expose two hand detections on the
    // same fist. Do not turn that steering dropout into a brake.
    const conflict = supported && twoFists && gap(poseL, poseR, aspect) > .40 &&
      (gap(a.point, poseL, aspect) > .27 || gap(b.point, poseR, aspect) > .27);
    const close = !conflict && pa && pb &&
      together(pa, pb, aspect, mid, bodyVisible ? width : .5 / aspect, brakeHeld);
    const lost = found.length < 2 && !basicPair;
    if (close || (brakeHeld && lost && now - brakeSeen <= 130)) {
      if (close) {
        if (now - brakeSeen > 150) {
          brakeSince = undefined;
          brakeHeld = false;
        }
        brakeSince ??= now;
        brakeSeen = now;
        brakeHeld ||= now - brakeSince >= 100;
      }
      grip.reset();
      hand.reset();
      angle = pendingTurn = 0;
      pair = undefined;
      lastPair = -Infinity;
      signalAfter = now + 220;
      markers = { left: pa, right: pb, leftSwitch: false, rightSwitch: false };
      return {
        wheel: false, steering: 0, bodyVisible, wrists: close ? 2 : 0,
        hand: brakeHeld ? "brake" as const : "idle" as const, brakePending: !brakeHeld,
      };
    }
    brakeSince = undefined;
    brakeHeld = false;
    // Two detections over one fist are not a steering pair. Keep the
    // detection closest to the corroborated hand, never a tiny false wheel.
    if (found.length === 2 && found.every(h => h.full) &&
      gap(found[0].point, found[1].point, aspect) < Math.min(.24, aspect * .16)) {
      const distance = (p: Point) => supported
        ? Math.min(gap(p,poseL,aspect), gap(p,poseR,aspect)) : 0;
      found.splice(distance(found[0].point) > distance(found[1].point) ? 0 : 1, 1);
    }
    const only = found.length === 1 ? found[0] : undefined;
    // A surviving fist may still be across the midline. Match it to the
    // most recent genuine pair before using shoulders as a last resort.
    const prior = only && pair && now - lastPair <= 350 ? pair : undefined;
    const nearL = only && prior ? gap(only.point, prior.left, aspect) : Infinity;
    const nearR = only && prior ? gap(only.point, prior.right, aspect) : Infinity;
    const singleRight = only && (Math.min(nearL, nearR) < .22 && Math.abs(nearL - nearR) > .06
      ? nearR < nearL : supported ? gap(only.point,poseR,aspect) < gap(only.point,poseL,aspect) : only.point.x < mid);
    const l = singleRight ? undefined : found[0];
    const r = singleRight ? found[0] : found[1];
    const basic = basicMode && bodyVisible && !found.length;
    const bridge = supported && only?.full && !only.open && !only.pointing &&
      now - lastPair < 1800 && gap(only.point, singleRight ? poseR : poseL, aspect) < .24;
    const lw = basic ? leftTrack.read(pose?.[15], now, width) : l?.point ?? (bridge ? poseL : undefined);
    const rw = basic ? rightTrack.read(pose?.[16], now, width) : r?.point ?? (bridge ? poseR : undefined);
    const wristControls = basic || !!(bodyVisible && l && r && !l.full && !r.full && visible(pose?.[15]) && visible(pose?.[16]));
    const gripping = !!bridge || !!(l && r && !wristControls && !l.open && !r.open && !l.pointing && !r.pointing);
    if (gripping && l && r) {
      lastPair = now;
      pair = { left: l.point, right: r.point };
    }
    // If one palm is recognised and the other is raised beside it with
    // partially missed fingertips, don't interpret it as an arrow tap.
    const raisedPair = l && r && (l.open || r.open) && l.hand[0] && r.hand[0] &&
      Math.abs(l.hand[0].y - r.hand[0].y) < .10 && ![l,r].some(h => h.pointing && !h.open);
    // With no finger landmarks, distinguish a balanced two-wrist tilt
    // from the off-centre reach used to hit an indicator.
    const wristTurn = wristControls && lw && rw &&
      Math.abs((lw.x + rw.x) / 2 - mid) < width * .065 &&
      Math.abs(lw.y - rw.y) > width * .32 && wheelAngle(left,right,lw,rw,aspect) !== undefined;
    const allowSwitch = !raisedPair && !wristTurn && now >= signalAfter;
    const switchL = allowSwitch && (wristControls || !!l?.open || !!l?.pointing);
    const switchR = allowSwitch && (wristControls || !!r?.open || !!r?.pointing);
    markers = {
      // Pose support is for steering only. Never label a guessed fist
      // or let it touch an indicator, even if its wrist looks plausible.
      left: basic ? lw : l?.point, right: basic ? rw : r?.point,
      leftTip: switchL && inFrame(l?.hand[8]) ? l.hand[8] : undefined,
      rightTip: switchR && inFrame(r?.hand[8]) ? r.hand[8] : undefined,
      leftReach: l?.open ? l.hand[0] : undefined, rightReach: r?.open ? r.hand[0] : undefined,
      leftSwitch: switchL, rightSwitch: switchR,
    };
    const rest = { wheel: false, steering: 0, bodyVisible, wrists: Number(!!markers.left) + Number(!!markers.right) };
    const leftOut = bodyVisible && (wristControls || l?.open) &&
      reaching(l?.hand[0] ?? lw, pose?.[13], left, span, right, r?.hand[0] ?? rw, !!l?.open && !r?.open);
    const rightOut = bodyVisible && (wristControls || r?.open) &&
      reaching(r?.hand[0] ?? rw, pose?.[14], right, -span, left, l?.hand[0] ?? lw, !!r?.open && !l?.open);
    const signal = !allowSwitch || !!leftOut === !!rightOut ? null : leftOut ? "left" : "right";
    let raw: number | undefined;
    if (lw && rw && !signal) {
      if (gripping && Math.abs(lw.x - rw.x) * aspect > .08) {
        const tilt = Math.atan2(rw.y - lw.y, Math.abs(lw.x - rw.x) * aspect);
        raw = Math.max(-60, Math.min(60, tilt * 180 / Math.PI));
      } else if (bodyVisible && wristControls) raw = wheelAngle(left, right, lw, rw, aspect);
    }

    if (raw !== undefined) {
      hand.reset();
      const wheel = grip.push(true, now, gripping ? 36 : 70);
      // Require a second sample even for an already centred grip. Level
      // hands release the wheel immediately; a single spike never steers.
      const threshold = gripping ? (angle ? 1.8 : 3) : (angle ? 2.8 : 4.5);
      const proposed = Math.abs(raw) < threshold ? 0 : Math.sign(raw);
      // Let the rim follow the first reliable measurement immediately;
      // only confirmed directions are passed to the controls and scoring.
      if (gripping) markers.tilt = proposed ? Math.round(raw) : 0;
      if (!proposed) angle = 0;
      else if (proposed === pendingTurn) {
        const weight = gripping && Math.abs(raw - angle) > 6 ? .85 : .6;
        angle = angle * raw > 0 ? weight * raw + (1 - weight) * angle : raw;
      }
      else angle = 0;
      pendingTurn = proposed;
      return { ...rest, hand: hand.value, wheel, steering: wheel ? Math.round(angle) : 0 };
    }
    grip.reset();
    angle = pendingTurn = 0;
    if (!bodyVisible || (!wristControls && !l?.open && !r?.open)) hand.reset();
    const action = signal ?? "idle";
    return { ...rest, hand: hand.push(action, now, action === "left" || action === "right" ? 150 : 80) };
  }

  function update(face: Point[] | undefined, pose: Point[] | undefined, nowMs: number,
    aspect = 16 / 9, hands: Point[][] = [], basicMode = hands.length === 0): DriverMotion {
    if (nowMs < previous || nowMs - previous > 400) reset();
    previous = nowMs;
    const direction = observeFace(faceOffset(face), nowMs);
    return { head: direction, calibrated: neutral !== undefined, ...observeHands(pose, nowMs, aspect, hands, basicMode) };
  }

  return { update, reset, get markers() { return markers; } };
}
