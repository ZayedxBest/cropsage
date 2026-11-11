"""The backend's /api/rover/* routes. Outgoing requests only (standard library, no extra packages)."""

from __future__ import annotations

import json
import secrets
import urllib.error
import urllib.request

from .config import Config

USER_AGENT = "cropsager-rover/1"


class UploadRejected(Exception):
    """The backend refused the upload itself (4xx): retrying the same files won't help."""


class BackendError(Exception):
    """Network trouble or a 5xx/429: worth trying again later."""


class Client:
    def __init__(self, cfg: Config):
        self.cfg = cfg

    def _request(self, method: str, path: str, body: bytes | None = None, content_type: str | None = None, timeout: float = 15):
        req = urllib.request.Request(f"{self.cfg.backend_url}{path}", data=body, method=method)
        req.add_header("Authorization", f"Bearer {self.cfg.token}")
        req.add_header("User-Agent", USER_AGENT)
        if content_type:
            req.add_header("Content-Type", content_type)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as res:
                raw = res.read()
                return res.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as e:
            detail = ""
            try:
                detail = json.loads(e.read() or b"{}").get("error", "")
            except (ValueError, AttributeError, OSError):
                pass
            finally:
                e.close()
            # Never include the token: only the status and the server's short message.
            msg = f"{method} {path} -> HTTP {e.code}{f': {detail}' if detail else ''}"
            if e.code == 429 or e.code >= 500:
                raise BackendError(msg) from None
            raise UploadRejected(msg) from None
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError) as e:
            raise BackendError(f"{method} {path}: {getattr(e, 'reason', e)}") from None

    def heartbeat(self, cameras: dict, queued: int, version: str) -> None:
        body = json.dumps({"roverId": self.cfg.rover_id, "cameras": cameras, "queued": queued, "version": version}).encode()
        self._request("POST", "/api/rover/heartbeat", body, "application/json")

    def poll(self) -> str | None:
        """Waits up to ~25 s on the server for a Take photos request; returns its id or None."""
        _, data = self._request("GET", f"/api/rover/poll?roverId={self.cfg.rover_id}", timeout=40)
        req = (data or {}).get("request")
        return req["id"] if req else None

    def pair(self) -> dict:
        _, data = self._request("POST", "/api/rover/pair", json.dumps({"roverId": self.cfg.rover_id}).encode(), "application/json")
        return data

    def upload(self, meta: dict, files: dict[str, bytes]) -> dict:
        """meta: captureId, ts, optional requestId/source/weedError/leafError. files: role -> JPEG bytes."""
        boundary = f"----cropsager{secrets.token_hex(12)}"
        parts: list[bytes] = []
        fields = {"roverId": self.cfg.rover_id, **{k: v for k, v in meta.items() if v is not None}}
        for name, value in fields.items():
            parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode())
        for role, jpeg in files.items():
            head = f'--{boundary}\r\nContent-Disposition: form-data; name="{role}"; filename="{role}.jpg"\r\nContent-Type: image/jpeg\r\n\r\n'
            parts.append(head.encode() + jpeg + b"\r\n")
        parts.append(f"--{boundary}--\r\n".encode())
        _, data = self._request("POST", "/api/rover/upload", b"".join(parts), f"multipart/form-data; boundary={boundary}", timeout=60)
        return data or {}
