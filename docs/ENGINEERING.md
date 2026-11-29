See also [AGENTS.md](../AGENTS.md) for the Expo tooling rules.

# CropSage

CropSage is a React Native app built with Expo SDK 58, TypeScript and expo-router.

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

## Backend

- Only open-weight models. Hosted providers like OpenRouter are allowed for testing; production runs on our own vLLM servers.
- The base model and weed detector are our own HTTP services; the experts and judge run on vLLM (OpenAI-compatible API, guided JSON), or on OpenRouter with `AI_PROVIDER=openrouter` for testing. Endpoints and model names live in `.env` (see `.env.example`).
- Until the base model is trained, hosted test mode takes the first answer from Sprout's model. That code is marked TEMPORARY in `src/server/basemodel.ts`. Weeds stay mocked until our detector is connected; never use a VLM for weeds.
- `MOCK_AI=1` and `MOCK_STORAGE=1` run the whole app without a GPU server or Supabase. Keep both paths working. In development a small MOCK badge shows on screen whenever anything is mocked.
- Every API request logs one line in the terminal (route, status, time, which models answered) through `handle()` in `src/server/http.ts`. Never log photos, tokens or codes.
- `src/i18n/catalog.ts` is the list of known crops and diseases. Every model answer is validated against it before it reaches the app.
- In every schema a model fills, free-text fields go last. With a required field after the text, models often loop on whitespace until they run out of tokens. For the same reason, never use an open-ended list of choices (models repeat items until they run out of tokens): use a fixed set of yes/no fields, as `SignsSchema` in `src/server/guide.ts` does.
- The vision models look before they decide: crop first, then the yes/no signs, then the disease. `src/server/guide.ts` describes every crop and disease in the catalog; keep it in step with `catalog.ts` (the types enforce this).
- The debate runs on the server independently of the phone's connection (`src/server/debateJobs.ts`); the app reconnects with the debate id if the stream drops. Keep the keep-alive pings and the resume path working. Production runs on EAS Hosting (Cloudflare Workers): no server memory is shared between requests, so anything a later request needs goes through the store, and background work goes through `runTask`. Native addons such as `sharp` cannot run there.
- Never give a server secret an `EXPO_PUBLIC_` prefix. The only public variable is `EXPO_PUBLIC_API_URL`, set per profile in `eas.json`.
- Server keys live in the EAS `production` environment with `sensitive` visibility, because EAS Hosting cannot deploy `secret` ones. App builds use the `preview` environment so these keys never reach a build machine. Deploy with `npm run deploy:api`; a deployment keeps the variables it was created with, so redeploy after changing one.

## Arabic and English

- Do NOT use `I18nManager` (no `forceRTL` or `allowRTL`). It needs an app restart, and the language must switch instantly.
- Flip layout per screen: read `rtl` from `useTheme()`, then mirror with `flexDirection: 'row-reverse'`, `textAlign`, start/end positions and `scaleX: -1` wherever the design uses `[dir="rtl"]` rules or `inset-inline-*` / `margin-inline-*`.
- All visible text comes from `src/i18n`. Never hardcode strings in components.

## Motion and haptics

- Vibration uses `expo-haptics` through `src/lib/haptics.ts` (`buzz`). It respects the Vibration setting.
- Animations use `react-native-reanimated`. Port CSS keyframes and transitions with the same durations, delays and cubic-bezier curves as the design. Reanimated 4 CSS animations (`animationName` keyframes) are fine for looping ones.
- Respect the Reduce motion setting (`useTheme().reduceMotion`): skip or shorten animations as the design does with `:root.rm`.
