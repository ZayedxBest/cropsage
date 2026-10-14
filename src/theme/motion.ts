import { cubicBezier, Easing } from "react-native-reanimated";

// Easing curves from design/cropsage-v2.html, for withTiming (`ease`) and CSS animations (`css`).
const curves = {
  /** --ease */
  ease: [0.23, 1, 0.32, 1],
  /** --drawer */
  drawer: [0.32, 0.72, 0, 1],
  /** the bouncy pop used for most press/arrive effects */
  pop: [0.34, 1.56, 0.64, 1],
  /** .nav-ind, .ms-thumb */
  slide: [0.34, 1.32, 0.64, 1],
  /** language pill, onboarding progress */
  slideSoft: [0.34, 1.3, 0.64, 1],
  /** .lens-track */
  lens: [0.34, 1.18, 0.64, 1],
  /** .brackets rotation */
  brackets: [0.34, 1.4, 0.64, 1],
  /** @keyframes shake */
  shake: [0.36, 0.07, 0.19, 0.97],
  /** .ob-prog / tile press */
  bounce: [0.34, 1.45, 0.64, 1],
  /** .meet-card swap */
  cardSwap: [0.34, 1.25, 0.64, 1],
  /** @keyframes fall (confetti) */
  fall: [0.25, 0.6, 0.45, 1],
  /** .iris */
  iris: [0.65, 0, 0.35, 1],
} as const;

type Curve = keyof typeof curves;

export const ease = Object.fromEntries(
  Object.entries(curves).map(([k, [a, b, c, d]]) => [k, Easing.bezier(a, b, c, d)]),
) as Record<Curve, ReturnType<typeof Easing.bezier>>;

export const css = Object.fromEntries(
  Object.entries(curves).map(([k, [a, b, c, d]]) => [k, cubicBezier(a, b, c, d)]),
) as Record<Curve, ReturnType<typeof cubicBezier>>;
