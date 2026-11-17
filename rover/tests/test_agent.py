"""Agent tests with the fake camera and a small stub backend (no ZED, no CropSage server needed).

    python -m unittest discover -s rover/tests -t .
"""

from __future__ import annotations

import json
import tempfile
import threading
import time
import unittest
from email.parser import BytesParser
from email.policy import default
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from rover.agent import Rover
from rover.cameras import CameraSet, FakeCamera
from rover.client import BackendError, Client
from rover.config import CameraConfig, Config, ConfigError, load
from rover.outbox import Outbox

TOKEN = "t" * 40


class Stub:
    """What the stub backend saw, and how it should answer."""

    def __init__(self):
        self.uploads: list[dict] = []
        self.heartbeats: list[dict] = []
        self.requests: list[str] = []
        self.fail_uploads = 0
        self.reject_uploads = False
        self.auth_failures = 0


def make_handler(stub: Stub):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def _send(self, status: int, body: dict | None = None):
            raw = json.dumps(body).encode() if body is not None else b""
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

        def _authed(self) -> bool:
            if self.headers.get("Authorization") != f"Bearer {TOKEN}":
                stub.auth_failures += 1
                self._send(401, {"error": "Wrong rover token"})
                return False
            return True

        def do_GET(self):
            if not self._authed():
                return
            if self.path.startswith("/api/rover/poll"):
                self._send(200, {"request": {"id": stub.requests.pop(0)} if stub.requests else None})
            else:
                self._send(404, {})

        def do_POST(self):
            if not self._authed():
                return
            body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
            if self.path == "/api/rover/heartbeat":
                stub.heartbeats.append(json.loads(body))
                self._send(204)
            elif self.path == "/api/rover/upload":
                if stub.fail_uploads:
                    stub.fail_uploads -= 1
                    self._send(503, {"error": "down"})
                    return
                if stub.reject_uploads:
                    self._send(413, {"error": "Photo is too large"})
                    return
                msg = BytesParser(policy=default).parsebytes(f"Content-Type: {self.headers['Content-Type']}\r\n\r\n".encode() + body)
                fields, files = {}, {}
                for part in msg.iter_parts():
                    name = part.get_param("name", header="content-disposition")
                    if part.get_filename():
                        files[name] = part.get_payload(decode=True)
                    else:
                        fields[name] = part.get_content().strip()
                stub.uploads.append({"fields": fields, "files": files})
                self._send(201, {"id": fields.get("captureId"), "duplicate": False})
            elif self.path == "/api/rover/pair":
                self._send(200, {"code": "ABCD-EFGH", "expiresInSeconds": 600})
            else:
                self._send(404, {})

    return Handler


class AgentTest(unittest.TestCase):
    def setUp(self):
        self.stub = Stub()
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(self.stub))
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.tmp = tempfile.TemporaryDirectory()
        self.cfg = Config(
            backend_url=f"http://127.0.0.1:{self.server.server_port}",
            rover_id="test-rover",
            cameras=[CameraConfig("weed", 0), CameraConfig("leaf", 0)],
            camera="fake",
            queue_dir=Path(self.tmp.name) / "queue",
            token=TOKEN,
        )
        self.cameras = CameraSet({r: FakeCamera(r) for r in ("weed", "leaf")})
        self.rover = Rover(self.cfg, cameras=self.cameras)
        self.rover.cameras.open()

    def tearDown(self):
        self.rover.shutdown()
        self.server.shutdown()
        self.server.server_close()
        self.tmp.cleanup()

    def test_fake_camera_gives_jpegs(self):
        shots = self.cameras.capture()
        for role in ("weed", "leaf"):
            self.assertIsNone(shots[role].error)
            self.assertEqual(shots[role].jpeg[:3], b"\xff\xd8\xff")

    def test_take_uploads_the_pair(self):
        meta = self.rover.take()
        self.assertTrue(meta["uploaded"])
        self.assertEqual(len(self.stub.uploads), 1)
        up = self.stub.uploads[0]
        self.assertEqual(up["fields"]["roverId"], "test-rover")
        self.assertEqual(up["fields"]["captureId"], meta["captureId"])
        self.assertEqual(up["fields"]["source"], "rover")
        self.assertTrue(up["fields"]["ts"].isdigit())
        self.assertEqual(set(up["files"]), {"weed", "leaf"})
        self.assertEqual(up["files"]["weed"], (Path(__file__).parents[1] / "fake_images" / "weed.jpg").read_bytes())

    def test_one_camera_failing_still_sends_the_other(self):
        self.cameras.cameras["leaf"].fail = "camera unplugged"
        meta = self.rover.take()
        self.assertTrue(meta["uploaded"])
        up = self.stub.uploads[0]
        self.assertEqual(set(up["files"]), {"weed"})
        self.assertIn("leaf camera", up["fields"]["leafError"])
        self.assertNotIn("weedError", up["fields"])
        status = self.cameras.status()
        self.assertFalse(status["leaf"]["ok"])
        self.assertTrue(status["weed"]["ok"])

    def test_one_configured_camera_sends_one_photo_and_no_error(self):
        # Today's Jetson: only the weed camera is set up. The leaf role is "not set up", not "failed".
        cfg = Config(**{**self.cfg.__dict__, "cameras": [CameraConfig("weed", 10028057)]})
        rover = Rover(cfg, cameras=CameraSet.from_config(cfg))
        rover.cameras.open()
        meta = rover.take()
        self.assertTrue(meta["uploaded"])
        up = self.stub.uploads[0]
        self.assertEqual(set(up["files"]), {"weed"})
        self.assertNotIn("weedError", up["fields"])
        self.assertNotIn("leafError", up["fields"])
        rover.heartbeat_once()
        cams = self.stub.heartbeats[0]["cameras"]
        self.assertTrue(cams["weed"]["configured"])
        self.assertTrue(cams["weed"]["ok"])
        self.assertEqual(cams["leaf"], {"configured": False, "ok": False, "serial": None, "model": None, "error": None})

    def test_two_configured_cameras_one_missing(self):
        # Both listed, but the leaf camera is not there (here: its fake image is missing).
        imgs = Path(self.tmp.name) / "imgs"
        imgs.mkdir()
        (imgs / "weed.jpg").write_bytes((Path(__file__).parents[1] / "fake_images" / "weed.jpg").read_bytes())
        cams = CameraSet({"weed": FakeCamera("weed", imgs), "leaf": FakeCamera("leaf", imgs)})
        rover = Rover(self.cfg, cameras=cams)
        cams.open()
        self.assertIn("not found", cams.errors["leaf"])
        meta = rover.take()
        self.assertTrue(meta["uploaded"])
        up = self.stub.uploads[0]
        self.assertEqual(set(up["files"]), {"weed"})
        self.assertIn("leaf camera", up["fields"]["leafError"])
        self.assertNotIn("weedError", up["fields"])
        rover.heartbeat_once()
        hb = self.stub.heartbeats[0]["cameras"]
        self.assertTrue(hb["weed"]["ok"])
        self.assertTrue(hb["leaf"]["configured"])
        self.assertFalse(hb["leaf"]["ok"])
        self.assertTrue(hb["leaf"]["error"])

    def test_failed_upload_waits_in_queue_then_retries(self):
        self.stub.fail_uploads = 1
        meta = self.rover.take()
        self.assertFalse(meta["uploaded"])
        self.assertEqual(len(self.rover.outbox), 1)
        self.assertEqual(self.stub.uploads, [])
        # The next flush sends it with the same capture id (the server ignores duplicates).
        self.assertEqual(self.rover.outbox.flush(self.rover.client), 1)
        self.assertEqual(len(self.rover.outbox), 0)
        self.assertEqual(self.stub.uploads[0]["fields"]["captureId"], meta["captureId"])

    def test_backoff_grows_while_backend_is_down(self):
        self.stub.fail_uploads = 10
        self.rover.take()
        box = self.rover.outbox
        box.flush(self.rover.client)
        first = box.delay
        box.next_try = 0
        box.flush(self.rover.client)
        self.assertGreater(box.delay, first)
        self.assertLessEqual(box.delay, Outbox.MAX_DELAY)

    def test_rejected_upload_is_not_retried_forever(self):
        self.stub.fail_uploads = 1
        self.rover.take()
        self.stub.reject_uploads = True
        self.rover.outbox.flush(self.rover.client)
        self.assertEqual(len(self.rover.outbox), 0)
        self.assertEqual(len(list((self.cfg.queue_dir / "_rejected").iterdir())), 1)

    def test_heartbeat_reports_cameras_and_queue(self):
        self.rover.heartbeat_once()
        hb = self.stub.heartbeats[0]
        self.assertEqual(hb["roverId"], "test-rover")
        self.assertTrue(hb["cameras"]["weed"]["ok"])
        self.assertEqual(hb["queued"], 0)

    def test_poll_request_triggers_a_capture(self):
        self.stub.requests.append("3f1d3f2e-0000-4000-8000-000000000001")
        t = threading.Thread(target=self.rover.poll_loop, daemon=True)
        t.start()
        deadline = time.time() + 5
        while not self.stub.uploads and time.time() < deadline:
            time.sleep(0.05)
        self.rover.stop.set()
        self.assertEqual(len(self.stub.uploads), 1)
        fields = self.stub.uploads[0]["fields"]
        self.assertEqual(fields["requestId"], "3f1d3f2e-0000-4000-8000-000000000001")
        self.assertEqual(fields["source"], "app")

    def test_wrong_token_is_not_retried_as_a_network_error(self):
        bad = Client(Config(**{**self.cfg.__dict__, "token": "x" * 40}))
        with self.assertRaises(Exception) as ctx:
            bad.heartbeat({}, 0, "test")
        self.assertNotIsInstance(ctx.exception, BackendError)
        self.assertNotIn("x" * 40, str(ctx.exception))

    def test_unreachable_backend_is_a_backend_error(self):
        down = Client(Config(**{**self.cfg.__dict__, "backend_url": "http://127.0.0.1:9"}))
        with self.assertRaises(BackendError):
            down.heartbeat({}, 0, "test")


class ConfigTest(unittest.TestCase):
    def write(self, text: str) -> Path:
        d = tempfile.mkdtemp()
        p = Path(d) / "config.yaml"
        p.write_text(text, encoding="utf-8")
        return p

    def test_token_in_config_is_refused(self):
        p = self.write("backend_url: http://x\nrover_id: r1\ncamera: fake\ntoken: abc\n")
        with self.assertRaises(ConfigError):
            load(p, need_token=False)

    def test_one_camera_is_a_valid_config(self):
        p = self.write("backend_url: http://x\nrover_id: r1\ncameras:\n  - {role: weed, serial: 10028057}\n")
        cfg = load(p, need_token=False)
        self.assertEqual([(c.role, c.serial) for c in cfg.cameras], [("weed", 10028057)])
        self.assertIsNone(cfg.camera_for("leaf"))

    def test_two_cameras(self):
        p = self.write("backend_url: http://x\nrover_id: r1\ncameras:\n  - {role: weed, serial: 1}\n  - {role: leaf, serial: 2}\n")
        self.assertEqual([c.role for c in load(p, need_token=False).cameras], ["weed", "leaf"])

    def test_bad_camera_lists_are_refused(self):
        bad = [
            "cameras: []\n",  # no camera (zed)
            "cameras:\n  - {role: weed}\n",  # no serial
            "cameras:\n  - {role: soil, serial: 1}\n",  # unknown role
            "cameras:\n  - {role: weed, serial: 1}\n  - {role: weed, serial: 2}\n",  # role twice
            "cameras:\n  - {role: weed, serial: 1}\n  - {role: leaf, serial: 1}\n",  # serial twice
            "weed_camera_serial: 1\n",  # the old format
        ]
        for text in bad:
            with self.subTest(text=text), self.assertRaises(ConfigError):
                load(self.write("backend_url: http://x\nrover_id: r1\n" + text), need_token=False)

    def test_defaults(self):
        p = self.write("backend_url: http://x:8081/\nrover_id: r1\ncamera: fake\n")
        cfg = load(p, need_token=False)
        self.assertEqual(cfg.backend_url, "http://x:8081")
        self.assertEqual(cfg.resolution, "HD720")
        self.assertEqual([c.role for c in cfg.cameras], ["weed", "leaf"])  # fake with no list: both roles
        self.assertEqual(cfg.jpeg_quality, 90)


if __name__ == "__main__":
    unittest.main()
