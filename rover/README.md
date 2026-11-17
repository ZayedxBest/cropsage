# CropSager rover agent (step 1: the cameras)

Runs on the rover's Jetson (Yahboom ROSMASTER R2; JetPack 5.1.1, Ubuntu 20.04, **Python 3.8**, ZED SDK
4.2.5). It opens the ZED Mini cameras listed in `config.yaml`, sends the CropSage backend a heartbeat
every 10 s (with which cameras are connected), waits for "Take photos" requests from the app, and
uploads the photos. The Jetson only makes outgoing requests; nothing listens on the car.

| Role | Where |
| --- | --- |
| `weed` | End of the boom, 40 cm up, looking straight down at the soil |
| `leaf` | On the mast, tilted 20 degrees, looking sideways at the leaves |

The cameras are told apart by **serial number**, never by USB port order. Plug them straight into
the Jetson's USB 3 ports, never the car's hub. **One camera is enough:** today only serial 10028057
(the weed camera) is set up; the app shows "Leaf camera not connected". When the second camera
arrives, add one line to `config.yaml` and restart the agent; no code changes.

Each capture grabs a few frames from each camera (so the exposure settles) and sends the rectified
**left** image as JPEG. If a configured camera fails, the other photo is still sent, and the app shows
which camera failed. If the upload
fails (no Wi-Fi, backend down), the pair is saved in `rover/queue/` and retried with backoff
(5 s, doubling up to 5 minutes). Uploads carry a capture id, so a retry never makes a duplicate.

Not in step 1: driving, AprilTags, stop-and-shoot and reports. They will start from `Rover.take()`
in `agent.py` (see the TODO in `main`).

## Files

| File | What it does |
| --- | --- |
| `list_cameras.py` | `python -m rover.list_cameras`: serial and model of each connected ZED camera |
| `agent.py` | `python -m rover.agent`: heartbeat, long poll, uploads (what systemd runs) |
| `capture.py` | `python -m rover.capture`: one pair now; `--enter`: a pair per Enter key |
| `pair.py` | `python -m rover.pair`: a one-time code to link a phone to this rover |
| `cameras.py` | ZED cameras by serial, kept open between captures; the fake camera |
| `client.py`, `outbox.py` | Backend calls (standard library only), and the local retry queue |
| `config.example.yaml` | Copy to `config.yaml` (git-ignored) |
| `cropsager-rover.service` | systemd unit to start the agent at boot |
| `fake_images/` | Photos the fake camera returns (`camera: fake`) |
| `tests/` | `python -m unittest discover -s rover/tests -t .` (from the repo root) |

## Settings

`rover/config.yaml` (copy from `config.example.yaml`):

- `backend_url`: the CropSage backend. For now, the Expo dev server on the laptop on the iPhone
  hotspot: `http://172.20.10.2:8081` (see "Network" in the main README).
- `rover_id`: lowercase letters, digits and dashes, for example `cropsager-1`.
- `cameras`: a list of `{role: weed|leaf, serial: ...}`, serials from `python3 -m rover.list_cameras`.
  One entry is valid. Today:
  ```yaml
  cameras:
    - {role: weed, serial: 10028057}
  ```
- `resolution`: `HD720` (default), `HD1080`, `HD2K` or `VGA`.
- `jpeg_quality`: 90 by default.
- `camera`: `zed`, or `fake` to test without cameras.

The token is **not** in `config.yaml`. Put it in `rover/.env` (git-ignored, `chmod 600`):

```
ROVER_TOKEN=<the same value as ROVER_TOKEN in the backend's .env>
```

An environment variable `ROVER_TOKEN` (for example from systemd) also works and takes priority.

## Install on the Jetson

1. The ZED SDK (4.2.5) and `pyzed` are already installed on our Jetson; don't upgrade or reinstall
   them. On a new Jetson: the ZED SDK for its JetPack, then `python3 /usr/local/zed/get_python_api.py`.
2. Copy the `rover/` folder into `~/cropsager/` (so it is `~/cropsager/rover/`).
3. `cd ~/cropsager && python3 -m pip install --user -r rover/requirements.txt` (PyYAML, Pillow; pip
   picks versions that support Python 3.8).
4. `python3 -m rover.list_cameras`, then fill in `rover/config.yaml` and `rover/.env`. A camera with
   serial 0 is on USB 2 speed: use a USB 3 cable and port.
5. Test: `python3 -m rover.capture`. The photo shows up in the app under CropSager.
6. Link your phone: `python3 -m rover.pair`, then type the code in the app (CropSager > Link this phone).

## Start at boot (systemd)

```bash
sudo cp ~/cropsager/rover/cropsager-rover.service /etc/systemd/system/
# Edit User= and the paths in the file if your user is not "jetson".
sudo systemctl daemon-reload
sudo systemctl enable --now cropsager-rover
journalctl -u cropsager-rover -f          # live log
```

`python -m rover.capture` needs the cameras to itself: stop the service first
(`sudo systemctl stop cropsager-rover`), then start it again afterwards.

## Test on a laptop (no ZED cameras)

Set `camera: fake` in `config.yaml`, then `python -m rover.agent`. It sends `fake_images/weed.jpg`
and `fake_images/leaf.jpg`. Tests: `python -m unittest discover -s rover/tests -t .` from the repo root. They also run on Python 3.8, the Jetson's:
`python -m uv run --no-project --python 3.8 --with-requirements rover/requirements.txt -- python -m unittest discover -s rover/tests -t .`
