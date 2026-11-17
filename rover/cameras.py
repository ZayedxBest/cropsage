"""The ZED Mini cameras listed in config.yaml, told apart by serial number (never by USB port order),
and a fake camera for tests. Works with one camera (weed) now; the leaf camera is added in config.yaml."""

from __future__ import annotations

import io
import logging
import threading
from dataclasses import dataclass
from pathlib import Path

from .config import ROVER_DIR, Config

log = logging.getLogger("rover.cameras")

ROLES = ("weed", "leaf")
FAKE_DIR = ROVER_DIR / "fake_images"


class CameraError(Exception):
    pass


@dataclass
class Shot:
    """One camera's result: a JPEG, or the reason there is none."""

    jpeg: bytes | None
    error: str | None = None


def encode_jpeg(bgra, quality: int) -> bytes:
    """ZED images are BGRA. OpenCV if present (ships with JetPack), else Pillow."""
    try:
        import cv2

        ok, buf = cv2.imencode(".jpg", bgra[:, :, :3], [int(cv2.IMWRITE_JPEG_QUALITY), quality])
        if not ok:
            raise CameraError("JPEG encoding failed")
        return buf.tobytes()
    except ImportError:
        from PIL import Image

        rgb = bgra[:, :, 2::-1]
        out = io.BytesIO()
        Image.fromarray(rgb).save(out, format="JPEG", quality=quality)
        return out.getvalue()


class ZedCamera:
    """One ZED Mini, opened by serial and kept open (opening takes a few seconds)."""

    # Frames grabbed after opening so exposure settles, and before each photo so it is fresh.
    WARMUP_FRAMES = 15
    FRESH_FRAMES = 3

    def __init__(self, role: str, serial: int, resolution: str, quality: int):
        self.role, self.serial, self.resolution, self.quality = role, serial, resolution, quality
        self.cam = None
        self.model = None
        self.lock = threading.Lock()

    def open(self) -> None:
        import pyzed.sl as sl

        init = sl.InitParameters()
        init.set_from_serial_number(self.serial)
        init.camera_resolution = getattr(sl.RESOLUTION, self.resolution)
        init.camera_fps = 15
        init.depth_mode = sl.DEPTH_MODE.NONE  # step 1 only needs the image
        init.sdk_verbose = 0
        cam = sl.Camera()
        err = cam.open(init)
        if err != sl.ERROR_CODE.SUCCESS:
            raise CameraError(f"{self.role} camera (serial {self.serial}) did not open: {err}")
        self.cam = cam
        self.model = str(cam.get_camera_information().camera_model)
        runtime = sl.RuntimeParameters()
        for _ in range(self.WARMUP_FRAMES):
            cam.grab(runtime)
        log.info("%s camera open: serial %s, %s", self.role, self.serial, self.model)

    def close(self) -> None:
        if self.cam is not None:
            self.cam.close()
            self.cam = None

    def capture(self) -> bytes:
        """The rectified LEFT image as JPEG. Reopens once if the camera was unplugged or failed."""
        import pyzed.sl as sl

        with self.lock:
            for attempt in (1, 2):
                try:
                    if self.cam is None:
                        self.open()
                    runtime = sl.RuntimeParameters()
                    err = None
                    for _ in range(self.FRESH_FRAMES):
                        err = self.cam.grab(runtime)
                    if err != sl.ERROR_CODE.SUCCESS:
                        raise CameraError(f"{self.role} camera (serial {self.serial}) grab failed: {err}")
                    mat = sl.Mat()
                    self.cam.retrieve_image(mat, sl.VIEW.LEFT)  # LEFT is rectified
                    return encode_jpeg(mat.get_data(), self.quality)
                except CameraError:
                    self.close()
                    if attempt == 2:
                        raise
            raise CameraError("unreachable")

    def status(self) -> dict:
        return {"ok": self.cam is not None, "serial": self.serial, "model": self.model, "error": None}


class FakeCamera:
    """Returns rover/fake_images/<role>.jpg. Set `fail` to a message to simulate a broken camera."""

    def __init__(self, role: str, folder: Path = FAKE_DIR):
        self.role = role
        self.path = folder / f"{role}.jpg"
        self.fail: str | None = None

    def open(self) -> None:
        if not self.path.exists():
            raise CameraError(f"fake {self.role} camera: {self.path} not found")

    def close(self) -> None:
        pass

    def capture(self) -> bytes:
        if self.fail:
            raise CameraError(self.fail)
        if not self.path.exists():
            raise CameraError(f"fake {self.role} camera: {self.path.name} not found")
        return self.path.read_bytes()

    def status(self) -> dict:
        ok = self.fail is None and self.path.exists()
        return {"ok": ok, "serial": None, "model": "fake", "error": None if ok else (self.fail or "image missing")}


class CameraSet:
    """The cameras listed in config.yaml (one or both roles). A failure in one never stops the other.
    A role that is not listed is "not set up": no photo and no error."""

    def __init__(self, cameras: dict):
        self.cameras = cameras  # role -> camera, only the configured roles
        self.errors: dict[str, str | None] = {r: None for r in cameras}

    @classmethod
    def from_config(cls, cfg: Config) -> "CameraSet":
        if cfg.camera == "fake":
            return cls({c.role: FakeCamera(c.role) for c in cfg.cameras})
        return cls({c.role: ZedCamera(c.role, c.serial, cfg.resolution, cfg.jpeg_quality) for c in cfg.cameras})

    def open(self) -> None:
        for role, cam in self.cameras.items():
            try:
                cam.open()
                self.errors[role] = None
            except Exception as e:  # noqa: BLE001 - any failure is reported per camera
                self.errors[role] = str(e)
                log.error("%s", e)

    def close(self) -> None:
        for cam in self.cameras.values():
            cam.close()

    def capture(self) -> dict[str, Shot]:
        shots: dict[str, Shot] = {}
        for role, cam in self.cameras.items():
            try:
                shots[role] = Shot(cam.capture())
                self.errors[role] = None
            except Exception as e:  # noqa: BLE001
                msg = str(e) or e.__class__.__name__
                if not msg.startswith(f"{role} camera") and not msg.startswith(f"fake {role} camera"):
                    msg = f"{role} camera: {msg}"
                self.errors[role] = msg
                shots[role] = Shot(None, msg[:200])
                log.error("%s", msg)
        return shots

    def status(self) -> dict:
        """For the heartbeat: every role, configured or not."""
        out = {}
        for role in ROLES:
            cam = self.cameras.get(role)
            if cam is None:
                out[role] = {"configured": False, "ok": False, "serial": None, "model": None, "error": None}
                continue
            s = {**cam.status(), "configured": True}
            if self.errors[role]:
                s = {**s, "ok": False, "error": self.errors[role][:200]}
            out[role] = s
        return out


# The old name, kept so earlier imports still work.
CameraPair = CameraSet
