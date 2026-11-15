# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

## Weed service

Weed checks use our teammate's weed service (`weed-vlm-service` 2.x, answer format 2), checked out next to
this repo as `../weed-vlm-service`. Only our backend calls it: it has no authentication, rate limit or
TLS, so the phone never talks to it and it must only listen on this machine.

First time only (ask the service owner for access to the private model repo and image):

```bash
cd ../weed-vlm-service
docker login ghcr.io -u YOUR_GITHUB_USER   # password: a classic GitHub token with only read:packages
hf auth login                              # a Hugging Face read token
bash scripts/download_models.sh            # ~6.3 GB of model files into ./models
```

Start it, bound to 127.0.0.1 with our override. With an NVIDIA GPU use the `gpu` profile (tuned in
the override for a 4 GB card such as a GTX 1650; it pulls the llama.cpp CUDA image, a few GB, the first
time). Without one, use `cpu` instead of `gpu` in every command below.

```bash
cd ../weed-vlm-service
docker compose -f compose.yaml -f ../cropsage/deploy/weed-service.compose.override.yaml --profile gpu up -d
docker compose -f compose.yaml -f ../cropsage/deploy/weed-service.compose.override.yaml --profile gpu ps
curl -s http://localhost:8000/health      # wait for {"status":"ok","llm":true,"sam":true,...}
```

To switch between `cpu` and `gpu`, run `down` with the old profile first (both answer as the same model server).

`ps` should show the app on `127.0.0.1:8000->8000/tcp`, not `0.0.0.0:8000`. If it was already
running without the override, run the same `up -d` command again to recreate it.

Then put `WEEDS_URL=http://localhost:8000` in `.env` and (re)start `npx expo start`. Each weed check
logs a line such as `[api] POST /api/weeds 200 9.6s  weeds=weed_vlm_v2-Q4_K_M  [weeds 3 shown of 3]`.

- Service 2.x uses an 8B model (~6.3 GB of files, ~6.7 GB of GPU memory with every layer on the GPU),
  so on a 4 GB card most of it runs on the CPU: about 24-29 s per photo with the `gpu` profile on a
  GTX 1650 (service 1.x's 4B model took 11-13 s). Photos are sent one at a time and wait in our queue
  (`WEEDS_TIMEOUT_MS`, `WEEDS_QUEUE_MAX`).
- `gpu`: the very first photo on a machine takes about 2 minutes while CUDA compiles its kernels for the
  card. They are kept in the `cuda-cache` Docker volume, so later starts are fast. Send one photo after
  the first start to get it out of the way:
  `curl -s -o /dev/null -F image=@../cropsage/assets/images/sample-field.jpg http://localhost:8000/analyze?return_mask=none`
- `gpu` settings live in `deploy/weed-service.compose.override.yaml` (`WEED_GPU_LAYERS`, default 16 of 36
  layers on the GPU, which uses ~3.7 of the GTX 1650's 4 GB; `WEED_CTX`, default 2048).
- Without `WEEDS_URL`, or with `MOCK_WEEDS=1`, the design's three placeholder weeds are used instead.
- Stop it with `docker compose -f compose.yaml -f ../cropsage/deploy/weed-service.compose.override.yaml --profile gpu down`.
- Suggestions for the service are in `docs/weed-service-notes.md`.

## CropSager rover

The robot car (Yahboom ROSMASTER R2 with a Jetson and two ZED Mini cameras). Step 1 connects the two
cameras: the agent in `rover/` (see `rover/README.md`) sends photo pairs to the backend, which
analyses the weed photo like `/api/weeds` and the leaf photo like `/api/diagnose`. In the app, Home >
CropSager shows the rover's status, a Take photos button and the photos.

- Backend routes: `src/app/api/rover/` (logic in `src/server/rover.ts`). The rover authenticates with
  `ROVER_TOKEN` from `.env`; phones must be linked first with a one-time code from `python -m rover.pair`.
- With Supabase, run `supabase/migrations/0005_rover.sql` first. `MOCK_STORAGE=1` needs nothing.
- Tests: `npm test` (API tests start their own mock-mode server on port 8091; agent tests use the fake camera).

### Network (backend on this laptop)

The Jetson calls the Expo dev server over Wi-Fi, so both must be on the same network:

1. Find the laptop's address: `ipconfig` in PowerShell, "IPv4 Address" of the Wi-Fi adapter (on an
   iPhone hotspot it looks like `172.20.10.2`). Set `backend_url: http://<that address>:8081` in
   `rover/config.yaml` (8081 is `npx expo start`'s port). The address changes when you change networks.
2. From the Jetson, check: `curl -s -o /dev/null -w "%{http_code}\n" -X POST http://<address>:8081/api/rover/heartbeat`.
   `401` means it got through (the token is missing in that test). A timeout means it is blocked:
   - **Windows Firewall:** allow Node.js on the network type in use. Windows marks unknown Wi-Fi as
     *Public*: Settings > Network > Wi-Fi > your network > Private, or allow "Node.js JavaScript Runtime"
     for Public in Windows Defender Firewall > Allow an app.
   - **University Wi-Fi** often stops devices from reaching each other (client isolation). Use the
     laptop's mobile hotspot (Settings > Network > Mobile hotspot) or a phone hotspot, and join both the
     laptop and the Jetson to it.
3. The weed service stays bound to 127.0.0.1; only the backend calls it.

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
