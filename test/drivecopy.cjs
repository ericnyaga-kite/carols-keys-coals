/* v62: the one-way copy of host-approved photos to the organiser's Drive (src/drive.js), against a fake Drive.
 * Starts its own fake Drive (test/fakedrive.cjs) and its own server.js with a throwaway service-account key, so it
 * needs nothing set up. Also checks that a server without the secrets has the copy switched off.
 * usage: node test/drivecopy.cjs [plain server without Drive, default http://127.0.0.1:8099] [CODE] [KEY] */
const { chromium } = require("playwright");
const { spawn } = require("child_process");
const crypto = require("crypto"), fs = require("fs"), path = require("path");
const fake = require("./fakedrive.cjs");
const [PLAIN = "http://127.0.0.1:8099", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const FP = 8094, SP = 8093, BASE = "http://127.0.0.1:" + SP, FAKE = "http://127.0.0.1:" + FP, DIR = "/tmp/ph" + SP, FOLDER = "folder-test-123";
const SHOTS = process.env.SHOTS || "";
let fails = 0, n = 0;
const check = (ok, what) => { n++; console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; return ok; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const H = (base, p, b, method) => fetch(base + p, { method: method || (b === undefined ? "GET" : "POST"), headers: { "X-Host-Key": KEY, "Content-Type": "application/json" }, body: b === undefined ? undefined : JSON.stringify(b) }).then(async (r) => ({ status: r.status, j: await r.json().catch(() => ({})), text: "" }));
const ctl = (b) => fetch(FAKE + "/ctl", b ? { method: "POST", body: JSON.stringify(b) } : undefined).then((r) => r.json());

const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const EMAIL = "ckc-copy@test-project.iam.gserviceaccount.com";
const SA = JSON.stringify({ type: "service_account", client_email: EMAIL, private_key: privateKey.export({ type: "pkcs8", format: "pem" }), token_uri: FAKE + "/token" });

function server(withDrive) {
  const env = Object.assign({}, process.env, { SECRET: "testsecret", EVENT_DAY: "2026-12-12", TEST_DAY: "2026-12-15", PORT: String(SP), PASSCODE: CODE, HOST_KEY: KEY, EVENT_TZ: "Africa/Nairobi", PHOTO_DIR: DIR, DRIVE_EVERY: "600000" });
  if (withDrive) Object.assign(env, { DRIVE_FOLDER: FOLDER, DRIVE_SA: SA, DRIVE_API: FAKE, DRIVE_RETRY_MS: "400" });
  const p = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], { env, stdio: ["ignore", "pipe", "pipe"] });
  let log = ""; p.stdout.on("data", (d) => { log += d; }); p.stderr.on("data", (d) => { log += d; });
  return new Promise((res, rej) => {
    const t0 = Date.now();
    (function wait() { fetch(BASE + "/gate.html").then(() => res(p), () => { if (Date.now() - t0 > 15000) rej(new Error("server: " + log)); else setTimeout(wait, 200); }); })();
  });
}
const stop = (p) => new Promise((r) => { p.once("exit", r); p.kill(); });

/* a JPEG with an Exif block that names a place, as a phone would send it */
function exifJpeg() {
  const src = fs.readFileSync(path.join(__dirname, "fixtures", "photo.jpg"));
  const payload = Buffer.concat([Buffer.from("Exif\0\0"), Buffer.from("GPSCHECK GPSLatitude -1.2921 GPSLongitude 36.8219 ".repeat(4))]);
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1]), Buffer.from([(payload.length + 2) >> 8, (payload.length + 2) & 255]), payload]);
  const out = Buffer.concat([src.slice(0, 2), app1, src.slice(2)]);
  const f = "/tmp/ckc-exif-test.jpg"; fs.writeFileSync(f, out); return f;
}

async function guest(br, w, h) {
  const ctx = await br.newContext({ viewport: { width: w || 390, height: h || 850 } }), p = await ctx.newPage();
  await p.goto(BASE + "/#code=" + encodeURIComponent(CODE));
  await p.waitForSelector("#welcome:not([hidden]), #view-now:not([hidden])", { timeout: 15000 });
  if (await p.isVisible("#wOk")) { await p.click("#wOk"); await p.waitForTimeout(300); }
  if (await p.isVisible("#keepNoteOk")) { await p.click("#keepNoteOk"); await p.waitForTimeout(200); }
  return { ctx, p };
}
const up = (p, drive, kind) => p.evaluate(async ({ drive, kind, b64 }) => {
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const h = { "Content-Type": kind === "video" ? "video/mp4" : "image/jpeg", "X-Upload-Id": "t" + Math.random().toString(36).slice(2) };
  if (drive != null) h["X-Drive"] = drive;
  const r = await fetch("/api/photos?kind=" + (kind || "photo"), { method: "POST", headers: h, body: bin });
  return { status: r.status, j: await r.json() };
}, { drive, kind, b64: fs.readFileSync(path.join(__dirname, "fixtures", "photo.jpg")).toString("base64") });
const status = () => H(BASE, "/api/host/photos/drive").then((r) => r.j);
const run = () => H(BASE, "/api/host/photos/drive/run", {}).then((r) => r.j);

(async () => {
  const br = await chromium.launch(), errs = [];
  /* 1. off by default: no secrets, no copy */
  {
    const r = await H(PLAIN, "/api/host/photos/drive");
    check(r.status === 200 && r.j.on === false, "without the secrets the Drive copy is off");
    const a = await H(PLAIN, "/api/host/photos/drive", {});
    check(a.status === 409, "and approving is refused (" + a.status + ")");
  }
  fs.rmSync(DIR, { recursive: true, force: true });
  const fk = await fake.start(FP, publicKey.export({ type: "spki", format: "pem" }), EMAIL);
  /* 2. a photo added before the copy was switched on */
  let srv = await server(false);
  let g1 = await guest(br);
  const before = await up(g1.p, null);
  check(before.status === 200, "a photo added before the Drive copy existed");
  await g1.ctx.close(); await stop(srv);
  srv = await server(true);
  try {
    g1 = await guest(br);
    const list0 = await g1.p.evaluate(() => fetch("/api/photos").then((r) => r.json()));
    check(list0.drive === true, "with the secrets, the gallery says the Drive copy is on");
    const a = await up(g1.p, "1"), b = await up(g1.p, "0"), v = await up(g1.p, "1", "video"), none = await up(g1.p, null);
    check(a.status === 200 && b.status === 200 && v.status === 200 && none.status === 200, "uploads still go straight into the gallery");

    /* 3. the notice: two equal choices, no tick box, the Drive in plain words; a phone that said yes before is asked once more */
    const g2 = await guest(br, 360, 640); g2.p.on("pageerror", (e) => errs.push(e.message));
    await g2.p.click('#tabs a[data-tab="more"]'); await g2.p.waitForTimeout(300);
    await g2.p.click('.segs[data-for="more"] button[data-seg="photos"]'); await g2.p.waitForTimeout(800);
    await g2.p.evaluate(() => localStorage.setItem("ckc-photo-ok", "1")); // said yes before the Drive copy was switched on
    await g2.p.setInputFiles("#phPick", exifJpeg());
    await g2.p.waitForSelector("#phBatch:not([hidden]), #phEd:not([hidden])", { timeout: 8000 }).catch(() => {});
    if (await g2.p.isVisible("#phBatchAll")) await g2.p.click("#phBatchAll"); else if (await g2.p.isVisible("#phUp")) await g2.p.click("#phUp");
    await g2.p.waitForSelector("#phOk:not([hidden])", { timeout: 8000 }).catch(() => {});
    const dlg = await g2.p.evaluate(() => ({ open: !document.getElementById("phOk").hidden, txt: document.getElementById("phOkLines").textContent, tick: !!document.getElementById("phOkTick").offsetParent,
      go: document.getElementById("phOkGo").textContent, goDis: document.getElementById("phOkGo").disabled, here: !document.getElementById("phOkHere").hidden && document.getElementById("phOkHere").textContent,
      same: getComputedStyle(document.getElementById("phOkGo")).backgroundColor === getComputedStyle(document.getElementById("phOkHere")).backgroundColor }));
    check(dlg.open, "a phone that agreed before the Drive copy is asked once more");
    check(/organiser’s Google Drive folder/.test(dlg.txt) && /stays until the organiser deletes it/.test(dlg.txt), "the notice says the photos are also copied to the organiser’s Drive, and how long that copy stays");
    check(!dlg.tick && !dlg.goDis && dlg.go === "Add here and copy to the Drive" && dlg.here === "Add here only" && dlg.same, "two equal choices, nothing ticked in advance");
    if (SHOTS) { await g2.p.waitForTimeout(800); await g2.p.screenshot({ path: SHOTS + "/drive-notice-360.png" }); }
    await g2.p.click("#phOkGo");
    await g2.p.waitForFunction(() => fetch("/api/photos").then((r) => r.json()).then((j) => j.items.filter((i) => i.mine).length === 1), null, { timeout: 60000, polling: 500 }).catch(() => {});
    check(await g2.p.evaluate(() => localStorage.getItem("ckc-drive")) === "1", "the choice is kept on the phone");
    check(await g2.p.evaluate(() => fetch("/api/photos").then((r) => r.json()).then((j) => j.items.filter((i) => i.mine).length)) === 1, "the photo from the phone arrived");

    /* 4. the hosts: counts, then approve */
    let s = await status();
    check(s.on && s.ready === 3 && s.here === 2 && s.ok === 0, "the hosts see 3 to approve (the earlier photo, two that chose the Drive) and 2 here only (one chose it, one sent no choice): " + JSON.stringify({ r: s.ready, h: s.here, ok: s.ok }));
    const gAsk = await g1.p.evaluate(() => fetch("/api/host/photos/drive", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).then((r) => r.status));
    check(gAsk === 403, "a guest can't approve or run the copy (" + gAsk + ")");
    check((await ctl()).calls.upload === 0, "nothing goes to the Drive before a host approves");
    const ap = await H(BASE, "/api/host/photos/drive", {});
    check(ap.j.changed === 3, "Approve and copy marks 3 (" + ap.j.changed + ")");
    s = await run();
    let f = (await ctl()).files;
    const copies = f.filter((x) => x.appProperties && x.appProperties.ckc), folder = f.find((x) => x.appProperties && x.appProperties.ckcfolder === "1");
    check(s.ok === 3 && copies.length === 3, "3 copied: " + JSON.stringify({ ok: s.ok, files: copies.length, wait: s.wait, fail: s.fail, why: s.why }));
    check(!!folder && folder.parents[0] === FOLDER && copies.every((x) => x.parents[0] === folder.id), "into a “From the Carols app” folder inside the organiser’s folder");
    check(copies.every((x) => /^ckc-\d{4}-[a-z0-9]{1,6}\.jpg$/.test(x.name)), "file names carry no guest names: " + copies.map((x) => x.name).join(", "));
    check(!copies.some((x) => x.exif || x.gps), "the copy made from the phone has no Exif or location in it");
    const g2id = (await g2.p.evaluate(() => fetch("/api/photos").then((r) => r.json()))).items.find((i) => i.mine);
    if (g2id) { const raw = await g2.p.evaluate((id) => fetch("/api/photos/" + id).then((r) => r.arrayBuffer()).then((b) => b.byteLength), g2id.id); check(raw > 0, "the gallery still serves its own copy"); }

    /* 5. idempotent: running and approving again changes nothing */
    const uploads = (await ctl()).calls.put;
    await run(); const ap2 = await H(BASE, "/api/host/photos/drive", {});
    check((await ctl()).calls.put === uploads && ap2.j.changed === 0, "running and approving again sends nothing twice");

    /* 6. an upload whose answer was lost is found again, not sent twice */
    const c = await up(g1.p, "1"); await H(BASE, "/api/host/photos/drive", { ids: [c.j.id] });
    await ctl({ mode: "lost", times: 1 }); await run();
    await sleep(1200); await run();
    f = (await ctl()).files.filter((x) => x.appProperties && x.appProperties.ckc === c.j.id);
    s = await status();
    check(f.length === 1 && s.fail === 0 && s.wait === 0, "a lost answer: the copy is found by its mark and recorded, one file in the Drive (" + f.length + ")");

    /* 7. slow down (429): waits, then copies */
    const d = await up(g1.p, "1"); await H(BASE, "/api/host/photos/drive", { ids: [d.j.id] });
    await ctl({ mode: "429", times: 2 }); s = await run();
    check(s.wait === 1 && /slow down/.test(JSON.stringify(s)) || s.wait === 1, "Google says slow down: it waits (" + JSON.stringify({ w: s.wait, f: s.fail }) + ")");
    for (let i = 0; i < 6 && (await status()).wait; i++) { await sleep(900); await run(); }
    check((await status()).wait === 0 && (await ctl()).files.some((x) => x.appProperties && x.appProperties.ckc === d.j.id), "and copies once Google is ready");

    /* 8. a full Drive: the photo stays, the guest isn't blocked, the hosts see why, and it copies later */
    const e = await up(g1.p, "1"); await H(BASE, "/api/host/photos/drive", { ids: [e.j.id] });
    await ctl({ mode: "quota", times: 50 }); s = await run();
    check(s.fail === 1 && /full/.test(s.why), "a full Drive: the hosts see 1 not copied and why (" + s.why + ")");
    const t0 = Date.now(), more = await up(g1.p, "1");
    check(more.status === 200 && Date.now() - t0 < 3000, "guests keep adding photos while the Drive is full");
    check((await g1.p.evaluate((id) => fetch("/api/photos/" + id).then((r) => r.status), e.j.id)) === 200, "the photo is safe in the gallery");
    await ctl({ mode: "", times: 0 }); await sleep(6500); s = await run();
    check(s.fail === 0 && (await ctl()).files.some((x) => x.appProperties && x.appProperties.ckc === e.j.id), "once there is room it copies (" + JSON.stringify({ f: s.fail, w: s.wait }) + ")");

    /* 9. access removed */
    await H(BASE, "/api/host/photos/drive", { ids: [more.j.id] });
    await ctl({ mode: "revoked", times: 50 }); s = await run();
    check(s.fail === 1 && /refused/.test(s.why), "access removed: the hosts are told in plain words (" + s.why + ")");
    await ctl({ mode: "", times: 0 });

    /* 10. keep one out; removal: delete, hide, report each take our copy out and list it for the organiser */
    const k = await up(g1.p, "1");
    await H(BASE, "/api/host/photos/drive", { ids: [k.j.id], skip: true }); await H(BASE, "/api/host/photos/drive", {});
    s = await run();
    check(!(await ctl()).files.some((x) => x.appProperties && x.appProperties.ckc === k.j.id) && s.skip === 1, "a photo the hosts keep out is not copied");
    const filesBefore = (await ctl()).files.filter((x) => x.appProperties && x.appProperties.ckc).length;
    const del = await g1.p.evaluate((id) => fetch("/api/photos/" + id, { method: "DELETE" }).then((r) => r.status), a.j.id);
    await H(BASE, "/api/host/photos/hide", { id: c.j.id, hide: true });
    const g3 = await guest(br);
    const rep = await g3.p.evaluate((id) => fetch("/api/photos/" + id + "/report", { method: "POST" }).then((r) => r.status), d.j.id);
    s = await status(); f = (await ctl()).files.filter((x) => x.appProperties && x.appProperties.ckc);
    check(del === 200 && rep === 200 && f.length === filesBefore - 3, "delete, hide and report each take the app’s copy out of the Drive (" + filesBefore + " -> " + f.length + ")");
    const why = s.rm.map((x) => x.why).sort().join(", ");
    check(s.rm.length === 3 && why === "deleted by its guest, hidden by a host, reported by a guest" && s.rm.every((x) => x.gone && /^ckc-/.test(x.name)), "the removal list names each file and why: " + why);
    await H(BASE, "/api/host/photos/hide", { id: c.j.id, hide: false }); s = await status();
    check(s.ready >= 1 && !(await ctl()).files.some((x) => x.appProperties && x.appProperties.ckc === c.j.id), "shown again, it waits for a host’s approval again");

    /* 11. no secret in any answer */
    const blobs = JSON.stringify(await status()) + JSON.stringify(await g1.p.evaluate(() => fetch("/api/photos").then((r) => r.json()))) + JSON.stringify((await H(BASE, "/api/photos")).j);
    check(!blobs.includes(FOLDER) && !blobs.includes("PRIVATE KEY") && !blobs.includes(EMAIL), "no folder id, key or account name in any answer");
    const toml = fs.readFileSync(path.join(__dirname, "..", "wrangler.toml"), "utf8");
    check(!/^\s*DRIVE_(FOLDER|SA)\s*=/m.test(toml), "the secrets are not in wrangler.toml");

    /* 12. the notice fits a small phone: both choices on screen without scrolling */
    for (const [w, h] of [[360, 640], [390, 850]]) {
      const g = await guest(br, w, h); g.p.on("pageerror", (x) => errs.push(x.message));
      await g.p.click('#tabs a[data-tab="more"]'); await g.p.waitForTimeout(300);
      await g.p.click('.segs[data-for="more"] button[data-seg="photos"]'); await g.p.waitForTimeout(600);
      await g.p.setInputFiles("#phPick", [path.join(__dirname, "fixtures", "photo.jpg"), path.join(__dirname, "fixtures", "photo.jpg")]);
      await g.p.waitForSelector("#phBatch:not([hidden]), #phEd:not([hidden])", { timeout: 8000 }).catch(() => {});
      if (await g.p.isVisible("#phBatchAll")) await g.p.click("#phBatchAll"); else if (await g.p.isVisible("#phUp")) await g.p.click("#phUp");
      await g.p.waitForSelector("#phOk:not([hidden])", { timeout: 8000 }).catch(() => {}); await g.p.waitForTimeout(700);
      const fit = await g.p.evaluate(() => ["phOkGo", "phOkHere", "phOkNo"].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.height >= 44; }));
      check(fit.every(Boolean), w + "x" + h + " the notice’s three choices are all on screen and big enough to tap: " + fit.join());
      if (SHOTS) await g.p.screenshot({ path: SHOTS + "/drive-notice-" + w + ".png" });
      await g.p.click("#phOkNo"); await g.ctx.close();
    }
    /* 13. the hosts' Photos sheet and the viewer, at two sizes */
    for (const [w, h] of [[360, 640], [390, 850]]) {
      const ctx = await br.newContext({ viewport: { width: w, height: h } }), p = await ctx.newPage(); p.on("pageerror", (x) => errs.push(x.message));
      await p.goto(BASE + "/#code=" + encodeURIComponent(CODE) + "&host=" + KEY);
      await p.waitForSelector("#welcome:not([hidden]), #view-now:not([hidden])"); if (await p.isVisible("#wOk")) await p.click("#wOk");
      await p.evaluate(() => { localStorage.setItem("ckc-keepnote", "1"); location.hash = "#host"; }); await p.waitForTimeout(800);
      await p.evaluate(() => { const b = document.getElementById("hpDrive"), dd = b.closest("details"); if (dd && !dd.open) dd.querySelector("summary").click(); });
      await p.waitForTimeout(1200);
      const hb = await p.evaluate(() => ({ vis: !!document.getElementById("hpDrive").offsetParent, counts: document.getElementById("hpDrCounts").textContent, rm: document.getElementById("hpDrRmT").textContent, go: !document.getElementById("hpDrGo").hidden }));
      check(hb.vis && /copied/.test(hb.counts) && /\(3\)/.test(hb.rm), w + "x" + h + " the hosts’ Photos sheet shows the Drive counts and the removal list: " + hb.counts);
      if (SHOTS) { await p.evaluate(() => document.getElementById("hpDrive").scrollIntoView({ block: "start" })); await p.waitForTimeout(200); await p.screenshot({ path: SHOTS + "/drive-host-" + w + ".png" }); }
      await ctx.close();
    }
    check(!errs.length, "no page errors" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));
    await g1.ctx.close(); await g2.ctx.close(); await g3.ctx.close();
  } finally {
    await stop(srv); fk.close(); await br.close();
  }
  console.log(fails ? fails + " of " + n + " Drive checks FAILED" : "All " + n + " Drive checks passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
