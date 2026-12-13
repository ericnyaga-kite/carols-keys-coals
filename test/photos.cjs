/* Photos: camera/picker buttons, colour filters and frames drawn on the phone, the notice before the first upload,
 * the gallery, deleting (own only; hosts any), hosts-only view, download all, videos, and survival of Wipe everything.
 *   node test/photos.cjs http://127.0.0.1:8099 "silent night" testhostkey123
 * SHOTS=dir saves screenshots. */
const { chromium, devices } = require("playwright");
const path = require("path");
const [BASE = "http://127.0.0.1:8787", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
const FX = path.join(__dirname, "fixtures");
let fails = 0;
const tab = async (p, g) => { if (await p.isVisible('#phTabs')) await p.click(`#phTabs button[data-g="${g}"]`); }; // short phones show one row at a time
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch();
  const errs = [];
  const watch = (p, tag) => {
    p.on("pageerror", (e) => errs.push(tag + ": " + e.message));
    p.on("console", (m) => { if (m.type() === "error" && !/40[13459]|429|ERR_INTERNET_DISCONNECTED|vibrate|Failed to load resource/.test(m.text())) errs.push(tag + ": " + m.text()); });
  };
  const shot = (p, name) => SHOTS ? p.screenshot({ path: SHOTS + "/" + name + ".png" }) : null;
  async function guest(dev) {
    const ctx = await browser.newContext({ ...devices[dev] });
    const p = await ctx.newPage(); watch(p, dev);
    await p.goto(BASE + "/#code=" + encodeURIComponent(CODE));
    await p.waitForSelector("#welcome:not([hidden])", { timeout: 10000 });
    await p.click("#wOk");
    return p;
  }
  const api = (p, url, opt) => p.evaluate(([u, o]) => fetch(u, o).then(async (r) => ({ s: r.status, j: await r.json().catch(() => null) })), [url, opt || {}]);
  const H = (p, url, body) => api(p, url, { method: "POST", headers: { "X-Host-Key": KEY, "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });

  /* clean slate: hosts delete everything left from earlier runs */
  const a = await guest("iPhone 13");
  await H(a, "/api/host/photos/cfg", { view: "guests" });
  for (const it of ((await api(a, "/api/photos", { headers: { "X-Host-Key": KEY } })).j.items || [])) await api(a, "/api/photos/" + it.id, { method: "DELETE", headers: { "X-Host-Key": KEY } });

  await a.goto(BASE + "/#photos"); await a.waitForTimeout(500);
  check(await a.isVisible("#phCamBtn") && /^Take a photo$/.test((await a.textContent("#phCamBtn")).trim()), "Photos page shows Take a photo");
  check(await a.isVisible("#phVidBtn") && /^Record a video$/.test((await a.textContent("#phVidBtn")).trim()), "Photos page shows Record a video");
  check(/Add from my phone/.test(await a.textContent("#phPickBtn")), "Photos page shows Add from my phone");
  /* Android opens the camera only when accept names a single kind */
  check((await a.getAttribute("#phCam", "capture")) === "environment" && (await a.getAttribute("#phCam", "accept")) === "image/*", "Take a photo: accept image/* only, with capture (opens the camera on Android)");
  check((await a.getAttribute("#phVidIn", "capture")) === "environment" && (await a.getAttribute("#phVidIn", "accept")) === "video/*", "Record a video: accept video/* only, with capture (opens the video camera on Android)");
  check(!(await a.getAttribute("#phPick", "capture")) && (await a.getAttribute("#phPick", "multiple")) !== null, "Add from my phone: no capture, several files");
  const [fcv] = await Promise.all([a.waitForEvent("filechooser"), a.click("#phVidBtn")]);
  check(!!fcv, "Record a video opens a file chooser for video");
  await fcv.setFiles([]);
  check(/30 days/.test(await a.textContent("#phKeep")), "the page says how long photos are kept: " + (await a.textContent("#phKeep")));
  await shot(a, "photos-page");

  /* the camera button triggers the camera input (file chooser) */
  const [fc] = await Promise.all([a.waitForEvent("filechooser"), a.click("#phCamBtn")]);
  await fc.setFiles(path.join(FX, "photo.jpg"));
  await a.waitForSelector("#phEd:not([hidden])");
  await a.waitForFunction(() => document.getElementById("phCv").width > 0 && document.querySelectorAll("#phFilters button").length > 0);
  const dims = await a.evaluate(() => [document.getElementById("phCv").width, document.getElementById("phCv").height]);
  check(dims[0] === 900 && dims[1] === 675, "preview is drawn at 900 px on the long side: " + dims);
  const px = () => a.evaluate(() => { const c = document.getElementById("phCv"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 4000) s += d[i] * 3 + d[i + 1] * 5 + d[i + 2] * 7; return s; });
  const base = await px();
  const names = await a.$$eval("#phFilters button", (b) => b.map((x) => x.textContent));
  check(names.length >= 5, "colour filters offered: " + names.join(", "));
  const seen = new Set([base]);
  for (const n of names.slice(1)) { await tab(a, 'f'); await a.click(`#phFilters button:text-is("${n}")`); seen.add(await px()); }
  check(seen.size === names.length, "each colour filter changes the picture (" + seen.size + " distinct)");
  await tab(a, 'f'); await a.click('#phFilters button:text-is("Warm glow")');
  const frames = await a.$$eval("#phFrames button", (b) => b.map((x) => x.textContent));
  check(frames.length >= 4, "Christmas frames offered: " + frames.join(", "));
  for (const f of frames.slice(1)) { await tab(a, 'fr'); await a.click(`#phFrames button:text-is("${f}")`); await a.waitForTimeout(150); await shot(a, "photos-frame-" + f.toLowerCase().replace(/\W+/g, "-")); }
  const frameSeen = new Set();
  for (const f of frames) { await tab(a, 'fr'); await a.click(`#phFrames button:text-is("${f}")`); await a.waitForTimeout(80); frameSeen.add(await px()); }
  check(frameSeen.size === frames.length, "each frame changes the picture");
  await tab(a, 'fr'); await a.click('#phFrames button:text-is("Gold card")');
  check(!/\.filter\s*=/.test(require("fs").readFileSync(path.join(__dirname, "..", "public", "photos.js"), "utf8")), "photos.js never sets ctx.filter");

  /* save to my phone: falls back to a download in desktop Chromium */
  const [dl] = await Promise.all([a.waitForEvent("download", { timeout: 8000 }).catch(() => null), a.click("#phSave")]);
  check(dl && /\.jpg$/.test(dl.suggestedFilename()), "Save to my phone gives a JPEG: " + (dl && dl.suggestedFilename()));

  /* first upload: the notice comes first, not pre-ticked */
  await a.click("#phUp");
  await a.waitForSelector("#phOk:not([hidden])");
  const lines = await a.$$eval("#phOkLines li", (l) => l.map((x) => x.textContent));
  check(lines.length <= 4 && lines.some((l) => /Children/.test(l)) && lines.some((l) => /30 days/.test(l)), "notice before the first upload, " + lines.length + " lines, mentions children and 30 days");
  check(!(await a.isChecked("#phOkTick")) && (await a.isDisabled("#phOkGo")), "notice box is not pre-ticked and the button waits for it");
  await a.waitForTimeout(500); await shot(a, "photos-notice");
  await a.check("#phOkTick"); await a.click("#phOkGo");
  await a.waitForSelector("#phEd[hidden]", { state: "attached", timeout: 10000 });
  await a.waitForFunction(() => document.querySelectorAll("#phGrid li").length === 1, null, { timeout: 8000 });
  check(true, "photo added and shows in the gallery");
  let list = (await api(a, "/api/photos")).j;
  check(list.items[0].thumb && list.items[0].mine && list.items[0].kind === "photo", "upload has a thumbnail and is marked as mine");
  const big = await a.evaluate((id) => fetch("/api/photos/" + id).then((r) => r.blob()).then((b) => createImageBitmap(b)).then((i) => [i.width, i.height]), list.items[0].id);
  check(big[0] === 1600 && big[1] === 1200, "saved photo keeps full size (under 2048): " + big);

  /* second upload: no notice again; several files queue */
  const [fc2] = await Promise.all([a.waitForEvent("filechooser"), a.click("#phPickBtn")]);
  await fc2.setFiles([path.join(FX, "photo.jpg"), path.join(FX, "clip.webm")]);
  await a.waitForSelector("#phBatch:not([hidden])");
  check(/2 picked \(1 video\)/.test(await a.textContent("#phBatchT")), "picking two files shows them together first: " + (await a.textContent("#phBatchT")));
  await a.click("#phBatchEdit");
  await a.waitForSelector("#phEd:not([hidden])");
  check(/1 more/.test(await a.textContent("#phEdN")), "picking two files queues them");
  await a.waitForFunction(() => document.getElementById("phCv").width > 0);
  await tab(a, 'fr'); await a.click('#phFrames button:text-is("Snowfall")');
  await a.click("#phUp");
  await a.waitForFunction(() => /Your video/.test(document.getElementById("phEdT").textContent), null, { timeout: 10000 });
  check(await a.isHidden("#phOk"), "no notice on later uploads");
  check(await a.isHidden("#phLooks") && /as they are/.test(await a.textContent("#phEdMsg")), "videos go up as they are, no filter");
  await shot(a, "photos-video");
  await a.click("#phUp");
  await a.waitForSelector("#phEd[hidden]", { state: "attached", timeout: 15000 });
  await a.waitForFunction(() => document.querySelectorAll("#phGrid li").length === 3, null, { timeout: 8000 });
  list = (await api(a, "/api/photos")).j;
  const vid = list.items.find((i) => i.kind === "video");
  check(!!vid, "video added to the gallery");
  check(vid && vid.thumb, "video has a thumbnail from its first frame");
  const r206 = await a.evaluate((id) => fetch("/api/photos/" + id, { headers: { Range: "bytes=0-99" } }).then((r) => [r.status, r.headers.get("content-range")]), vid.id);
  check(r206[0] === 206 && /^bytes 0-99\//.test(r206[1]), "videos answer byte ranges (needed by iPhone): " + r206);

  /* too-big video is refused on the phone */
  await a.evaluate(() => { window.__big = new File([new Uint8Array(96 * 1024 * 1024)], "big.mp4", { type: "video/mp4" }); });
  await a.evaluate(() => { const dt = new DataTransfer(); dt.items.add(window.__big); const i = document.getElementById("phPick"); i.files = dt.files; i.dispatchEvent(new Event("change")); });
  await a.waitForSelector("#phEd:not([hidden])");
  check(await a.isDisabled("#phUp") && /95 MB/.test(await a.textContent("#phEdMsg")), "a video over 95 MB is stopped with a plain message");
  await a.click("#phEdX");
  /* sent from Node, not the page: a 96 MB body through the browser would swamp the test's own pipe */
  const ck = (await a.context().cookies()).map((c) => c.name + "=" + c.value).join("; ");
  const big413 = await fetch(BASE + "/api/photos?kind=video", { method: "POST", headers: { "Content-Type": "video/mp4", Cookie: ck }, body: Buffer.alloc(96 * 1024 * 1024) }).then((r) => r.status, () => 413);
  check(big413 === 413, "server refuses a video over 95 MB: " + big413);

  await a.screenshot({ path: SHOTS ? SHOTS + "/photos-gallery.png" : "/dev/null", fullPage: false }).catch(() => {});

  /* another guest sees them, can't delete them */
  const b = await guest("Pixel 7");
  await b.goto(BASE + "/#photos");
  await b.waitForFunction(() => document.querySelectorAll("#phGrid li").length === 3, null, { timeout: 8000 });
  check(true, "another guest sees the gallery");
  await b.click("#phGrid li:first-child button");
  await b.waitForSelector("#phView:not([hidden])");
  check(await b.isHidden("#phViewDel"), "another guest gets no Delete button");
  await shot(b, "photos-viewer");
  await b.click("#phViewX");
  check((await api(b, "/api/photos/" + list.items[0].id, { method: "DELETE" })).s === 403, "server refuses another guest's delete");

  /* owner deletes their own (two taps) */
  await a.goto(BASE + "/#photos"); await a.waitForTimeout(400);
  await a.waitForFunction(() => document.querySelectorAll("#phGrid li").length === 3);
  await a.click("#phGrid li:first-child button");
  await a.waitForSelector("#phView:not([hidden])");
  await a.click("#phViewDel"); check(/Tap again/.test(await a.textContent("#phViewDel")), "delete asks for a second tap");
  await a.click("#phViewDel");
  await a.waitForFunction(() => document.querySelectorAll("#phGrid li").length === 2, null, { timeout: 8000 });
  check(true, "owner deleted their own photo");

  /* host: hosts-only view, download all, delete any, survives Wipe everything */
  const h = await (await browser.newContext({ ...devices["iPhone 13"] })).newPage(); watch(h, "host");
  await h.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await h.waitForSelector("#welcome:not([hidden])"); await h.click("#wOk");
  await h.goto(BASE + "/?h#host=" + KEY); await h.waitForSelector("#host:not([hidden])", { state: "attached", timeout: 10000 });
  await h.click('#tabs a[data-tab="host"]'); await h.waitForTimeout(300);
  await h.click("#hpTile > summary");
  await h.waitForFunction(() => /2 in the gallery/.test(document.getElementById("hpSum").textContent), null, { timeout: 8000 });
  check(true, "host tile counts the photos");
  await shot(h, "photos-host-tile");
  const [zip] = await Promise.all([h.waitForEvent("download", { timeout: 10000 }).catch(() => null), h.click("#hpZip")]);
  let zipOk = false;
  if (zip) { const fp = await zip.path(); const buf = require("fs").readFileSync(fp); zipOk = buf.readUInt32LE(0) === 0x04034b50 && buf.length > 20000; }
  check(zipOk, "Download all gives a zip of the photos and videos");
  await h.check('input[name="hpView"][value="hosts"]'); await h.waitForTimeout(600);
  const bl = (await api(b, "/api/photos")).j;
  check(bl.view === "hosts" && bl.items.length === 0, "hosts only: another guest sees none");
  check((await api(a, "/api/photos")).j.items.length === 2, "hosts only: the uploader still sees their own");
  await b.reload(); await b.waitForTimeout(800);
  check(/Only the hosts/.test(await b.textContent("#phEmpty")), "guest is told only hosts see the gallery");
  await h.check('input[name="hpView"][value="guests"]'); await h.waitForTimeout(400);
  await H(h, "/api/host/wipe", {});
  await h.waitForTimeout(500);
  check((await api(a, "/api/photos")).j.items.length === 2, "photos survive Wipe everything");
  await h.goto(BASE + "/#photos"); await h.waitForTimeout(600);
  await h.click("#phGrid li:first-child button");
  await h.waitForSelector("#phView:not([hidden])");
  check(await h.isVisible("#phViewDel"), "host gets Delete on anyone's photo");
  await h.click("#phViewDel"); await h.click("#phViewDel");
  await h.waitForFunction(() => document.querySelectorAll("#phGrid li").length === 1, null, { timeout: 8000 });
  check(true, "host deleted a guest's photo");

  /* the Drive link now says what's in it, on the Sing tab */
  await h.goto(BASE + "/#sing"); await h.waitForTimeout(300);
  check(/programme and words sheet/.test(await h.textContent("#driveLink")) && await h.isVisible("#driveLink"), "Drive link on Sing says it holds the programme and words sheet");

  check(!errs.length, "no page errors" + (errs.length ? ": " + errs.slice(0, 5).join(" | ") : ""));
  await browser.close();
  console.log(fails ? fails + " failed" : "all photo checks passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
