/* Photo browser: a square grid, and a light full-screen viewer: swipe between photos, double-tap or pinch to zoom,
 * pull down to close, arrow keys, next photo preloaded. Access, download and delete rules stay as they were.
 *   node test/browse.cjs http://127.0.0.1:8099 "silent night" testhostkey123 */
const { chromium, devices } = require("playwright");
const path = require("path");
const [BASE = "http://127.0.0.1:8787", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
const FX = path.join(__dirname, "fixtures");
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
(async () => {
  const br = await chromium.launch(), errs = [];
  const ctx = await br.newContext({ ...devices["iPhone 13"] });
  await ctx.addInitScript(() => { try { localStorage.setItem("ckc-tour", "1"); localStorage.setItem("ckc-photo-ok", "1"); } catch (e) {} });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  const api = (url, opt) => p.evaluate(([u, o]) => fetch(u, o).then(async (r) => ({ s: r.status, j: await r.json().catch(() => null) })), [url, opt || {}]);
  await p.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await p.waitForSelector("#welcome:not([hidden])"); await p.click("#wOk"); await p.waitForTimeout(500);
  for (const it of ((await api("/api/photos", { headers: { "X-Host-Key": KEY } })).j.items || [])) await api("/api/photos/" + it.id, { method: "DELETE", headers: { "X-Host-Key": KEY } });
  await p.goto(BASE + "/#photos"); await p.waitForTimeout(600);
  for (const f of ["photo.jpg", "face.jpg", "photo.jpg", "face.jpg"]) {
    const n0 = await p.$$eval("#phGrid li", (l) => l.length);
    const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.click("#phPickBtn")]);
    await fc.setFiles(path.join(FX, f)); await p.waitForSelector("#phEd:not([hidden])"); await p.waitForFunction(() => document.getElementById("phCv").width > 0);
    await p.click("#phUp"); await p.waitForTimeout(300); if (await p.isVisible("#phOk")) { await p.check("#phOkTick"); await p.click("#phOkGo"); }
    await p.waitForSelector("#phEd[hidden]", { state: "attached", timeout: 15000 }).catch(async (e) => { console.log("  dbg", await p.textContent("#phEdMsg").catch(() => "?"), await p.isVisible("#phOk")); throw e; });
    await p.waitForFunction((n) => document.querySelectorAll("#phGrid li").length === n + 1, n0, { timeout: 10000 });
  }
  check(true, "four photos uploaded");

  /* the grid */
  await p.waitForTimeout(800);
  const g = await p.evaluate(() => { const bs = [...document.querySelectorAll("#phGrid .ph")].map((b) => b.getBoundingClientRect()); const cs = getComputedStyle(document.getElementById("phGrid")); return { n: cs.gridTemplateColumns.split(" ").length, sq: bs.every((r) => Math.abs(r.width - r.height) < 1.5), gap: cs.columnGap, lazy: [...document.querySelectorAll("#phGrid img")].every((i) => i.loading === "lazy"), thumbs: [...document.querySelectorAll("#phGrid img")].every((i) => /\/thumb$/.test(i.src)) }; });
  check(g.n === 3 && g.sq && g.gap === "2px", "square thumbnails, 3 across, 2px apart: " + JSON.stringify(g));
  check(g.lazy && g.thumbs, "thumbnails are small and load lazily");
  if (SHOTS) { await p.locator("#phGal").scrollIntoViewIfNeeded(); await p.screenshot({ path: SHOTS + "/browse-grid.png" }); }

  /* open, light theme, counter, preload */
  await p.click("#phGrid li:first-child button"); await p.waitForSelector("#phView:not([hidden])"); await p.waitForTimeout(400);
  const bg = await p.$eval("#phView", (v) => getComputedStyle(v).backgroundColor);
  check(bg === "rgb(246, 245, 241)", "the viewer is light: " + bg);
  check(/^1 of 4 · /.test(await p.textContent("#phViewN")), "it says 1 of 4 with the time: " + await p.textContent("#phViewN"));
  const t1 = await p.textContent("#phViewT"); check(t1.length > 2 && !/@/.test(t1), "caption is the uploader's nickname: " + t1);
  const pre = await p.evaluate(() => performance.getEntriesByType("resource").filter((e) => /\/api\/photos\/[^/]+$/.test(e.name)).length);
  check(pre >= 2, "the next photo is preloaded (" + pre + " full-size requests)");
  if (SHOTS) await p.screenshot({ path: SHOTS + "/browse-viewer.png" });

  const drag = (pts, steps = 8) => p.evaluate(([pts, steps]) => new Promise((res) => {
    const st = document.getElementById("phViewBody"), ids = pts.map((_, i) => 11 + i);
    const ev = (type, i, x, y) => st.dispatchEvent(new PointerEvent(type, { pointerId: ids[i], clientX: x, clientY: y, bubbles: true, pointerType: "touch", isPrimary: i === 0 }));
    pts.forEach((q, i) => ev("pointerdown", i, q[0], q[1]));
    let k = 0; const tick = () => { k++; pts.forEach((q, i) => ev("pointermove", i, q[0] + (q[2] - q[0]) * k / steps, q[1] + (q[3] - q[1]) * k / steps)); if (k < steps) requestAnimationFrame(tick); else { pts.forEach((q, i) => ev("pointerup", i, q[2], q[3])); setTimeout(res, 450); } };
    requestAnimationFrame(tick);
  }), [pts, steps]);
  const scale = () => p.evaluate(() => { const s = document.querySelector("#phViewBody .pvslide"); const m = s && /scale\(([\d.]+)\)/.exec(s.style.transform); return m ? +m[1] : 1; });
  const tap = (x, y) => p.evaluate(([x, y]) => { const st = document.getElementById("phViewBody"); ["pointerdown", "pointerup"].forEach((t) => st.dispatchEvent(new PointerEvent(t, { pointerId: 7, clientX: x, clientY: y, bubbles: true, pointerType: "touch", isPrimary: true }))); }, [x, y]);

  await drag([[320, 400, 60, 410]]); check(/^2 of 4/.test(await p.textContent("#phViewN")), "swipe left: the next photo");
  await drag([[60, 400, 330, 395]]); check(/^1 of 4/.test(await p.textContent("#phViewN")), "swipe right: back again");
  await drag([[60, 400, 330, 395]]); check(/^1 of 4/.test(await p.textContent("#phViewN")) && await p.isVisible("#phView"), "swipe right on the first photo: it springs back and stays");
  await p.keyboard.press("ArrowRight"); await p.waitForTimeout(450); check(/^2 of 4/.test(await p.textContent("#phViewN")), "arrow keys move too");
  await p.keyboard.press("ArrowLeft"); await p.waitForTimeout(450);

  await tap(195, 400); await p.waitForTimeout(120); await tap(195, 400); await p.waitForTimeout(400);
  check(await scale() > 2, "double-tap zooms in: x" + await scale());
  await drag([[195, 400, 120, 330]]); check(/^1 of 4/.test(await p.textContent("#phViewN")), "a drag while zoomed pans instead of changing photo");
  await tap(195, 400); await p.waitForTimeout(120); await tap(195, 400); await p.waitForTimeout(400);
  check(await scale() === 1, "double-tap again zooms back out");
  await drag([[170, 400, 120, 400], [220, 400, 290, 400]]); check(await scale() > 1.5, "pinch zooms: x" + (await scale()).toFixed(2));
  if (SHOTS) await p.screenshot({ path: SHOTS + "/browse-zoom.png" });
  await drag([[150, 400, 210, 400], [260, 400, 200, 400]]); check(await scale() === 1, "pinch in goes back to fit");

  await drag([[195, 300, 200, 560]], 10); await p.waitForTimeout(300);
  check(await p.isHidden("#phView"), "pull down closes the viewer");

  /* rules unchanged */
  await p.click("#phGrid li:first-child button"); await p.waitForSelector("#phView:not([hidden])");
  check(await p.isVisible("#phViewDel") && await p.isVisible("#phViewSave"), "Save and Delete are still there for your own photo");
  const href = await p.getAttribute("#phViewSave", "href"); check(/^\/api\/photos\/[^/]+$/.test(href), "Save uses the same download link as before");
  await p.click("#phViewX"); await p.waitForTimeout(200);
  const other = await (await br.newContext({ ...devices["iPhone SE"] })).newPage();
  const anon = await other.goto(BASE + "/api/photos"); check(anon.status() === 401, "photos still need the family passcode (" + anon.status() + ")");
  const sw = await (await br.newContext({ viewport: { width: 320, height: 640 } })).newPage(); sw.on("pageerror", (e) => errs.push(e.message));
  await sw.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await sw.waitForSelector("#welcome:not([hidden])"); await sw.click("#wOk"); await sw.goto(BASE + "/#photos"); await sw.waitForTimeout(900);
  const over = await sw.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1); check(!over, "no sideways scroll at 320px");
  await sw.click("#phGrid li:first-child button"); await sw.waitForSelector("#phView:not([hidden])"); await sw.waitForTimeout(300);
  const fit = await sw.evaluate(() => { const i = document.querySelector("#phViewBody img"), r = i && i.getBoundingClientRect(); return r ? r.right <= window.innerWidth + 1 && r.left >= -1 : false; });
  check(fit, "the photo fits a 320px screen");
  check(await sw.isHidden("#phPrev") || !(await sw.isVisible("#phPrev")), "no arrow buttons over the photo on a touch phone");

  for (const it of ((await api("/api/photos", { headers: { "X-Host-Key": KEY } })).j.items || [])) await api("/api/photos/" + it.id, { method: "DELETE", headers: { "X-Host-Key": KEY } });
  check(!errs.length, "no page errors" + (errs.length ? ": " + errs.join(" | ") : ""));
  await br.close();
  console.log(fails ? fails + " failed" : "All photo browser checks passed");
  process.exit(fails ? 1 : 0);
})();
