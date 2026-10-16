@AGENTS.md

# CropSage

CropSage is a React Native app built with Expo SDK 57, TypeScript and expo-router.

## Source of truth

- `design/cropsage-v2.html` is the source of truth for every screen, color, text string, animation and interaction. Match it exactly.
- Never change the design without asking first. That includes colors, copy, spacing, timings and behavior. If the design looks wrong or incomplete (for example a missing string), stop and ask. Don't "fix" it silently.
- Port one screen at a time. Finish one screen, then stop so it can be tested on a phone before starting the next.

## Where code lives

- `src/app/` holds only screens, `_layout.tsx` files and Expo API route handlers (`src/app/api/*+api.ts`). Nothing else.
- API route handlers stay thin: parse the request, call `src/server/`, return a `Response`.
- `src/server/` is server-only code (AI providers, Supabase, secrets). The app must never import from `src/server/`; it calls the API routes through `src/lib/api.ts`.
- Everything else goes elsewhere in `src/`:
  - `src/theme/`: colors (light, dark, high contrast), fonts and the theme hook
  - `src/i18n/`: English and Arabic text (`en.ts`, `ar.ts`), copied word for word from the `T` object in the design
  - `src/state/`: saved settings, profile and checks (zustand + AsyncStorage)
  - `src/components/`: shared UI, including the three expert characters (`Expert.tsx`)
  - `src/lib/`: helpers such as haptics

## Arabic and English

- Do NOT use `I18nManager` (no `forceRTL` or `allowRTL`). It needs an app restart, and the language must switch instantly.
- Flip layout per screen: read `rtl` from `useTheme()`, then mirror with `flexDirection: 'row-reverse'`, `textAlign`, start/end positions and `scaleX: -1` wherever the design uses `[dir="rtl"]` rules or `inset-inline-*` / `margin-inline-*`.
- All visible text comes from `src/i18n`. Never hardcode strings in components.

## Motion and haptics

- Vibration uses `expo-haptics` through `src/lib/haptics.ts` (`buzz`). It respects the Vibration setting.
- Animations use `react-native-reanimated`. Port CSS keyframes and transitions with the same durations, delays and cubic-bezier curves as the design. Reanimated 4 CSS animations (`animationName` keyframes) are fine for looping ones.
- Respect the Reduce motion setting (`useTheme().reduceMotion`): skip or shorten animations as the design does with `:root.rm`.
