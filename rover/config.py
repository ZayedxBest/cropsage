"""Settings from rover/config.yaml, and the token from the environment or rover/.env (never the config file).

Runs on the Jetson's Python 3.8: no `X | Y` types outside annotations, no match statements.
"""

from __future__ import annotations

import os
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import List, Optional

ROVER_DIR = Path(__file__).resolve().parent
RESOLUTIONS = ("HD2K", "HD1080", "HD720", "VGA")
# weed: end of the boom, 40 cm up, looking straight down. leaf: on the mast, tilted 20 degrees.
ROLES = ("weed", "leaf")
ROVER_ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,39}$")


class ConfigError(Exception):
    pass


@dataclass
class CameraConfig:
    role: str  # "weed" or "leaf"
    serial: int  # from `python3 -m rover.list_cameras`; 0 only for the fake camera


@dataclass
class Config:
    backend_url: str
    rover_id: str
    # Only the cameras that are set up; one is enough. The second is added here when it arrives.
    cameras: List[CameraConfig] = field(default_factory=list)
    resolution: str = "HD720"
    jpeg_quality: int = 90
    # "zed" on the Jetson, "fake" to test anywhere with the photos in fake_images/.
    camera: str = "zed"
    queue_dir: Path = ROVER_DIR / "queue"
    token: str = ""

    def camera_for(self, role: str) -> Optional[CameraConfig]:
        return next((c for c in self.cameras if c.role == role), None)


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


def parse_cameras(raw: object, fake: bool) -> List[CameraConfig]:
    """The `cameras:` list, e.g. [{role: weed, serial: 10028057}]. One entry is valid."""
    if raw in (None, []) and fake:
        return [CameraConfig(r, 0) for r in ROLES]  # fake camera with no list: both roles
    if not isinstance(raw, list) or not raw:
        raise ConfigError("cameras: list at least one camera, e.g.  - {role: weed, serial: 10028057}")
    out: List[CameraConfig] = []
    for i, item in enumerate(raw, 1):
        if not isinstance(item, dict):
            raise ConfigError(f"cameras entry {i}: write it as  - {{role: weed, serial: 10028057}}")
        role = str(item.get("role") or "").strip().lower()
        if role not in ROLES:
            raise ConfigError(f'cameras entry {i}: role must be "weed" or "leaf"')
        try:
            serial = int(item.get("serial") or 0)
        except (TypeError, ValueError):
            raise ConfigError(f"cameras entry {i} ({role}): serial must be a number (see python3 -m rover.list_cameras)") from None
        if serial <= 0 and not fake:
            raise ConfigError(f"cameras entry {i} ({role}): set its serial (see python3 -m rover.list_cameras)")
        if any(c.role == role for c in out):
            raise ConfigError(f"cameras: the {role} camera is listed twice")
        if serial > 0 and any(c.serial == serial for c in out):
            raise ConfigError(f"cameras: serial {serial} is listed twice (one camera can't have two roles)")
        out.append(CameraConfig(role, serial))
    return out


def load(path: "str | Path | None" = None, need_token: bool = True) -> Config:
    import yaml  # PyYAML; imported here so list_cameras works without it

    path = Path(path or os.environ.get("ROVER_CONFIG") or ROVER_DIR / "config.yaml")
    if not path.exists():
        raise ConfigError(f"{path} not found. Copy config.example.yaml to config.yaml and fill it in.")
    data = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    if "token" in data or "rover_token" in data:
        raise ConfigError("Don't put the token in config.yaml. Put ROVER_TOKEN in rover/.env instead.")
    for old in ("weed_camera_serial", "leaf_camera_serial"):
        if old in data:
            raise ConfigError(f"{old} is replaced by the cameras: list (see config.example.yaml)")

    url = str(data.get("backend_url") or "").rstrip("/")
    if not re.match(r"^https?://", url):
        raise ConfigError("backend_url must start with http:// or https://")
    rover_id = str(data.get("rover_id") or "")
    if not ROVER_ID.match(rover_id):
        raise ConfigError("rover_id: lowercase letters, digits and dashes, up to 40 characters")
    resolution = str(data.get("resolution") or "HD720").upper()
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
        cameras=parse_cameras(data.get("cameras"), camera == "fake"),
        resolution=resolution,
        jpeg_quality=quality,
        camera=camera,
        queue_dir=Path(data.get("queue_dir") or ROVER_DIR / "queue"),
    )

    load_dotenv(ROVER_DIR / ".env")
    cfg.token = os.environ.get("ROVER_TOKEN", "")
    if need_token and len(cfg.token) < 32:
        raise ConfigError("ROVER_TOKEN is missing or too short. Put it in rover/.env (see README).")
    return cfg
