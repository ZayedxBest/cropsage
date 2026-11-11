"""Settings from rover/config.yaml, and the token from the environment or rover/.env (never the config file)."""

from __future__ import annotations

import os
import re
from dataclasses import dataclass
from pathlib import Path

ROVER_DIR = Path(__file__).resolve().parent
RESOLUTIONS = ("HD2K", "HD1080", "HD720", "VGA")
ROVER_ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,39}$")


class ConfigError(Exception):
    pass


@dataclass
class Config:
    backend_url: str
    rover_id: str
    weed_camera_serial: int | None
    leaf_camera_serial: int | None
    resolution: str = "HD1080"
    jpeg_quality: int = 90
    # "zed" on the Jetson, "fake" to test anywhere with the photos in fake_images/.
    camera: str = "zed"
    queue_dir: Path = ROVER_DIR / "queue"
    token: str = ""


def load_dotenv(path: Path) -> None:
    """KEY=value lines into os.environ, without overriding what is already set (systemd, the shell)."""
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def _serial(raw: object, name: str) -> int | None:
    if raw in (None, "", 0):
        return None
    try:
        return int(raw)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        raise ConfigError(f"{name} must be a number (see python -m rover.list_cameras)") from None


def load(path: str | Path | None = None, need_token: bool = True) -> Config:
    import yaml  # PyYAML; imported here so list_cameras works without it

    path = Path(path or os.environ.get("ROVER_CONFIG") or ROVER_DIR / "config.yaml")
    if not path.exists():
        raise ConfigError(f"{path} not found. Copy config.example.yaml to config.yaml and fill it in.")
    data = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    if "token" in data or "rover_token" in data:
        raise ConfigError("Don't put the token in config.yaml. Put ROVER_TOKEN in rover/.env instead.")

    url = str(data.get("backend_url") or "").rstrip("/")
    if not re.match(r"^https?://", url):
        raise ConfigError("backend_url must start with http:// or https://")
    rover_id = str(data.get("rover_id") or "")
    if not ROVER_ID.match(rover_id):
        raise ConfigError("rover_id: lowercase letters, digits and dashes, up to 40 characters")
    resolution = str(data.get("resolution") or "HD1080").upper()
    if resolution not in RESOLUTIONS:
        raise ConfigError(f"resolution must be one of {', '.join(RESOLUTIONS)}")
    quality = int(data.get("jpeg_quality") or 90)
    if not 50 <= quality <= 100:
        raise ConfigError("jpeg_quality must be between 50 and 100")
    camera = str(data.get("camera") or "zed")
    if camera not in ("zed", "fake"):
        raise ConfigError('camera must be "zed" or "fake"')

    cfg = Config(
        backend_url=url,
        rover_id=rover_id,
        weed_camera_serial=_serial(data.get("weed_camera_serial"), "weed_camera_serial"),
        leaf_camera_serial=_serial(data.get("leaf_camera_serial"), "leaf_camera_serial"),
        resolution=resolution,
        jpeg_quality=quality,
        camera=camera,
        queue_dir=Path(data.get("queue_dir") or ROVER_DIR / "queue"),
    )
    if camera == "zed" and (cfg.weed_camera_serial is None or cfg.leaf_camera_serial is None):
        raise ConfigError("Set weed_camera_serial and leaf_camera_serial (run python -m rover.list_cameras)")
    if camera == "zed" and cfg.weed_camera_serial == cfg.leaf_camera_serial:
        raise ConfigError("weed_camera_serial and leaf_camera_serial must be different cameras")

    load_dotenv(ROVER_DIR / ".env")
    cfg.token = os.environ.get("ROVER_TOKEN", "")
    if need_token and len(cfg.token) < 32:
        raise ConfigError("ROVER_TOKEN is missing or too short. Put it in rover/.env (see README).")
    return cfg
