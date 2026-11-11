"""Photo pairs that could not be uploaded yet, kept on disk and retried with backoff."""

from __future__ import annotations

import json
import logging
import os
import shutil
import time
from pathlib import Path

from .client import BackendError, Client, UploadRejected

log = logging.getLogger("rover.outbox")

ROLES = ("weed", "leaf")


class Outbox:
    """queue/<capture id>/{meta.json, weed.jpg, leaf.jpg}. Written to a temp folder, then renamed, so a
    power cut never leaves a half-written capture in the queue."""

    MIN_DELAY = 5.0
    MAX_DELAY = 300.0

    def __init__(self, folder: Path):
        self.folder = Path(folder)
        self.folder.mkdir(parents=True, exist_ok=True)
        self.rejected = self.folder / "_rejected"
        self.delay = self.MIN_DELAY
        self.next_try = 0.0

    def __len__(self) -> int:
        return len(self.pending())

    def pending(self) -> list[Path]:
        return sorted((p for p in self.folder.iterdir() if p.is_dir() and not p.name.startswith((".", "_"))), key=lambda p: p.name)

    def save(self, meta: dict, files: dict[str, bytes]) -> Path:
        # Names sort by time, so the oldest is retried first.
        name = f"{int(meta['ts']):013d}-{meta['captureId']}"
        tmp = self.folder / f".tmp-{name}"
        tmp.mkdir(parents=True, exist_ok=True)
        for role, jpeg in files.items():
            (tmp / f"{role}.jpg").write_bytes(jpeg)
        (tmp / "meta.json").write_text(json.dumps(meta), encoding="utf-8")
        final = self.folder / name
        os.replace(tmp, final)
        log.warning("saved capture %s to the local queue (%d waiting)", meta["captureId"], len(self))
        return final

    @staticmethod
    def load(path: Path) -> tuple[dict, dict[str, bytes]]:
        meta = json.loads((path / "meta.json").read_text(encoding="utf-8"))
        files = {r: (path / f"{r}.jpg").read_bytes() for r in ROLES if (path / f"{r}.jpg").exists()}
        return meta, files

    def due(self) -> bool:
        return time.monotonic() >= self.next_try

    def flush(self, client: Client) -> int:
        """Try to send everything queued, oldest first. Stops at the first network failure and waits
        longer before the next try (5 s, doubling up to 5 minutes). Returns how many were sent."""
        if not self.due():
            return 0
        sent = 0
        for path in self.pending():
            try:
                meta, files = self.load(path)
                client.upload(meta, files)
            except BackendError as e:
                self.next_try = time.monotonic() + self.delay
                log.warning("queue upload failed (%s); next try in %.0f s", e, self.delay)
                self.delay = min(self.delay * 2, self.MAX_DELAY)
                return sent
            except (UploadRejected, ValueError, OSError) as e:
                # The server will never take these files (or they are unreadable): keep them aside, don't loop.
                self.rejected.mkdir(exist_ok=True)
                shutil.move(str(path), str(self.rejected / path.name))
                log.error("capture %s rejected, moved to %s: %s", path.name, self.rejected, e)
                continue
            shutil.rmtree(path, ignore_errors=True)
            sent += 1
            log.info("uploaded queued capture %s", path.name)
        self.delay = self.MIN_DELAY
        return sent
