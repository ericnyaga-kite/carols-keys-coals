/* The TV in the afterglow, against a server whose own day is inside the week (TEST_DAY=2026-12-15):
 * the tree stays, the side loops through scenes without repeating one twice in a row, a new photo interrupts
 * with "Just in", the corner join code, no recital or star-draw controls, the scene survives a reload, and the
 * header says until when. Readable at 720p and 1080p (screenshots with SHOTS=dir).
 *   node test/glowtv.cjs http://127.0.0.1:8098 "silent night" testhostkey123 */
const { chromium, devices } = require("playwright");
const fs = require("fs"), path = require("path");
const [BASE = "http://127.0.0.1:8098", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
const shift = (iso) => `(() => { const D = Date, OFF = ${Date.parse(iso)} - D.now(); function F(...a) { if (!new.target) return new D(D.now() + OFF).toString(); return a.length ? new D(...a) : new D(D.now() + OFF); }
  F.prototype = D.prototype; F.now = () => D.now() + OFF; F.UTC = D.UTC; F.parse = D.parse; Object.setPrototypeOf(F, D); window.Date = F; })();`;
(async () => {
  const br = await chromium.launch(), errs = [];
  const H = (p, b) => fetch(BASE + p, { method: "POST", headers: { "X-Host-Key": KEY, "Content-Type": "application/json" }, body: JSON.stringify(b || {}) }).then((r) => r.json().catch(() => ({})));
  const AT = "2026-12-15T18:00:00+03:00";

  /* a guest adds things to show */
  const gc = await br.newContext({ ...devices["iPhone 13"] }); await gc.addInitScript(() => { try { localStorage.setItem("ckc-tour", "1"); } catch (e) {} }); await gc.addInitScript(shift(AT));
  const g = await gc.newPage();
  await g.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await g.waitForSelector("#welcome:not([hidden])"); await g.click("#wOk"); await g.waitForTimeout(600);
  const post = (p, b) => g.evaluate(([p, b]) => fetch(p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), [p, b]);
  await post("/api/fav", { moment: 3 });
  await post("/api/message", { to: 1, text: "Your playing made Grandma cry happy tears" });
  const png = fs.readFileSync(path.join(__dirname, "../public/art/piano-grill-t.png")).toString("base64");
  const up = () => g.evaluate(async (b64) => { const b = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); const r = await fetch("/api/photos?kind=photo", { method: "POST", headers: { "Content-Type": "image/png" }, body: b }); return (await r.json()).id; }, png);
  const id1 = await up(); await H("/api/host/photos/tag", { ids: [id1], perf: 0 });
  await post("/api/like", { id: id1 });

  for (const [w, h] of [[1920, 1080], [1280, 720]]) {
    const c = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    await c.addInitScript(shift(AT));
    const tv = await c.newPage(); tv.on("pageerror", (e) => errs.push(e.message));
    tv.on("console", (m) => { if (m.type() === "error" && !/40[13459]|410|429|ERR_|Failed to fetch|EventSource|AudioContext/.test(m.text())) errs.push(m.text()); });
    await tv.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE) + "&host=" + KEY); await tv.waitForTimeout(2500);
    const tag = w + "x" + h;
    check(await tv.evaluate(() => document.body.classList.contains("glowtv")) && await tv.isVisible("#glowSide") && await tv.isHidden(".side"), tag + ": the afterglow loop replaces the side panels; the tree stays");
    check(await tv.isVisible("#tvTree"), tag + ": the big tree with names is still there");
    check(/Encore · until Saturday 19 December/.test(await tv.textContent(".now")), tag + ": the header says Encore until Saturday 19 December");
    check(await tv.isHidden("#starBtn"), tag + ": no star-draw button in the afterglow");
    const seen = [];
    for (let i = 0; i < 9; i++) { seen.push(await tv.evaluate(() => CKCGlowTV.scene())); if (SHOTS && i < 7) { await tv.waitForTimeout(1100); await tv.screenshot({ path: SHOTS + "/tv-" + tag + "-" + seen[i] + ".png" }); } await tv.evaluate(() => CKCGlowTV.next()); await tv.waitForTimeout(150); }
    check(seen.every((s, i) => i === 0 || s !== seen[i - 1]), tag + ": never the same scene twice in a row (" + seen.join(", ") + ")");
    check(["counts", "wall", "notes", "fav", "carol", "challenge"].every((s) => seen.includes(s)), tag + ": counts, memory wall, notes, favourite moments, carol of the day and the challenge all show");
    check(!seen.includes("thanks"), tag + ": the last-day thank-you waits for the 19th");
    while ((await tv.evaluate(() => CKCGlowTV.scene())) !== "wall") await tv.evaluate(() => CKCGlowTV.next());
    await tv.waitForTimeout(1100);
    check(/Minty|Jingle|Frosty|Twinkly|Merry|Cosy|Snowy|Sparkly|Jolly|Toasty|Glittery|Starry|Fuzzy|Gingery|Cheery|Sleepy|Bouncy|Golden/.test(await tv.textContent("#glowScene")) && /♥ 1/.test(await tv.textContent("#glowScene")) && /·/.test(await tv.textContent("#glowScene figcaption")), tag + ": the memory wall shows the nickname, the performance and the hearts");
    while ((await tv.evaluate(() => CKCGlowTV.scene())) !== "notes") await tv.evaluate(() => CKCGlowTV.next());
    await tv.waitForTimeout(1100);
    check(/1 kind note is waiting/.test(await tv.textContent("#glowScene")) && !/Grandma/.test(await tv.textContent("#glowScene")), tag + ": sealed notes: a count only, never the words");
    check(await tv.isVisible("#glowJoin") && (await tv.$$("#glowQr svg")).length === 1, tag + ": a small join code in the corner");
    const box = await tv.evaluate(() => { const r = document.getElementById("glowJoin").getBoundingClientRect(), s = document.getElementById("glowScene").getBoundingClientRect(); return { j: [r.left, r.top, r.right, r.bottom], s: [s.left, s.top, s.right, s.bottom], vw: innerWidth, vh: innerHeight }; });
    check(box.j[2] <= box.vw && box.j[3] <= box.vh && box.j[1] >= box.s[3] - 2, tag + ": the join code sits below the scenes, not over them (" + JSON.stringify(box) + ")");
    const before = await tv.evaluate(() => CKCGlowTV.scene());
    await tv.reload(); await tv.waitForTimeout(2500);
    check((await tv.evaluate(() => CKCGlowTV.scene())) === before, tag + ": a reload comes back to the same scene (" + before + ")");
    if (w === 1920) {
      await up(); await tv.evaluate(() => CKCGlowTV.load()); await tv.waitForTimeout(1200);
      check((await tv.evaluate(() => CKCGlowTV.scene())) === "just" && /A new photo from/.test(await tv.textContent("#glowScene")), "a new photo interrupts with Just in");
      if (SHOTS) await tv.screenshot({ path: SHOTS + "/tv-" + tag + "-just.png" });
    }
    const fit = await tv.evaluate(() => [...document.querySelectorAll("#glowScene .gscene.on *")].every((e) => { const r = e.getBoundingClientRect(), b = document.getElementById("glowScene").getBoundingClientRect(); return r.height === 0 || (r.bottom <= b.bottom + 2 && r.right <= b.right + 2) || e.closest(".gwords") || e.closest(".gwf"); }));
    check(fit, tag + ": the scene on screen fits its box");
    await c.close();
  }
  check(!errs.length, "no page errors" + (errs.length ? ": " + errs.slice(0, 4).join(" | ") : ""));
  await br.close();
  console.log(fails ? fails + " failed" : "All afterglow TV checks passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
