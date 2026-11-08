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

Weed checks use our teammate's weed service (`weed-vlm-service`, contract v1), checked out next to
this repo as `../weed-vlm-service`. Only our backend calls it: it has no authentication, rate limit or
TLS, so the phone never talks to it and it must only listen on this machine.

First time only (ask the service owner for access to the private model repo and image):

```bash
cd ../weed-vlm-service
docker login ghcr.io -u YOUR_GITHUB_USER   # password: a classic GitHub token with only read:packages
hf auth login                              # a Hugging Face read token
bash scripts/download_models.sh            # ~3.5 GB of model files into ./models
```

Start it, bound to 127.0.0.1 with our override (`gpu` instead of `cpu` if you have an NVIDIA GPU):

```bash
cd ../weed-vlm-service
docker compose -f compose.yaml -f ../cropsage/deploy/weed-service.compose.override.yaml --profile cpu up -d
docker compose -f compose.yaml -f ../cropsage/deploy/weed-service.compose.override.yaml --profile cpu ps
curl -s http://localhost:8000/health      # wait for {"status":"ok","llm":true,"sam":true,...}
```

`ps` should show the app on `127.0.0.1:8000->8000/tcp`, not `0.0.0.0:8000`. If it was already
running without the override, run the same `up -d` command again to recreate it.

Then put `WEEDS_URL=http://localhost:8000` in `.env` and (re)start `npx expo start`. Each weed check
logs a line such as `[api] POST /api/weeds 200 9.6s  weeds=weed_vlm_v1-Q4_K_M  [weeds 1 shown of 1]`.

- CPU takes about 6-60 s per photo; photos are sent one at a time and wait in our queue
  (`WEEDS_TIMEOUT_MS`, `WEEDS_QUEUE_MAX`).
- Without `WEEDS_URL`, or with `MOCK_WEEDS=1`, the design's three placeholder weeds are used instead.
- Stop it with `docker compose -f compose.yaml -f ../cropsage/deploy/weed-service.compose.override.yaml --profile cpu down`.
- Suggestions for the service are in `docs/weed-service-notes.md`.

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
