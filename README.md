# CropSage

CropSage is a mobile app that tells greenhouse farmers what is wrong with their plants. Point the phone at a
leaf and it names the disease. Point it at the soil and it finds each weed, names the species and growth
stage, and outlines it on the photo. CropSager, a small autonomous rover, does the same thing row by row
so nobody has to walk the greenhouse.

It is our senior graduation project at UAE University (College of Computing and Artificial Intelligence,
Fall 2026), and it has moved past the classroom: Al Ain Aquaponics Farms agreed to host pilots, the project
received AED 100,000 from UAEU's Research to Commercialization program, and a patent disclosure has been
filed.

![CropSage poster](docs/cropsage-poster.png)

## Why

Most greenhouses in the UAE are still scouted by hand. An agronomist checks plants row by row, a large
complex takes days, and most farms spray on a schedule whether there is a pest or not. General-purpose
vision models aren't reliable enough to replace that person. We wanted something a farmer could trust,
that runs on hardware a farm can actually afford, and that speaks Arabic.

## How it works

A photo comes in from the phone or the rover, goes through the backend (image cleanup, answer checks,
identity and rate limits, a job queue), and lands in one of two engines.

**Disease engine.** A fast classifier gives the first answer in a couple of seconds. It is our own model:
DINOv2, DINOv3 and CLIP features fused, with a prototype head over the disease catalog. If the farmer
wants a second opinion, three open-source vision-language models ("Sprout", "Straw Hat" and "Leafy") look
at the same leaf, argue it out over rounds, and a judge model writes the final answer in plain language.
The debate design comes from our VIDA+PANDA paper (see below).

**Weed engine.** A Qwen3-VL 8B model fine-tuned on our own dataset (14,522 photos, 33 species, 3 growth
stages) finds each plant and names its species and stage, and SAM 2 draws the outline. It runs fully
offline on one GPU. This service was built by Tahnoon Almazrouei and lives in its own repo
(`weed-vlm-service`); this app calls it.

**CropSager.** A Yahboom ROSMASTER R2 with a Jetson and ZED Mini cameras: one looking straight down for
weeds, one angled at the leaves. The agent in `rover/` sends a heartbeat, waits for a "Take photos"
request from the app and uploads the pair. The car only makes outgoing requests, so nothing listens on it.

Answers come back in English or Arabic.

## Results

| | Before | After |
| --- | --- | --- |
| Weed species F1 (fine-tuning on our dataset) | 25% | 83% |
| Weed growth stage accuracy | 51% | 85% |
| Free open-source model on disease diagnosis (debate) | 18% alone | 30% after debate, same as a paid model alone |

The weed engine scores 0.80 species F1 on 1,159 photos it never saw during training, at about 1.9 s per
photo on an 8 GB GPU. The debate numbers come from 1,219 leaf photos. One thing we didn't expect: the paid
models rarely change their minds in a debate, while the weaker open-source ones learn the most from it.

## Stack

- **App:** Expo / React Native, TypeScript, Expo Router, Zustand, i18next (English and Arabic)
- **Backend:** Expo server API routes (`src/app/api`), logic in `src/server`, Zod for every model answer
- **Storage:** Supabase (Postgres + storage), migrations in `supabase/migrations`
- **Models:** our classifier service, three open-source VLM experts plus a judge over OpenAI-compatible
  APIs, the weed service (Qwen3-VL 8B + SAM 2) in Docker
- **Rover:** Python 3.8 on a Jetson (JetPack 5.1.1), ZED SDK

## Project status

- The disease and weed flows work end to end in the app.
- CropSager step 1 (cameras, pairing, uploads, results in the app) is built and tested end to end with a
  fake camera. It hasn't run on the car yet; the open problem is networking on the university Wi-Fi.
- Next: the second (leaf) camera, field runs at Al Ain Aquaponics Farms, and the GITEX demo.

## Research behind it

- M. Al Juboori, Z. Abbas, Z. Al Aghbari, F. Ullah, M. Ur Rehman. *A Multi-Agent Vision-Language Debate
  Framework for Zero-Shot Crop Disease Diagnosis.* Frontiers in Plant Science, vol. 17, 2026.
  [doi:10.3389/fpls.2026.1890016](https://doi.org/10.3389/fpls.2026.1890016)
- *From Pixels to Diagnosis: A Survey of Vision-Language Models for Plant Disease Detection.* Under review,
  Smart Agricultural Technology.
- *Every plant, every stage: fine-tuning a compact vision-language model for weed species and
  growth-stage recognition.* In preparation (the weed engine).

## Team

Abdulaziz Almarzooqi, Tahnoon Almazrouei, Mustafa Al Juboori, Zayed Al Aghbari and Abdullah Al Adawi.
Advisor: Dr. Mobeen Ur Rehman.

## Running it locally

```bash
npm install
cp .env.example .env      # fill in the model endpoints, or set MOCK_AI=1 and MOCK_STORAGE=1
npx expo start
```

With `MOCK_AI=1` and `MOCK_STORAGE=1` the app runs without any model servers or Supabase, which is the
quickest way to click through it. Tests: `npm test` (API tests plus the rover agent tests).

### Weed service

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

### CropSager rover

The robot car (Yahboom ROSMASTER R2 with a Jetson and two ZED Mini cameras). Step 1 connects the two
cameras: the agent in `rover/` (see `rover/README.md`) sends photo pairs to the backend, which
analyses the weed photo like `/api/weeds` and the leaf photo like `/api/diagnose`. In the app, Home >
CropSager shows the rover's status, a Take photos button and the photos.

- Backend routes: `src/app/api/rover/` (logic in `src/server/rover.ts`). The rover authenticates with
  `ROVER_TOKEN` from `.env`; phones must be linked first with a one-time code from `python -m rover.pair`.
- With Supabase, run `supabase/migrations/0005_rover.sql` first. `MOCK_STORAGE=1` needs nothing.
- Tests: `npm test` (API tests start their own mock-mode server on port 8091; agent tests use the fake camera).

#### Network (backend on this laptop)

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
