# Handoff: moving CropSage to another laptop (2026-11-17)

Read this first in a new Claude session on the new laptop. It says where the work stands, how to set
the laptop up, and what is still open. No secrets are in this file.

## Where the work stands

Work branch: **`weed-service-v2`**. It has everything below and passes typecheck, lint, the API tests
(14) and the rover agent tests (17, also on Python 3.8).

| Branch | What |
| --- | --- |
| `weed-service-v2` | **Use this.** CropSager step 1 + weed service 2.x (one box per plant) + demo speed settings |
| `cropsager-step1` | CropSager step 1 only (weed service 1.x answer format) |
| `backup/cropsager-step1`, `backup/weed-service-v2` | Backups made before the rebase of 2026-11-17 |
| `main`, `weed-service`, `eas-hosting` | Older work |

The repo has **no GitHub remote**. It travels as `cropsage.bundle` (all branches and history).

### CropSager (robot car) step 1: done, not yet run on the car

- `rover/`: Python 3.8 agent for the Jetson (ZED cameras by serial, heartbeat, long poll, uploads with a
  local queue, fake camera). Config is a `cameras:` list; today only serial **10028057** = weed camera.
- Backend `src/app/api/rover/*` + `src/server/rover.ts`; app screens `src/app/rover/`.
- Tested end to end on the old laptop with the fake camera: request in the app, upload, weed result
  (3 plants + overlay), leaf "not connected".
- **Open: the network.** The backend runs on the laptop; the car must reach it on port 8081.
  - The car is on Wi-Fi **UAEU-MAB** (10.168.168.x). Ping to the internet works, but HTTPS downloads
    hang (curl of tailscale.com timed out with 0 bytes): probably a proxy or a login page.
  - SSH from a laptop on UAEU Wi-Fi (10.68.x) to the car timed out before (client isolation or
    different networks).
  - Options under consideration: laptop and car on the same Wi-Fi (check with
    `Test-NetConnection <car ip> -Port 22`), or Tailscale (needs the car's HTTPS to work).
  - `backend_url` in the car's `rover/config.yaml` must be `http://<this laptop's IP on the car's network>:8081`.

### Weed service 2.x: integrated

- Tahnoon's `weed-vlm-service` 2.0.1 (8B model, answer format 2). Parser in `src/server/weeds.ts`.
- On the old laptop's GTX 1650 (4 GB): ~24-28 s per photo, ~19-22 s in demo mode (below).
- Impact texts are all drafts (`needs_check`), so the app shows none until Tahnoon reviews them.
- Please have someone check the new Arabic line `aboutMisses` in `src/i18n/ar.ts`.

## Rules (from the user, always)

- Secrets only in the git-ignored `.env` and `rover/.env`: never in code, logs, chat or screenshots.
- Never modify Tahnoon's `weed-vlm-service` repo; suggestions go to `docs/weed-service-notes.md`.
- The weed service stays bound to 127.0.0.1 (our override does this); only the backend calls it.
- No `npm audit fix --force`. Follow `docs/ENGINEERING.md` / `AGENTS.md`.

## Set up the new laptop

Install: Git, Node.js 24 (the old laptop had 24.22), Python 3, Docker Desktop, the Claude app.
For the weed service on a GPU: an NVIDIA driver (Docker Desktop's WSL 2 backend uses it).

1. Code (replace `D:` with the USB stick's letter):
   ```
   git init C:\Users\<you>\cropsage
   cd C:\Users\<you>\cropsage
   git fetch D:\cropsage-move\cropsage.bundle "refs/heads/*:refs/heads/*"
   git checkout weed-service-v2
   npm install
   ```
   (This brings every branch as a local branch, with no link back to the stick.)
2. Secrets and local files from `cropsage-move\` (then delete them from the stick):
   - `env\.env` -> `cropsage\.env`
   - `env\rover.env` -> `cropsage\rover\.env`
   - `rover-config.laptop-fake.yaml` -> `cropsage\rover\config.yaml` (fake camera, for laptop tests;
     change `backend_url` to this laptop's IP)
   - `test-photos\` -> `cropsage\test-photos\`
3. Weed service, next to the repo (it is private: sign in to GitHub as a user Tahnoon invited):
   ```
   cd C:\Users\<you>
   git clone https://github.com/TahnoonAlmazrouei/weed-vlm-service.git
   ```
   Copy the 3 model files from the stick into `weed-vlm-service\models\`:
   `weed_vlm_v2-Q4_K_M.gguf`, `weed_vlm_v2-mmproj-F16.gguf`, `sam2.1_hiera_tiny.pt`.
   Then `docker login ghcr.io -u <github user>` (a classic token with only `read:packages`) and start it
   from `weed-vlm-service` (see the main README, "Weed service"):
   ```
   docker compose -f compose.yaml -f ../cropsage/deploy/weed-service.compose.override.yaml --profile gpu up -d
   ```
   Demo mode (faster on a 4 GB card; set in Git Bash):
   `WEED_IMAGE_TOKENS=300 WEED_GPU_LAYERS=19 WEED_KV=q8_0 WEED_FLASH=on docker compose ... up -d`.
   No NVIDIA GPU: use `--profile cpu` (much slower). Check: `curl -s http://localhost:8000/health`.
   On a card with 8 GB or more, try `WEED_GPU_LAYERS=36` (all layers): much faster.
4. Check: `npx tsc --noEmit`, `npx expo lint`, `npm test`.
5. Run: `npx expo start` (port 8081). Phone on the same Wi-Fi, scan the QR code.
6. Windows Firewall: allow "Node.js JavaScript Runtime" on the network type in use, so the phone and
   the car can reach port 8081.

## Car (Jetson) steps, once the network works

From the laptop: `scp -r rover jetson@<car ip>:~/cropsager/` (this copies `rover/.env` with the token).
On the car:
```
cd ~/cropsager
chmod 600 rover/.env
python3 -m pip install --user -r rover/requirements.txt
cp rover/config.example.yaml rover/config.yaml      # then set backend_url to this laptop's IP:8081
python3 -m rover.list_cameras                       # expect serial 10028057
curl -s -o /dev/null -w "%{http_code}\n" -X POST http://<laptop ip>:8081/api/rover/heartbeat   # 401 = reachable
python3 -m rover.pair                               # type the code in the app: CropSager > Link this phone
python3 -m rover.agent                              # then Take photos in the app
```
The Jetson facts (JetPack 5.1.1, Python 3.8, ZED SDK 4.2.5, CUDA 11.4) must not be changed.
