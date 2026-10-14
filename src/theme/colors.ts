// Color tokens from the :root rules in design/cropsage-v2.html.

/** Status blocks and fixed colors: the same in every theme. */
export const fixed = {
  frond: "#2F7A44", // fresh leaf green: sure / experts / primary
  frondHi: "#3A8A4C",
  frondDeep: "#1F5A30",
  amber: "#EFA83C", // ripe amber: not sure yet / attention
  amberHi: "#F5B856",
  amberDeep: "#C9811C",
  soilDeep: "#1E150F",
  brick: "#B4482A",
  kInk: "#2A1E14",
  kWhite: "#FFFFFF",
} as const;

export type Palette = {
  paper: string;
  film: string; // pale sage: every soft surface
  ink: string; // soil brown text
  muted: string;
  line: string;
  frondSoft: string; // green-tinted surfaces tied to expert content
  amberSoft: string;
  soil: string; // weeds
  /** Green text on film/paper (`.lc-all`, `.stat b`, `.oi`, `.wm .sage`). #7FC08F in dark. */
  frondText: string;
  /** Amber text/icon on soft surfaces (`.tip-ic`, `.sb-steps em`). Amber in dark. */
  amberText: string;
};

const light: Palette = {
  paper: "#FFFFFF",
  film: "#EEF3EA",
  ink: "#2A1E14",
  muted: "#5C5247",
  line: "#D6DECF",
  frondSoft: "#DCEEDD",
  amberSoft: "#FCEBCB",
  soil: "#30231A",
  frondText: fixed.frond,
  amberText: fixed.amberDeep,
};

const dark: Palette = {
  paper: "#15120E",
  film: "#241E18",
  ink: "#F3EDE4",
  muted: "#BFB2A3",
  line: "#3B3128",
  frondSoft: "#1D3123",
  amberSoft: "#3A2A14",
  soil: "#3A2B1E",
  frondText: "#7FC08F",
  amberText: fixed.amber,
};

/** :root[data-contrast="high"] */
const highContrastLight: Partial<Palette> = {
  muted: "#2A1E14",
  line: "#5E6B57",
  film: "#E1E9DB",
  frondSoft: "#CFE5D1",
};

/** :root[data-contrast="high"][data-theme="dark"] */
const highContrastDark: Partial<Palette> = {
  muted: "#F2ECE4",
  line: "#A2937F",
  film: "#2E241B",
};

export function getPalette(isDark: boolean, highContrast: boolean): Palette {
  const base = isDark ? dark : light;
  if (!highContrast) return base;
  return { ...base, ...(isDark ? highContrastDark : highContrastLight) };
}

export type Colors = Palette & typeof fixed;
