import Svg, { Circle, Path, Rect } from "react-native-svg";

// Line icons from design/cropsage-v2.html (24×24, currentColor -> `color`).
type P = { size?: number; color: string };

const line = (color: string, w: number) =>
  ({ fill: "none", stroke: color, strokeWidth: w, strokeLinecap: "round", strokeLinejoin: "round" }) as const;

export const CamIcon = ({ size = 26, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" {...line(color, 2)}>
    <Path d="M3 8h4l2-3h6l2 3h4v12H3z" />
    <Circle cx={12} cy={13} r={4} />
  </Svg>
);

export const GearIcon = ({ size = 24, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" {...line(color, 2)}>
    <Circle cx={12} cy={12} r={3.2} />
    <Path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </Svg>
);

export const BackIcon = ({ size = 24, color, flip }: P & { flip?: boolean }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" {...line(color, 2.4)} style={flip ? { transform: [{ scaleX: -1 }] } : undefined}>
    <Path d="M15 18l-6-6 6-6" />
  </Svg>
);

export const BellIcon = ({ size = 24, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" {...line(color, 2)}>
    <Path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" />
    <Path d="M10 21h4" />
  </Svg>
);

/** Small leaf in the mode switch. */
export const LeafIcon = ({ size = 20, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" {...line(color, 2.2)}>
    <Path d="M5 19c0-8 5-14 15-15-1 10-7 15-15 15z" />
    <Path d="M5 19l8-8" />
  </Svg>
);

/** Small sprout in the mode switch. */
export const WeedIcon = ({ size = 20, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" {...line(color, 2.2)}>
    <Path d="M12 21v-8" />
    <Path d="M12 13c0-4-3-6-7-6 0 4 3 6 7 6z" />
    <Path d="M12 11c0-3 2-5 6-5 0 3-2 5-6 5z" />
  </Svg>
);

/** CropSager: the rover with its camera mast (not in the design). */
export const RoverIcon = ({ size = 20, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" {...line(color, 2.2)}>
    <Path d="M4 16h16v-4H4z" />
    <Path d="M14 12V5h4" />
    <Circle cx="7.5" cy="18.5" r="1.8" />
    <Circle cx="16.5" cy="18.5" r="1.8" />
  </Svg>
);

export const BulbIcon = ({ size = 22, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" {...line(color, 2)}>
    <Path d="M9 18h6M10 21h4" />
    <Path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" />
  </Svg>
);

/** SB_CHECK / the crop check mark. */
export const CheckIcon = ({ size = 16, color, w = 3.2 }: P & { w?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" {...line(color, w)}>
    <Path d="M5 12.5l4.5 4.5L19 7.5" />
  </Svg>
);

export const PlusIcon = ({ size = 18, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" {...line(color, 3)}>
    <Path d="M12 5v14M5 12h14" />
  </Svg>
);

export const XIcon = ({ size = 14, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" {...line(color, 3)}>
    <Path d="M6 6l12 12M18 6 6 18" />
  </Svg>
);

/** CHEV_ROW (20px, stroke 2.4) and CHEV (12px, stroke 3). Flip in RTL. */
export const ChevIcon = ({ size = 20, color, w = 2.4, flip }: P & { w?: number; flip?: boolean }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" {...line(color, w)} style={flip ? { transform: [{ scaleX: -1 }] } : undefined}>
    <Path d="M9 6l6 6-6 6" />
  </Svg>
);

/** The sun-like settings icon on Profile's link row. */
export const SettingsSunIcon = ({ size = 24, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" {...line(color, 2)}>
    <Circle cx={12} cy={12} r={3.2} />
    <Path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1" />
  </Svg>
);

/** Speech bubble (`.hc-play`, welcome point 3). */
export const ChatIcon = ({ size = 22, color, w = 2.2 }: P & { w?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" {...line(color, w)}>
    <Path d="M4 5h16v10H9l-5 4z" />
    <Path d="M8 9h8M8 12h5" />
  </Svg>
);

export const BoltIcon = ({ size = 22, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" {...line(color, 2.2)}>
    <Path d="M13 2 4 14h7l-1 8 9-12h-7z" />
  </Svg>
);

/** STAR sparkle. */
export const StarIcon = ({ size = 16, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
    <Path d="M12 1l2.6 8.4L23 12l-8.4 2.6L12 23l-2.6-8.4L1 12l8.4-2.6z" />
  </Svg>
);

/** Generic 24×24 line icon from raw path data (onboarding option icons). */
export const PathIcon = ({ size = 24, color, d, w = 2 }: P & { d: string[]; w?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" {...line(color, w)}>
    {d.map((p) => (
      <Path key={p} d={p} />
    ))}
  </Svg>
);

export const NavHomeIcon =({ size = 26, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
    <Path d="M3 10.6 12 3.4l9 7.2V20a1.2 1.2 0 0 1-1.2 1.2H15v-6.2H9v6.2H4.2A1.2 1.2 0 0 1 3 20z" />
  </Svg>
);

export const NavHistoryIcon = ({ size = 26, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" {...line(color, 2.2)}>
    <Rect x={4} y={3} width={16} height={18} rx={3.5} />
    <Path d="M8 8h8M8 12h8M8 16h5" />
  </Svg>
);

export const NavProfileIcon = ({ size = 26, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
    <Circle cx={12} cy={8} r={4.3} />
    <Path d="M3.8 20.2c.9-4 4.2-6.2 8.2-6.2s7.3 2.2 8.2 6.2a.9.9 0 0 1-.9 1.1H4.7a.9.9 0 0 1-.9-1.1z" />
  </Svg>
);
