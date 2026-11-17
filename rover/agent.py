"""The rover agent: heartbeat every 10 s, long poll for Take photos requests, upload each photo pair.

    python -m rover.agent              # what systemd runs
    python -m rover.agent --config path/to/config.yaml

The Jetson only makes outgoing requests; nothing listens on the car.

Not in step 1: driving, AprilTags, stop-and-shoot and reports. A drive loop would call
`Rover.take(source="drive")` at each plant stop; see the TODO in `main`.
"""

from __future__ import annotations

import argparse
import logging
import threading
import time
import uuid

from . import __version__
from .cameras import CameraSet
from .client import BackendError, Client, UploadRejected
from .config import Config, ConfigError, load
from .outbox import Outbox

log = logging.getLogger("rover.agent")

HEARTBEAT_SECONDS = 10


class Rover:
    def __init__(self, cfg: Config, cameras: "CameraSet | None" = None, client: "Client | None" = None, outbox: "Outbox | None" = None):
        self.cfg = cfg
        self.cameras = cameras or CameraSet.from_config(cfg)
        self.client = client or Client(cfg)
        self.outbox = outbox or Outbox(cfg.queue_dir)
        self.stop = threading.Event()
        # One capture at a time: the poll and the Enter key could otherwise grab together.
        self.capture_lock = threading.Lock()

    def take(self, request_id: str | None = None, source: str = "rover") -> dict:
        """Take one photo from each configured camera and upload them. If the upload fails, the pair waits in
        the local queue. Returns what was sent (for logs and tests)."""
        with self.capture_lock:
            shots = self.cameras.capture()
        meta = {
            "captureId": str(uuid.uuid4()),
            "ts": int(time.time() * 1000),
            "requestId": request_id,
            "source": "app" if request_id else source,
            # Only for a configured camera that failed. A role that is not set up sends neither a photo
            # nor an error, and the app says calmly that this camera is not connected.
            "weedError": shots["weed"].error if "weed" in shots else None,
            "leafError": shots["leaf"].error if "leaf" in shots else None,
        }
        files = {role: s.jpeg for role, s in shots.items() if s.jpeg}
        for role, s in shots.items():
            if s.error:
                log.error("no %s photo: %s", role, s.error)
        try:
            self.client.upload(meta, files)
            log.info("uploaded capture %s (%s)", meta["captureId"], ", ".join(files) or "no photos")
            meta["uploaded"] = True
        except BackendError as e:
            log.warning("upload failed (%s); keeping it in the local queue", e)
            self.outbox.save(meta, files)
            meta["uploaded"] = False
        except UploadRejected as e:
            log.error("the backend refused capture %s: %s", meta["captureId"], e)
            meta["uploaded"] = False
        return meta

    def heartbeat_once(self) -> None:
        try:
            self.client.heartbeat(self.cameras.status(), len(self.outbox), __version__)
        except (BackendError, UploadRejected) as e:
            log.warning("heartbeat failed: %s", e)
            return
        # The backend answered, so it is a good moment to send what is waiting.
        if len(self.outbox):
            self.outbox.flush(self.client)

    def heartbeat_loop(self) -> None:
        while not self.stop.is_set():
            self.heartbeat_once()
            self.stop.wait(HEARTBEAT_SECONDS)

    def poll_loop(self) -> None:
        backoff = 2.0
        while not self.stop.is_set():
            try:
                request_id = self.client.poll()
                backoff = 2.0
            except (BackendError, UploadRejected) as e:
                log.warning("poll failed: %s; retrying in %.0f s", e, backoff)
                self.stop.wait(backoff)
                backoff = min(backoff * 2, 60)
                continue
            if request_id:
                log.info("capture requested from the app")
                self.take(request_id=request_id)

    def start(self) -> list[threading.Thread]:
        self.cameras.open()
        threads = [
            threading.Thread(target=self.heartbeat_loop, name="heartbeat", daemon=True),
            threading.Thread(target=self.poll_loop, name="poll", daemon=True),
        ]
        for t in threads:
            t.start()
        return threads

    def shutdown(self) -> None:
        self.stop.set()
        self.cameras.close()


def setup_logging() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="CropSager rover agent")
    ap.add_argument("--config", help="path to config.yaml (default rover/config.yaml)")
    args = ap.parse_args(argv)
    setup_logging()
    try:
        cfg = load(args.config)
    except ConfigError as e:
        log.error("%s", e)
        return 2
    rover = Rover(cfg)
    log.info("rover %s -> %s (%s cameras: %s)", cfg.rover_id, cfg.backend_url, cfg.camera, ", ".join(f"{c.role} {c.serial}" for c in cfg.cameras))
    rover.start()
    # TODO(step 2+): driving along the rows, AprilTags, stop-and-shoot and reports start here.
    try:
        while True:
            time.sleep(3600)
    except KeyboardInterrupt:
        pass
    finally:
        rover.shutdown()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
