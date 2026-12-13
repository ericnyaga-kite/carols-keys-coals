/* v55 guest upload rework: several at once ("Add all as they are"), the queue (two at a time, tries again, keeps
 * going after a lost signal or a reload), the full-screen editor (crop, turn, undo, colour thumbnails, 48px tools),
 * full-size photos without location details, videos up to 95 MB, and "Add from a link" (the hosts approve it).
 *   node test/upload.cjs http://127.0.0.1:8099 "silent night" testhostkey123
 * SHOTS=dir saves screens at 390, 360 and 320 px wide. */
const { chromium, devices } = require("playwright");
const path = require("path");
const [BASE = "http://127.0.0.1:8787", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
const FX = path.join(__dirname, "fixtures");
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch();
  const errs = [];
  const watch = (p, tag) => {
    p.on("pageerror", (e) => errs.push(tag + ": " + e.message));
    p.on("console", (m) => { if (m.type() === "error" && !/40[013459]|41[05]|429|50[03]|ERR_INTERNET_DISCONNECTED|ERR_FAILED|vibrate|Failed to load resource/.test(m.text())) errs.push(tag + ": " + m.text()); });
  };
  const shot = (p, name) => (SHOTS ? p.screenshot({ path: SHOTS + "/" + name + ".png" }) : null);
  async function guest(opts) {
    const ctx = await browser.newContext(Object.assign({ ...devices["iPhone 13"] }, opts || {}));
    const p = await ctx.newPage(); watch(p, "guest");
    await p.goto(BASE + "/#code=" + encodeURIComponent(CODE));
    await p.waitForSelector("#welcome:not([hidden])", { timeout: 10000 });
    await p.click("#wOk");
    return p;
  }
  const api = (p, url, opt) => p.evaluate(([u, o]) => fetch(u, o).then(async (r) => ({ s: r.status, j: await r.json().catch(() => null) })), [url, opt || {}]);
  const H = (p, url, body) => api(p, url, { method: "POST", headers: { "X-Host-Key": KEY, "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
  const clean = async (p) => {
    for (const it of ((await api(p, "/api/photos", { headers: { "X-Host-Key": KEY } })).j.items || [])) await api(p, "/api/photos/" + it.id, { method: "DELETE", headers: { "X-Host-Key": KEY } });
    for (const l of ((await api(p, "/api/photos", { headers: { "X-Host-Key": KEY } })).j.links || [])) await H(p, "/api/host/photos/links", { id: l.id, ok: false });
  };
  const pick = async (p, files) => { const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.click("#phPickBtn")]); await fc.setFiles(files); };
  const sum = (p) => p.textContent("#phQSum");
  const count = async (p) => ((await api(p, "/api/photos")).j.items || []).length;

  const a = await guest({ viewport: { width: 390, height: 844 } });
  await H(a, "/api/host/photos/cfg", { view: "guests" });
  await clean(a);
  await a.goto(BASE + "/#photos"); await a.waitForTimeout(400);

  /* 1. several at once: the sheet, then "Add all as they are" */
  await pick(a, [path.join(FX, "gps.jpg"), path.join(FX, "photo.jpg"), path.join(FX, "clip.webm")]);
  await a.waitForSelector("#phBatch:not([hidden])");
  check(/3 picked \(1 video\)/.test(await a.textContent("#phBatchT")), "three picked: one sheet with all of them: " + (await a.textContent("#phBatchT")));
  check((await a.$$("#phBatchGrid li")).length === 3, "the sheet shows a tile for each");
  check(/location details taken off/.test(await a.textContent("#phBatchNote")), "the sheet says location details come off");
  const bh = await a.$eval("#phBatchAll", (e) => e.getBoundingClientRect().height);
  check(bh >= 48, "Add all is at least 48px tall: " + bh);
  await a.waitForTimeout(300); await shot(a, "batch-390");
  await a.click("#phBatchAll");
  await a.waitForSelector("#phOk:not([hidden])"); await a.check("#phOkTick"); await a.click("#phOkGo");
  await a.waitForSelector("#phQ:not([hidden])");
  await a.waitForFunction(() => /All 3 added/.test(document.getElementById("phQSum").textContent), null, { timeout: 20000 }).catch(() => {});
  check(/All 3 added/.test(await sum(a)), "queue summary: " + (await sum(a)));
  await shot(a, "queue-done-390");
  const list = (await api(a, "/api/photos")).j.items;
  check(list.length === 3 && list.every((i) => i.thumb), "all three in the gallery, each with a thumbnail");
  const gps = list.filter((i) => i.kind === "photo").sort((x, y) => y.size - x.size)[0];
  const info = await a.evaluate((id) => fetch("/api/photos/" + id).then((r) => r.arrayBuffer()).then(async (b) => { const u = new Uint8Array(b), s = new TextDecoder("latin1").decode(u.slice(0, 4096)); const bm = await createImageBitmap(new Blob([b])); return { exif: s.includes("Exif") || s.includes("TestCam"), w: bm.width, h: bm.height }; }), gps.id);
  check(!info.exif, "the photo went up without its EXIF (location details)");
  check(info.w === 2400 && info.h === 1800, "and at full size (2400x1800, under 4096): " + info.w + "x" + info.h);
  await a.waitForFunction(() => document.querySelectorAll("#phGrid li").length === 3, null, { timeout: 8000 }).catch(() => {});
  check((await a.$$("#phGrid li")).length === 3, "the gallery on the phone shows them without a reload");

  /* 2. the same upload id twice is one photo (a retry after a lost answer) */
  const twice = await a.evaluate(async () => {
    const b = new Blob([new Uint8Array(2000).fill(7)], { type: "image/jpeg" });
    const go = () => fetch("/api/photos?kind=photo", { method: "POST", headers: { "Content-Type": "image/jpeg", "X-Upload-Id": "test-same-1" }, body: b }).then((r) => r.json());
    const x = await go(), y = await go(); return [x.id, y.id, !!y.again];
  });
  check(twice[0] && twice[0] === twice[1] && twice[2], "sending the same upload again returns the first copy, not a second one");
  await api(a, "/api/photos/" + twice[0], { method: "DELETE" });

  /* 3. a server hiccup: tries again by itself, with a gap */
  let hits = 0;
  await a.route("**/api/photos?kind=photo", (r) => { hits++; if (hits <= 2) r.fulfill({ status: 503, contentType: "application/json", body: '{"error":"busy"}' }); else r.continue(); });
  await pick(a, [path.join(FX, "photo.jpg"), path.join(FX, "face.jpg")]);
  await a.waitForSelector("#phBatch:not([hidden])"); await a.click("#phBatchAll");
  await a.waitForFunction(() => /Trying again in/.test(document.getElementById("phQList").textContent), null, { timeout: 8000 }).catch(() => {});
  check(/Trying again in \d+ s/.test(await a.textContent("#phQList")), "a 503 shows 'Trying again in N s' on that photo");
  check(await a.isVisible("#phQRetry"), "and a 'Try all again' button");
  await a.waitForFunction(() => /All 2 added/.test(document.getElementById("phQSum").textContent), null, { timeout: 20000 }).catch(() => {});
  check(/All 2 added/.test(await sum(a)) && hits >= 4, "it got through on its own after the hiccup (" + hits + " sends): " + (await sum(a)));
  await a.unroute("**/api/photos?kind=photo");

  /* 4. a refusal that won't change (wrong format): says why, Remove but no Try again */
  await a.route("**/api/photos?kind=photo", (r) => r.fulfill({ status: 415, contentType: "application/json", body: '{"error":"That picture format can’t be added."}' }));
  await a.click("#phQClear").catch(() => {});
  await pick(a, [path.join(FX, "photo.jpg"), path.join(FX, "face.jpg")]);
  await a.waitForSelector("#phBatch:not([hidden])"); await a.click("#phBatchAll");
  await a.waitForFunction(() => /2 need you/.test(document.getElementById("phQSum").textContent), null, { timeout: 10000 }).catch(() => {});
  check(/0 of 2 added, 2 need you/.test(await sum(a)), "refused ones are counted: " + (await sum(a)));
  check(/format can’t be added/.test(await a.textContent("#phQList")), "each says why");
  const fb = await a.$$eval("#phQList li", (L) => L.map((li) => [li.querySelector(".qretry").hidden, li.querySelector(".qrm").hidden]));
  check(fb.every((x) => x[0] && !x[1]), "Remove, and no Try again, for a refusal that won't change");
  await a.unroute("**/api/photos?kind=photo");
  for (const b of await a.$$("#phQList .qrm")) await b.click();
  check(await a.isHidden("#phQ"), "removing them all hides the queue");

  /* 5. no signal: waits, keeps them through a reload, and finishes when the signal is back */
  const before = await count(a);
  await a.context().setOffline(true);
  await pick(a, [path.join(FX, "photo.jpg"), path.join(FX, "face.jpg")]);
  await a.waitForSelector("#phBatch:not([hidden])"); await a.click("#phBatchAll");
  await a.waitForFunction(() => /2 waiting for signal/.test(document.getElementById("phQSum").textContent), null, { timeout: 10000 }).catch(() => {});
  check(/0 of 2 added, 2 waiting for signal/.test(await sum(a)), "offline: " + (await sum(a)));
  check(/Waiting for signal/.test(await a.textContent("#phQList")), "each one says Waiting for signal");
  await shot(a, "queue-offline-390");
  await a.waitForTimeout(600);
  const kept = await a.evaluate(() => new Promise((res) => { const r = indexedDB.open("ckc-uploads", 1); r.onsuccess = () => { const q = r.result.transaction("q").objectStore("q").getAll(); q.onsuccess = () => res(q.result.length); }; r.onerror = () => res(-1); }));
  check(kept === 2, "both are kept on the phone (IndexedDB): " + kept);
  const ctx = a.context();
  await a.close();
  await ctx.setOffline(false);
  const a2 = await ctx.newPage(); watch(a2, "guest-reload");
  await a2.goto(BASE + "/#photos");
  await a2.waitForFunction(() => /All 2 added/.test((document.getElementById("phQSum") || {}).textContent || ""), null, { timeout: 20000 }).catch(() => {});
  check(/All 2 added/.test(await sum(a2)), "after a reload with signal back, it picks up and finishes: " + (await sum(a2)));
  check((await count(a2)) === before + 2, "two more in the gallery, no doubles");

  /* 6. a video over 95 MB in the batch: flagged on the sheet, the rest still go */
  await a2.evaluate(() => { window.__big = new File([new Uint8Array(96 * 1024 * 1024)], "long.mp4", { type: "video/mp4" }); });
  await a2.evaluate(async () => { const b = await fetch("/art/garland-t.png").then((r) => r.blob()); const dt = new DataTransfer(); dt.items.add(window.__big); dt.items.add(new File([b], "g.png", { type: "image/png" })); const i = document.getElementById("phPick"); i.files = dt.files; i.dispatchEvent(new Event("change")); });
  await a2.waitForSelector("#phBatch:not([hidden])");
  check(/over 95 MB/.test(await a2.textContent("#phBatchNote")) && (await a2.$$("#phBatchGrid li.big")).length === 1, "the sheet flags the long video and says how to fix it");
  await a2.click("#phBatchAll");
  await a2.waitForFunction(() => /1 of 2 added, 1 needs you/.test(document.getElementById("phQSum").textContent), null, { timeout: 15000 }).catch(() => {});
  check(/1 of 2 added, 1 needs you/.test(await sum(a2)), "the photo goes, the video waits for you: " + (await sum(a2)));
  check(/95 MB.*Trim it on your phone/.test(await a2.textContent("#phQList")), "with a plain message");
  for (const b of await a2.$$("#phQList .qrm:not([hidden])")) await b.click();
  await a2.click("#phQClear").catch(() => {});

  /* 7. the editor: crop, turn, pan, undo, colour thumbnails, every tool 48px */
  for (const w of [390, 360, 320]) {
    await a2.setViewportSize({ width: w, height: w === 320 ? 568 : 780 });
    const [fc] = await Promise.all([a2.waitForEvent("filechooser"), a2.click("#phCamBtn")]);
    await fc.setFiles(path.join(FX, "photo.jpg"));
    await a2.waitForSelector("#phEd:not([hidden])");
    await a2.waitForFunction(() => document.getElementById("phCv").width > 0);
    await a2.waitForTimeout(250);
    const small = await a2.$$eval("#phTabs button, #phFilters button, #phSave, #phUp, #phSkip", (L) => L.filter((b) => b.offsetParent && b.getBoundingClientRect().height < 47.5).map((b) => b.textContent.trim() + ":" + b.getBoundingClientRect().height));
    check(!small.length, w + "px: every editor tool is at least 48px tall " + small.join(", "));
    const reach = await a2.$eval("#phUp", (e) => { const r = e.getBoundingClientRect(); return r.bottom <= innerHeight + 1 || document.querySelector(".phctl").scrollHeight > document.querySelector(".phctl").clientHeight; });
    check(reach, w + "px: Add to the gallery is on screen (or the sheet scrolls to it)");
    const canv = await a2.$$eval("#phFilters canvas", (L) => L.map((c) => c.getBoundingClientRect().width));
    check(canv.length === 12 && canv.every((x) => x >= 64), w + "px: 12 colour buttons, each with a 64px picture of the photo");
    if (w === 390) {
      const filled = await a2.$eval("#phFilters button:nth-child(6) canvas", (c) => { const d = c.getContext("2d").getImageData(30, 30, 1, 1).data; return d[0] === d[1] && d[1] === d[2] && d[0] > 0; });
      check(filled, "the Silent night thumbnail is the photo in grey");
    }
    await shot(a2, "editor-colour-" + w);
    await a2.click('#phTabs button[data-g="cr"]');
    const dim = () => a2.evaluate(() => [document.getElementById("phCv").width, document.getElementById("phCv").height]);
    const d0 = await dim();
    await a2.click('#phCrop button[data-ar="1"]'); await a2.waitForTimeout(80);
    const d1 = await dim();
    check(d1[0] === d1[1] && d1[0] >= Math.min(d0[0], d0[1]), w + "px: Square crops it square: " + d0 + " -> " + d1);
    if (w === 390) {
      await a2.click('#phCrop button[data-ar="0"]'); await a2.waitForTimeout(60);
      await a2.click('#phCrop button[data-rot]'); await a2.waitForTimeout(80);
      const d2 = await dim();
      check(d2[0] === d0[1] && d2[1] === d0[0], "Turn swaps width and height: " + d2);
      await a2.click('#phCrop button[data-ar="0.8"]'); await a2.waitForTimeout(60);
      const box = await a2.$eval("#phCv", (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
      /* zoom in, then drag: the crop moves */
      await a2.evaluate(() => window.ckcPhotos && 0);
      const c0 = await a2.evaluate(() => window.ckcPhotos.crop());
      const cdp = await a2.context().newCDPSession(a2);
      const t = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts });
      const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
      await t("touchStart", [{ x: cx - 30, y: cy, id: 1 }, { x: cx + 30, y: cy, id: 2 }]);
      for (let i = 1; i <= 6; i++) await t("touchMove", [{ x: cx - 30 - i * 12, y: cy, id: 1 }, { x: cx + 30 + i * 12, y: cy, id: 2 }]);
      await t("touchEnd", []);
      await a2.waitForTimeout(100);
      const c1 = await a2.evaluate(() => window.ckcPhotos.crop());
      check(c1.z > 1.5, "pinch zooms the crop: " + c1.z.toFixed(2));
      await t("touchStart", [{ x: cx, y: cy, id: 1 }]);
      for (let i = 1; i <= 6; i++) await t("touchMove", [{ x: cx + i * 10, y: cy, id: 1 }]);
      await t("touchEnd", []);
      await a2.waitForTimeout(100);
      const c2 = await a2.evaluate(() => window.ckcPhotos.crop());
      check(c2.cx < c1.cx, "dragging right moves the picture right: " + c1.cx.toFixed(3) + " -> " + c2.cx.toFixed(3));
      await shot(a2, "editor-crop-390");
      await a2.click("#phUndo"); await a2.waitForTimeout(60);
      const c3 = await a2.evaluate(() => window.ckcPhotos.crop());
      check(Math.abs(c3.cx - c1.cx) < 1e-6 && Math.abs(c3.z - c1.z) < 1e-6, "Undo takes back the drag");
      await a2.click('#phTabs button[data-g="f"]'); await a2.click('#phFilters button:text-is("Frosty")');
      await a2.click("#phUndo");
      check((await a2.getAttribute('#phFilters button:text-is("Original")', "aria-pressed")) === "true", "Undo takes back a colour");
      let n = 0; while (!(await a2.isDisabled("#phUndo")) && n++ < 20) await a2.click("#phUndo");
      const d4 = await dim();
      check(d4[0] === d0[0] && d4[1] === d0[1] && n >= 3, "Undo all the way gets back the photo as it was: " + d4);
      /* the finished photo keeps the crop, at full size */
      await a2.click('#phTabs button[data-g="cr"]'); await a2.click('#phCrop button[data-ar="1"]');
      const cnt = await count(a2);
      await a2.click("#phUp");
      await a2.waitForSelector("#phEd[hidden]", { state: "attached", timeout: 10000 });
      await a2.waitForFunction((c) => fetch("/api/photos").then((r) => r.json()).then((j) => j.items.length > c), cnt, { timeout: 10000, polling: 500 }).catch(() => {});
      const newest = (await api(a2, "/api/photos")).j.items[0];
      const sz = await a2.evaluate((id) => fetch("/api/photos/" + id).then((r) => r.blob()).then(createImageBitmap).then((b) => [b.width, b.height]), newest.id);
      check(sz[0] === 1200 && sz[1] === 1200, "the editor's square photo goes up full size, 1200x1200: " + sz);
    } else {
      await a2.click("#phEdX");
    }
  }

  /* 8. add from a link: checked by the hosts first, opens outside, nothing fetched */
  await a2.setViewportSize({ width: 390, height: 844 });
  await a2.click("#phLink summary");
  await a2.fill("#phLinkUrl", "http://example.com/x"); await a2.click("#phLinkGo");
  check(/https/.test(await a2.textContent("#phLinkMsg")), "a plain http link is refused with a hint");
  check((await api(a2, "/api/photos/links", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: "javascript:alert(1)" }) })).s === 400, "the server refuses anything but https");
  await a2.fill("#phLinkUrl", "https://photos.app.goo.gl/AbCdEf123"); await a2.fill("#phLinkNote", "The whole carol sing-along"); await a2.click("#phLinkGo");
  await a2.waitForFunction(() => /hosts have checked/.test(document.getElementById("phLinkMsg").textContent), null, { timeout: 5000 }).catch(() => {});
  check(/hosts have checked/.test(await a2.textContent("#phLinkMsg")), "the guest is told it shows once the hosts check it");
  await a2.waitForSelector("#phLinks li.wait", { timeout: 5000 }).catch(() => {});
  check(/waiting for the hosts/.test(await a2.textContent("#phLinks")), "the guest sees their own link card, marked waiting");
  await a2.evaluate(() => document.getElementById("phLinks").scrollIntoView({ block: "center" }));
  await shot(a2, "link-waiting-390");
  const b = await guest({ ...devices["Pixel 7"] });
  await b.goto(BASE + "/#photos"); await b.waitForTimeout(800);
  check(await b.isHidden("#phLinks") || !/carol sing-along/.test(await b.textContent("#phLinks")), "another guest doesn't see it before the hosts approve");
  const L = (await api(b, "/api/photos", { headers: { "X-Host-Key": KEY } })).j.links;
  check(L.length === 1 && !L[0].ok && L[0].site === "photos.app.goo.gl", "the hosts see it waiting, with the site name");
  check((await H(b, "/api/host/photos/links", { id: L[0].id, ok: true })).s === 200, "a host approves it");
  await b.evaluate(() => window.ckcPhotos.refresh()); await b.waitForTimeout(400);
  const rel = await b.$eval("#phLinks a", (x) => [x.rel, x.target, x.href]).catch(() => null);
  check(rel && /noopener/.test(rel[0]) && /noreferrer/.test(rel[0]) && rel[1] === "_blank" && /goo\.gl/.test(rel[2]), "once approved everyone sees the card; it opens outside, with no referrer");
  check(!(await b.$("#phLinks button")), "another guest can't remove it");
  check((await api(b, "/api/photos/links/" + L[0].id, { method: "DELETE" })).s === 403, "and the server refuses if they try");
  /* hosts: the waiting list in the Photos tile */
  await a2.evaluate((k) => localStorage.setItem("ckc-host", k), KEY);
  await a2.evaluate(() => window.ckcPhotos.refresh()); await a2.waitForTimeout(400);
  check((await a2.$$("#hpLinks li")).length === 1, "the host Photos sheet lists guests' links");
  await a2.evaluate(() => localStorage.removeItem("ckc-host"));
  check((await api(a2, "/api/photos/links/" + L[0].id, { method: "DELETE" })).s === 200, "the guest who added it can remove it");

  /* 9. smaller widths: the queue and the sheet fit */
  for (const w of [360, 320]) {
    await a2.setViewportSize({ width: w, height: w === 320 ? 568 : 780 });
    await a2.context().setOffline(true);
    await pick(a2, [path.join(FX, "photo.jpg"), path.join(FX, "face.jpg"), path.join(FX, "clip.webm")]);
    await a2.waitForSelector("#phBatch:not([hidden])"); await a2.waitForTimeout(250);
    const over = await a2.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    check(!over, w + "px: nothing runs off the side");
    await shot(a2, "batch-" + w);
    await a2.click("#phBatchAll");
    await a2.waitForFunction(() => /waiting for signal/.test(document.getElementById("phQSum").textContent), null, { timeout: 10000 }).catch(() => {});
    await a2.evaluate(() => document.getElementById("phQ").scrollIntoView({ block: "center" }));
    const qover = await a2.$$eval("#phQList li", (L) => L.some((li) => li.scrollWidth > li.clientWidth + 1));
    check(!qover, w + "px: queue rows fit");
    await shot(a2, "queue-offline-" + w);
    await a2.context().setOffline(false);
    await a2.waitForFunction(() => /All 3 added/.test(document.getElementById("phQSum").textContent), null, { timeout: 20000 }).catch(() => {});
    check(/All 3 added/.test(await sum(a2)), w + "px: back online, all three finish: " + (await sum(a2)));
    await a2.click("#phQClear").catch(() => {});
  }

  await clean(a2);
  check(!errs.length, "no page errors" + (errs.length ? ": " + errs.slice(0, 4).join(" | ") : ""));
  await browser.close();
  console.log(fails ? fails + " upload check(s) FAILED" : "all upload checks passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
