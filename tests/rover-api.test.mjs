// Rover API tests: node --test tests/   (npm run test:api)
//
// Starts its own dev server in mock mode (MOCK_AI, MOCK_STORAGE, MOCK_WEEDS) on port 8091 with a test
// ROVER_TOKEN, so it never touches real models, Supabase or your .env token. To test a server that is
// already running instead, set API_URL and ROVER_TOKEN.
import { spawn, execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";

const PORT = 8091;
const BASE = process.env.API_URL ?? `http://localhost:${PORT}`;
const TOKEN = process.env.API_URL ? process.env.ROVER_TOKEN : `test-rover-token-${randomUUID()}`;
const ROVER = `test-${Date.now().toString(36)}`;
const weedJpg = readFileSync(new URL("../rover/fake_images/weed.jpg", import.meta.url));
const leafJpg = readFileSync(new URL("../rover/fake_images/leaf.jpg", import.meta.url));

let server;

before(async () => {
  if (!process.env.API_URL) {
    server = spawn(`npx expo start --port ${PORT}`, {
      cwd: new URL("..", import.meta.url),
      shell: true,
      env: { ...process.env, CI: "1", MOCK_AI: "1", MOCK_STORAGE: "1", MOCK_WEEDS: "1", ROVER_TOKEN: TOKEN, ROVER_CAPTURES_PER_DAY: "4" },
      stdio: "ignore",
    });
  }
  const deadline = Date.now() + 180_000;
  for (;;) {
    try {
      // The first request bundles the API routes, which takes a while.
      const res = await fetch(`${BASE}/api/rover/heartbeat`, { method: "POST", signal: AbortSignal.timeout(60_000) });
      if (res.status === 401) break;
    } catch {}
    if (Date.now() > deadline) throw new Error(`no API at ${BASE}`);
    await new Promise((r) => setTimeout(r, 1000));
  }
  // Online for the request test (heartbeats are what make it online).
  assert.equal((await heartbeat()).status, 204);
}, { timeout: 240_000 });

after(() => {
  if (!server) return;
  if (process.platform === "win32") execSync(`taskkill /PID ${server.pid} /T /F`, { stdio: "ignore" });
  else server.kill("SIGTERM");
});

const rover = (extra = {}) => ({ Authorization: `Bearer ${TOKEN}`, ...extra });

async function newPhone() {
  const { token } = await (await fetch(`${BASE}/api/device`, { method: "POST" })).json();
  return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}

function form(fields, files = {}) {
  const f = new FormData();
  for (const [k, v] of Object.entries({ roverId: ROVER, captureId: randomUUID(), ts: String(Date.now()), ...fields })) if (v !== undefined) f.set(k, v);
  for (const [k, bytes] of Object.entries(files)) f.set(k, new Blob([bytes], { type: "image/jpeg" }), `${k}.jpg`);
  return f;
}

const upload = (fields, files, headers = rover()) => fetch(`${BASE}/api/rover/upload`, { method: "POST", headers, body: form(fields, files) });
const heartbeat = () =>
  fetch(`${BASE}/api/rover/heartbeat`, {
    method: "POST",
    headers: rover({ "Content-Type": "application/json" }),
    body: JSON.stringify({ roverId: ROVER, cameras: { weed: { ok: true, serial: 1, model: "fake" }, leaf: { ok: true, serial: 2, model: "fake" } }, queued: 0 }),
  });

async function linkedPhone() {
  const phone = await newPhone();
  const { code } = await (await fetch(`${BASE}/api/rover/pair`, { method: "POST", headers: rover({ "Content-Type": "application/json" }), body: JSON.stringify({ roverId: ROVER }) })).json();
  const res = await fetch(`${BASE}/api/rover/link`, { method: "POST", headers: phone, body: JSON.stringify({ code }) });
  assert.equal(res.status, 200);
  return phone;
}

async function waitFor(fn, ms = 20_000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error("timed out");
    await new Promise((r) => setTimeout(r, 300));
  }
}

describe("rover token", () => {
  test("missing token is refused", async () => {
    assert.equal((await upload({}, { weed: weedJpg }, {})).status, 401);
  });
  test("wrong token is refused", async () => {
    const res = await upload({}, { weed: weedJpg }, { Authorization: `Bearer ${"x".repeat(48)}` });
    assert.equal(res.status, 401);
    assert.equal((await res.json()).code, "auth");
  });
  test("a phone token is not a rover token", async () => {
    const phone = await newPhone();
    assert.equal((await fetch(`${BASE}/api/rover/poll?roverId=${ROVER}`, { headers: { Authorization: phone.Authorization } })).status, 401);
  });
});

describe("rover upload", () => {
  test("an oversized photo is refused with 413", async () => {
    const big = new Uint8Array(8_100_000);
    big.set([0xff, 0xd8, 0xff]);
    assert.equal((await upload({}, { weed: big })).status, 413);
  });
  test("a file that is not a JPEG is refused with 415", async () => {
    assert.equal((await upload({}, { weed: new TextEncoder().encode("GIF89a".padEnd(500, "x")) })).status, 415);
  });
  test("bad fields are refused with 400", async () => {
    assert.equal((await upload({ captureId: "not-a-uuid" }, { weed: weedJpg })).status, 400);
    assert.equal((await upload({ roverId: "Bad Rover!" }, { weed: weedJpg })).status, 400);
  });

  test("one-photo upload (only the weed camera is set up): analysed, leaf calmly missing", async () => {
    const captureId = randomUUID();
    assert.equal((await upload({ captureId }, { weed: weedJpg })).status, 201);
    const phone = await linkedPhone();
    const c = await waitFor(async () => {
      const c = await (await fetch(`${BASE}/api/rover/captures/${captureId}`, { headers: phone })).json();
      return c.weed.status === "done" ? c : null;
    });
    assert.ok(Array.isArray(c.weed.result.weeds), "weed result");
    assert.equal(c.leaf.status, "missing");
    assert.equal(c.leaf.error, null, "not set up is not an error");
    assert.equal(c.leaf.photoUrl, null);
  });

  test("two-photo upload: a normal pair is stored, analysed and shown to linked phones only", async () => {
    const captureId = randomUUID();
    const res = await upload({ captureId }, { weed: weedJpg, leaf: leafJpg });
    assert.equal(res.status, 201);
    assert.deepEqual(await res.json(), { id: captureId, duplicate: false });
    // A retried upload changes nothing.
    assert.equal((await upload({ captureId }, { weed: weedJpg, leaf: leafJpg })).status, 200);

    const stranger = await newPhone();
    assert.deepEqual(await (await fetch(`${BASE}/api/rover/captures`, { headers: stranger })).json(), { linked: false });
    assert.equal((await fetch(`${BASE}/api/rover/captures/${captureId}`, { headers: stranger })).status, 403);

    const phone = await linkedPhone();
    const done = await waitFor(async () => {
      const c = await (await fetch(`${BASE}/api/rover/captures/${captureId}`, { headers: phone })).json();
      return c.weed.status === "done" && c.leaf.status === "done" ? c : null;
    });
    assert.ok(done.weed.photoUrl?.startsWith("data:image/jpeg"), "weed photo link");
    assert.ok(done.leaf.photoUrl?.startsWith("data:image/jpeg"), "leaf photo link");
    assert.ok(Array.isArray(done.weed.result.weeds), "weed result");
    assert.equal(typeof done.leaf.result.recognized, "boolean", "first answer");
    assert.equal(done.weed.result.overlay, undefined, "overlay is not inlined in the result");
  });

  test("one camera missing: the other photo is still analysed", async () => {
    const captureId = randomUUID();
    assert.equal((await upload({ captureId, leafError: "leaf camera (serial 2) grab failed" }, { weed: weedJpg })).status, 201);
    const phone = await linkedPhone();
    const c = await waitFor(async () => {
      const c = await (await fetch(`${BASE}/api/rover/captures/${captureId}`, { headers: phone })).json();
      return c.weed.status === "done" ? c : null;
    });
    assert.equal(c.leaf.status, "missing");
    assert.match(c.leaf.error, /leaf camera/);
    assert.equal(c.leaf.photoUrl, null);
  });
});

describe("rover heartbeat", () => {
  test("a camera that is not set up is shown as such", async () => {
    const roverId = `${ROVER}-one`;
    const res = await fetch(`${BASE}/api/rover/heartbeat`, {
      method: "POST",
      headers: rover({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        roverId,
        cameras: {
          weed: { configured: true, ok: true, serial: 10028057, model: "ZED_M" },
          leaf: { configured: false, ok: false, serial: null, model: null, error: null },
        },
        queued: 0,
      }),
    });
    assert.equal(res.status, 204);
  });
});

describe("pairing", () => {
  test("a wrong code fails and a code works only once", async () => {
    const phone = await newPhone();
    assert.equal((await fetch(`${BASE}/api/rover/link`, { method: "POST", headers: phone, body: JSON.stringify({ code: "AAAA-BBBB" }) })).status, 404);
    const { code } = await (await fetch(`${BASE}/api/rover/pair`, { method: "POST", headers: rover({ "Content-Type": "application/json" }), body: JSON.stringify({ roverId: ROVER }) })).json();
    assert.match(code, /^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    assert.equal((await fetch(`${BASE}/api/rover/link`, { method: "POST", headers: phone, body: JSON.stringify({ code: code.toLowerCase() }) })).status, 200);
    const other = await newPhone();
    assert.equal((await fetch(`${BASE}/api/rover/link`, { method: "POST", headers: other, body: JSON.stringify({ code }) })).status, 404);
  });
});

describe("take photos from the app", () => {
  test("request → poll → upload → done", async () => {
    const phone = await linkedPhone();
    const req = await (await fetch(`${BASE}/api/rover/request`, { method: "POST", headers: phone })).json();
    assert.equal(req.status, "pending");
    const polled = await (await fetch(`${BASE}/api/rover/poll?roverId=${ROVER}`, { headers: rover() })).json();
    assert.equal(polled.request.id, req.id);
    const captureId = randomUUID();
    assert.equal((await upload({ captureId, requestId: req.id }, { weed: weedJpg, leaf: leafJpg })).status, 201);
    const status = await (await fetch(`${BASE}/api/rover/request?id=${req.id}`, { headers: phone })).json();
    assert.equal(status.status, "done");
    assert.equal(status.captureId, captureId);
    const list = await (await fetch(`${BASE}/api/rover/captures`, { headers: phone })).json();
    assert.equal(list.rover.online, true);
    assert.equal(list.captures[0].id, captureId);
    assert.equal(list.captures[0].source, "app");
  });

  test("the rover's own daily cap stops analysis, not the upload", async () => {
    // ROVER_CAPTURES_PER_DAY=4 for this server; earlier tests used 3.
    const ids = [randomUUID(), randomUUID()];
    for (const captureId of ids) assert.equal((await upload({ captureId }, { weed: weedJpg })).status, 201);
    const phone = await linkedPhone();
    const last = await (await fetch(`${BASE}/api/rover/captures/${ids[1]}`, { headers: phone })).json();
    assert.equal(last.weed.status, "failed");
    assert.match(last.weed.error, /Daily limit/);
  });
});

describe("offline rover", () => {
  test("Take photos is refused while the rover is offline", async () => {
    const id = `${ROVER}-off`;
    const phone = await newPhone();
    const { code } = await (await fetch(`${BASE}/api/rover/pair`, { method: "POST", headers: rover({ "Content-Type": "application/json" }), body: JSON.stringify({ roverId: id }) })).json();
    await fetch(`${BASE}/api/rover/link`, { method: "POST", headers: phone, body: JSON.stringify({ code }) });
    const res = await fetch(`${BASE}/api/rover/request`, { method: "POST", headers: phone });
    assert.equal(res.status, 409);
    const list = await (await fetch(`${BASE}/api/rover/captures`, { headers: phone })).json();
    assert.equal(list.rover.online, false);
  });
});
