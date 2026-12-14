/* v60 content handling for the Encore week: Report hides a photo from other guests at once and the hosts see it to
 * check (show it again, or delete it); hosts can hide one themselves; a hidden photo can't be fetched by other guests;
 * "Save all mine" downloads only your own; a big gallery draws 60 at a time with "Show more"; the notice before the
 * first upload is four plain lines (who sees it and until when, children, when it is deleted, delete or report);
 * a phone too full to keep a copy says so in the queue.
 *   node test/content.cjs http://127.0.0.1:8099 "silent night" testhostkey123
 * It deletes every photo on that server first: use a test server. SHOTS=dir saves screens. */
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const [BASE = "http://127.0.0.1:8787", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
const FX = path.join(__dirname, "fixtures"), JPG = fs.readFileSync(path.join(FX, "photo.jpg")).toString("base64");
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
(async () => {
  const br = await chromium.launch(), errs = [];
  const shot = (p, n) => (SHOTS ? p.screenshot({ path: SHOTS + "/" + n + ".png" }) : null);
  async function guest(w, h, init, extra) {
    const ctx = await br.newContext(Object.assign({ viewport: { width: w || 390, height: h || 850 }, isMobile: true, hasTouch: true, acceptDownloads: true }, extra || {}));
    await ctx.addInitScript(() => { try { localStorage.setItem("ckc-tour", "1"); localStorage.setItem("ckc-install", "x"); localStorage.setItem("ckc-keepnote", "1"); } catch (e) {} });
    if (init) await ctx.addInitScript(init);
    const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(BASE + "/#code=" + encodeURIComponent(CODE) + (extra && extra.host ? "&host=" + KEY : ""));
    await p.waitForSelector("#welcome:not([hidden]), #view-now:not([hidden])", { timeout: 15000 });
    if (await p.isVisible("#wOk")) { await p.click("#wOk"); await p.waitForTimeout(400); }
    return { ctx, p };
  }
  const api = (p, url, opt) => p.evaluate(([u, o]) => fetch(u, o).then(async (r) => ({ s: r.status, j: await r.json().catch(() => null) })), [url, opt || {}]);
  const H = (p, url, body) => api(p, url, { method: "POST", headers: { "X-Host-Key": KEY, "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
  const list = async (p, host) => ((await api(p, "/api/photos", host ? { headers: { "X-Host-Key": KEY } } : {})).j || {}).items || [];
  const upload = (p, n) => p.evaluate(async ([n, b64]) => {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); let ok = 0;
    for (let i = 0; i < n; i++) { const r = await fetch("/api/photos?kind=photo", { method: "POST", headers: { "Content-Type": "image/jpeg", "X-Upload-Id": "c" + i + "-" + Math.random().toString(36).slice(2, 8) }, body: bin }); if (r.ok) ok++; }
    return ok;
  }, [n, JPG]);
  const photosTab = async (p) => { await p.click('#tabs a[data-tab="more"]'); await p.click('.segs[data-for="more"] button[data-seg="photos"]'); await p.waitForTimeout(1200); };

  const { p: a } = await guest();
  for (const it of await list(a, true)) await api(a, "/api/photos/" + it.id, { method: "DELETE", headers: { "X-Host-Key": KEY } });
  await H(a, "/api/host/photos/cfg", { view: "guests" });
  check((await upload(a, 65)) === 65, "a guest adds 65 photos");

  /* a big gallery: 60 at a time */
  const { p: b } = await guest(360, 640);
  await photosTab(b);
  check((await b.$$("#phGrid li")).length === 60 && /Show 5 more/.test(await b.textContent("#phMore")), "the gallery draws 60 at first, with Show more: " + (await b.textContent("#phMore")));
  await b.click("#phMore"); await b.waitForTimeout(300);
  check((await b.$$("#phGrid li")).length === 65 && await b.isHidden("#phMore"), "Show more draws the rest");
  check(await b.isHidden("#phMineBox"), "no Save all mine for a guest with nothing added");

  /* Report: hidden from other guests at once */
  await b.click("#phGrid .ph"); await b.waitForSelector("#phView:not([hidden])");
  check(await b.isVisible("#phViewRep") && (await b.textContent("#phViewRep")).trim() === "Report it", "another guest's photo has Report it");
  await shot(b, "content-viewer-360");
  const first = (await list(b))[0].id;
  await b.click("#phViewRep");
  check(/Tap again/.test(await b.textContent("#phViewRep")), "Report asks for a second tap");
  await b.click("#phViewRep"); await b.waitForTimeout(900);
  check(await b.isHidden("#phView") && !(await list(b)).some((it) => it.id === first), "after the second tap it's gone from that guest's gallery");
  const forA = (await list(a)).find((it) => it.id === first);
  check(forA && forA.hidden, "the guest who added it still sees it, marked hidden");
  const { p: c } = await guest(); // a third guest
  check(!(await list(c)).some((it) => it.id === first), "a third guest doesn't see it either");
  check((await api(c, "/api/photos/" + first, { cache: "no-store" })).s === 403 && (await api(c, "/api/photos/" + first + "/thumb", { cache: "no-store" })).s === 403, "and can't open the file or its thumbnail");
  check((await api(a, "/api/photos/" + first + "/report", { method: "POST" })).s === 400, "you can't report your own (delete it instead)");

  /* the hosts: what to check */
  const { p: h } = await guest(390, 850, null, { host: true });
  const hl = (await list(h, true)).find((it) => it.id === first);
  check(hl && hl.hidden && hl.reports === 1, "the hosts see it, reported once");
  await h.evaluate(() => { location.hash = "#host"; }); await h.waitForTimeout(800);
  await h.click("#hpTile summary"); await h.waitForTimeout(1200);
  check(/1 to check/.test(await h.textContent("#hpSum")) && (await h.$$("#hpRep li")).length === 1, "the Photos tile says 1 to check and lists it: " + (await h.textContent("#hpSum")));
  await shot(h, "content-host-390");
  await h.click("#hpRep li button.alt"); await h.waitForTimeout(1200);
  check((await list(c)).some((it) => it.id === first) && (await h.$$("#hpRep li")).length === 0, "Show it again: guests see it, and the list is empty");
  check((await H(h, "/api/host/photos/hide", { id: first, hide: true })).s === 200 && !(await list(c)).some((it) => it.id === first), "a host can hide one");
  await H(h, "/api/host/photos/hide", { id: first, hide: false });

  /* save all mine */
  await photosTab(a);
  check(await a.isVisible("#phMineBox") && /65 photos and videos/.test(await a.textContent("#phMineNote")) && /Save them before/.test(await a.textContent("#phMineNote")), "Save all mine for the guest who added them: " + (await a.textContent("#phMineNote")));
  const [dl] = await Promise.all([a.waitForEvent("download"), a.click("#phMine")]);
  const zf = await dl.path(), zb = fs.readFileSync(zf);
  let entries = 0; for (let i = 0; i < zb.length - 4; i++) if (zb[i] === 0x50 && zb[i + 1] === 0x4b && zb[i + 2] === 3 && zb[i + 3] === 4) entries++;
  check(entries === 65 && dl.suggestedFilename() === "my-carols-photos.zip", "the zip has their 65 and nothing else: " + entries + " " + dl.suggestedFilename());
  await upload(c, 1);
  const cl = await api(c, "/api/photos/mylink", { method: "POST" });
  const cz = await c.evaluate((u) => fetch(u).then((r) => r.arrayBuffer()).then((b) => { const u8 = new Uint8Array(b); let n = 0; for (let i = 0; i < u8.length - 4; i++) if (u8[i] === 0x50 && u8[i + 1] === 0x4b && u8[i + 2] === 3 && u8[i + 3] === 4) n++; return n; }), cl.j.url);
  check(cz === 1, "another guest's own zip has only their one");
  check((await a.evaluate((u) => fetch(u).then((r) => r.status), cl.j.url)) === 403, "and that link doesn't work for anyone else");

  /* the notice before the first upload: four plain lines */
  const { p: d } = await guest(360, 640);
  await photosTab(d);
  const [fc] = await Promise.all([d.waitForEvent("filechooser"), d.click("#phPickBtn")]);
  await fc.setFiles([path.join(FX, "photo.jpg"), path.join(FX, "face.jpg")]);
  await d.waitForSelector("#phBatch:not([hidden])"); await d.click("#phBatchAll");
  await d.waitForSelector("#phOk:not([hidden])"); await d.waitForTimeout(600);
  const lines = await d.$$eval("#phOkLines li", (L) => L.map((l) => l.textContent));
  check(lines.length === 4 && /until/.test(lines[0]) && /Children/.test(lines[1]) && /deleted 30 days after/.test(lines[2]) && /Report/.test(lines[3]), "four plain lines: " + lines.join(" | "));
  await shot(d, "content-consent-360");
  await d.click("#phOkNo");
  check(/until .*then only the hosts\. Everything is deleted 30 days after it’s added\./.test(await d.textContent("#phKeep")), "the gallery line says who sees it, until when, and when it's deleted: " + (await d.textContent("#phKeep")));

  /* a phone too full to keep a copy */
  const { ctx: ectx, p: e } = await guest(390, 850, () => { try { Object.defineProperty(window, "indexedDB", { value: { open() { throw new Error("QuotaExceededError"); } } }); } catch (x) {} });
  await e.evaluate(() => localStorage.setItem("ckc-photo-ok", "1"));
  await photosTab(e);
  const [fe] = await Promise.all([e.waitForEvent("filechooser"), e.click("#phPickBtn")]);
  await fe.setFiles([path.join(FX, "photo.jpg"), path.join(FX, "face.jpg")]);
  await e.waitForSelector("#phBatch:not([hidden])");
  await ectx.setOffline(true);
  await e.click("#phBatchAll"); await e.waitForTimeout(1500);
  check(/too full to keep a copy/.test(await e.textContent("#phQ")), "the queue says to keep the page open when the phone can't keep a copy");
  await shot(e, "content-queue-full-390");
  await ectx.setOffline(false); await e.waitForTimeout(3000);

  for (const it of await list(a, true)) await api(a, "/api/photos/" + it.id, { method: "DELETE", headers: { "X-Host-Key": KEY } });
  check(!errs.length, "no page errors" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));
  await br.close();
  console.log(fails ? fails + " content check(s) FAILED" : "All content checks passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
