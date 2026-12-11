/* 5-inch phones (360x560 and 360x640): key screens fit, Cheer stays in reach while live, and the tablets are light.
 *   node test/small.cjs http://127.0.0.1:8099 "silent night" testhostkey123 */
const { chromium } = require("playwright");
const [BASE = "http://127.0.0.1:8787", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
const T = (hm) => new Date("2026-12-12T" + hm + ":00+03:00");
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const mk = async (o, at) => { const p = await (await b.newContext(o)).newPage(); p.on("pageerror", (e) => errs.push(e.message)); await p.clock.setFixedTime(at); return p; };
  const tv = await mk({ viewport: { width: 1920, height: 1080 } }, T("15:05"));
  await tv.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE) + "&host=" + KEY); await tv.waitForSelector("#tvGuests");
  const H = (path, body) => tv.evaluate(([p, b, k]) => fetch(p, { method: "POST", headers: { "X-Host-Key": k, "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json()), [path, body, KEY]);
  await H("/api/host/now", { now: -1 });
  const inView = (p, sel) => p.evaluate((sel) => { const e = document.querySelector(sel), t = document.querySelector(".tabs").getBoundingClientRect().top; if (!e) return false; const r = e.getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= t + 1; }, sel);
  for (const h of [560, 640]) {
    const p = await mk({ viewport: { width: 360, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, T("14:50"));
    await p.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await p.waitForSelector("#welcome:not([hidden])");
    check(await inView(p, "#wOk"), h + ": welcome card's Let's go is above the tab bar without scrolling");
    await p.click("#wOk"); await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(200);
    check(await p.isVisible("#nowPhoto"), h + ": Now has a Take a photo shortcut");
    await p.goto(BASE + "/#thanks"); await p.waitForTimeout(400);
    check(await inView(p, ".thanks h2") && await inView(p, "#bow") && await inView(p, ".signoff") && await inView(p, ".thanks .foot-art") && await p.evaluate(() => [...document.querySelectorAll("#names li")].every((l) => { const r = l.getBoundingClientRect(), t = document.querySelector(".tabs").getBoundingClientRect().top; return r.bottom <= t; })), h + ": Thanks shows title, all 7 names, the button, art and sign-off with no scroll");
    check(await p.evaluate(() => new Set([...document.querySelectorAll("#names li")].map((l) => Math.round(l.getBoundingClientRect().top))).size) === 2, h + ": names sit in two rows (4 + 3)");
    check(!(await p.$("#installAgain")), h + ": no duplicate Add to Home Screen button on Thanks");
    await p.goto(BASE + "/#play"); await p.click(".segs[data-for=play] button[data-seg=team]"); await p.waitForTimeout(300);
    check(await p.evaluate(() => new Set([...document.querySelectorAll("#teamChips button")].map((x) => Math.round(x.getBoundingClientRect().top))).size) === 2, h + ": the four team buttons are 2 x 2");
    check(await p.isVisible("#scores") && /Team scores/.test(await p.textContent("#view-play")), h + ": Team scores sit with My team under Play");
    if (h === 560) {
      await H("/api/host/now", { now: 2 }); await p.clock.setFixedTime(T("15:20"));
      await p.goto(BASE + "/#now"); await p.waitForTimeout(600);
      const bar = async () => p.evaluate(() => { const c = document.querySelector("#cheerBtn").getBoundingClientRect(), t = document.querySelector(".tabs").getBoundingClientRect().top; return { top: c.top, bottom: c.bottom, h: c.height, gap: t - c.bottom }; });
      let r = await bar();
      check(r.h >= 50 && r.h <= 64 && r.gap >= 18 && r.gap <= 40, "live: Cheer is a slim bar pinned above the tab bar, clear of the raised icon (" + JSON.stringify(r) + ")");
      await p.evaluate(() => scrollTo(0, 99999)); await p.waitForTimeout(300);
      const r2 = await bar();
      check(Math.abs(r2.top - r.top) < 2, "live: the Cheer bar stays put however far the programme is scrolled");
      check(await p.evaluate(() => { const c = document.querySelector("#cheerBtn").getBoundingClientRect(), last = document.querySelector("#nowPhoto").getBoundingClientRect(); return last.bottom <= c.top; }), "live: the last content scrolls clear of the bar");
      check(await p.locator("#cheerBtn:visible").count() === 1 && await p.isHidden("#install"), "live: one Cheer button, and the Home Screen card is out of the way");
      await p.click("#cheerBtn"); await p.waitForTimeout(800);
      check(/\d/.test(await p.textContent("#cheerN")), "live: the cheer count is inside the bar");
      await p.goto(BASE + "/#tree"); await p.waitForTimeout(300);
      check(await p.evaluate(() => getComputedStyle(document.querySelector(".cheer.card")).position) !== "fixed", "the bar is on the Now tab only");
      await H("/api/host/now", { now: -1 });
    }
    await p.context().close();
  }
  /* tablets: light, and staff tools folded away */
  const t = await mk({ viewport: { width: 1280, height: 800 } }, T("15:05"));
  await t.goto(BASE + "/games/index.html#code=" + encodeURIComponent(CODE) + "&host=" + KEY); await t.waitForTimeout(900);
  const lum = (p) => p.evaluate(() => { const m = getComputedStyle(document.body).backgroundColor.match(/\d+/g).map(Number); return (m[0] * 299 + m[1] * 587 + m[2] * 114) / 1000; });
  check(await lum(t) > 200, "tablet menu is light");
  check(!(await t.evaluate(() => document.getElementById("staff").open)) && await t.isHidden("#forget") && await t.isHidden("#minRssi"), "Test a sticker, Reader settings and Forget all stickers sit in a closed staff fold");
  for (const g of ["quest", "tune", "charades", "applause", "zone"]) { await t.goto(BASE + "/games/" + g + ".html" + (g === "zone" ? "?zone=piano" : "")); await t.waitForTimeout(500); check(await lum(t) > 200, g + " is light"); }
  /* TV: bigger names, quiet operator buttons */
  await tv.reload(); await tv.waitForTimeout(1200);
  check(await tv.evaluate(() => parseFloat(getComputedStyle(document.querySelector("#tvTeams li")).fontSize)) >= 36, "TV team scores are large (1080p)");
  check(await tv.evaluate(() => getComputedStyle(document.getElementById("soundBtn")).opacity) < 0.5, "TV operator buttons are faint until touched");
  await tv.mouse.move(400, 400); await tv.waitForTimeout(600);
  check(await tv.evaluate(() => getComputedStyle(document.getElementById("soundBtn")).opacity) > 0.9, "a mouse move brings them back");
  check(errs.length === 0, "no page errors" + (errs.length ? ": " + errs.join(" | ") : ""));
  await b.close();
  console.log(fails ? fails + " failed" : "All small-phone checks passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
