import type { DriverMotion, Point } from "@/lib/driver-motion";
import type { Cockpit } from "@/lib/cockpit";

type WristOverlayProps = {
  left?: Point;
  right?: Point;
  leftTip?: Point;
  rightTip?: Point;
  cockpit?: Cockpit;
  motion: DriverMotion;
  aspect: number;
};

const ink = "#081611";
const ice = "#7ce6d7";
const lime = "#c9ff4a";

function SteeringWheel({ motion, angle }: { motion: DriverMotion; angle: number }) {
  const active = motion.wheel;
  return (
    <g data-wheel="" data-active={active}
      style={{ transform: `rotate(${angle}deg)`, transition: "transform 45ms linear" }}
      strokeLinecap="round" strokeLinejoin="round">
      {/* Local radius 50. Open spaces between the spokes keep the camera visible. */}
      <circle r="50" fill="none" stroke="#0c151a" strokeWidth="9" strokeOpacity=".77" />
      <circle r="54" fill="none" stroke={ice} strokeOpacity=".9" strokeWidth="1.3" />
      <circle r="46" fill="none" stroke="#e1fcff" strokeOpacity=".43" />
      <path d="M-47 -17 A50 50 0 0 0 -47 17 M47 -17 A50 50 0 0 1 47 17"
        fill="none" stroke={ice} strokeWidth="6" strokeOpacity=".85" />
      <path d="M-46 -7 L-6 -3 H6 L46 -7 V2 L14 10 Q8 13 6 46 H-6 Q-8 13 -14 10 L-46 2 Z"
        fill="#122328" fillOpacity=".8" stroke={ice} strokeOpacity=".56" strokeWidth="1.2" />
      <path d="M-39 -2 L-20 1 M39 -2 L20 1 M0 22 V38" stroke={ice} strokeWidth="2" strokeOpacity=".76" />
      <circle r="14" fill="#0c1a1b" fillOpacity=".94" stroke={ice} strokeWidth="1.6" />
      <path d="M-6 3 L0 -3 L6 3" fill="none" stroke={active ? lime : ice} strokeWidth="3" />
      <rect x="-3" y="-55" width="6" height="10" rx="1.7" fill={lime} />
    </g>
  );
}

export function WristOverlay({ left, right, leftTip, rightTip, motion, aspect, cockpit }: WristOverlayProps) {
  if (!left && !right && !cockpit) return null;

  // Match the video’s object-contain box. Mirror positions, never the labels.
  const height = 160;
  const width = height * aspect;
  const x = (point: Point) => (1 - point.x) * width;
  const y = (point: Point) => point.y * height;
  const signal = motion.signal ?? motion.hand;

  function stalk(panel: Cockpit, side: "left" | "right") {
    const target = panel[side];
    const active = signal === side;
    const reaching = panel.contact === side;
    const progress = reaching ? Math.min(1, Math.max(0, panel.progress)) : 0;
    const colour = active || reaching ? lime : ice;
    const arm = `M${x(panel.wheel)} ${y(panel.wheel)} L${x(target)} ${y(target)}`;
    return (
      <g data-switch={side} data-active={active}>
        <path d={arm} stroke="#101c21" strokeOpacity=".68" strokeWidth="5.5" />
        <path d={arm} stroke={colour} strokeOpacity={active ? .92 : .52} strokeWidth="1.2" />
        <g transform={`translate(${x(target)} ${y(target)}) scale(${target.radius * height / 16})`}>
          {(active || reaching) && <circle r="19" fill={lime} fillOpacity=".22" />}
          <circle r="16" fill={active ? lime : ink} fillOpacity={active ? .95 : .74}
            stroke={colour} strokeOpacity={active ? 1 : .65} strokeWidth="1.5" />
          {reaching && <circle r="15" pathLength="1" strokeDasharray={`${progress} 1`} transform="rotate(-90)"
            fill="none" stroke={active ? ink : lime} strokeWidth="3" />}
          <path d="M8 0 H-8 M-1 -7 L-8 0 L-1 7" transform={side === "right" ? "scale(-1 1)" : undefined}
            fill="none" stroke={active ? ink : "#fff"} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </g>
    );
  }

  function marker(point: Point, side: "left" | "right") {
    const colour = motion.hand === "brake" ? "#ffc579" : signal === side ? lime : ice;
    const active = motion.wheel || signal === side || motion.hand === "brake";
    return (
      <g transform={`translate(${x(point)} ${y(point)})`}>
        {active && <circle r="12" fill={colour} fillOpacity=".23" />}
        <circle r="8.5" fill={active ? colour : ink} stroke={active ? ink : colour} strokeWidth="1.5" />
        <text textAnchor="middle" y="3.5" fontSize="10.5" fontWeight="700" fill={active ? ink : "#fff"}>
          {side === "left" ? "L" : "R"}
        </text>
      </g>
    );
  }

  return (
    <svg className="rr-wrist-overlay" aria-hidden="true" viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid meet" width="100%" height="100%"
      style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "visible" }}>
      {/* The bottom of the rim can extend into the camera's control strip. */}
        {cockpit && <>
          {stalk(cockpit, "left")}
          {stalk(cockpit, "right")}
          <g transform={`translate(${x(cockpit.wheel)} ${y(cockpit.wheel)}) scale(${cockpit.wheel.radius * height / 50})`}>
            <SteeringWheel motion={motion} angle={cockpit.angle} />
          </g>
        </>}
        {left && marker(left, "left")}
        {right && marker(right, "right")}
        {[leftTip, rightTip].map((p,i) => p && <circle key={i} cx={x(p)} cy={y(p)} r="3"
          fill="white" stroke={ink} strokeWidth="1.25"/>)}
    </svg>
  );
}
