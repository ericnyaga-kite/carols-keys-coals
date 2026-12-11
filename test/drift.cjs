/* The clock fallback: if the host's marker stalls, phones and the TV follow Saturday's clock.
 * Players' slots split 3:00-4:00 PM evenly (7 players, about 8.6 min each), sing-along from 4:00,
 * grace 3 min. Checks the rule itself, then real pages fed a stalled marker.
 *   node test/drift.cjs http://127.0.0.1:8099 "silent night" testhostkey123   (SHOTS=dir for screenshots) */
const { chromium } = require("playwright");
const [BASE = "http://127.0.0.1:8787", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
const SAT = (hm) => new Date("2026-12-12T" + hm + ":00+03:00");
const MIN = 60000;

(async () => {
  const browser = await chromium.launch(), errs = [];
  const SM = { viewport: { width: 360, height: 560 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  const shot = (p, n) => SHOTS ? p.screenshot({ path: SHOTS + "/" + n + ".png" }) : null;

  /* ---------- the rule ---------- */
  const R = await (await browser.newContext()).newPage();
  await R.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await R.waitForFunction(() => window.CKC && CKC.follow);
  const F = (day, hm, now, since) => R.evaluate(([day, hm, now, since]) => {
    const [h, m] = hm.split(":").map(Number); CKC.testClock = () => ({ day, min: h * 60 + m });
    const r = CKC.follow(now, since === null ? Infinity : since); delete CKC.testClock; return r;
  }, [day, hm, now, since]);
  const D = "2026-12-12";
  let r = await F(D, "15:05", 0, null); check(!r.clock && r.now === 0, "3:05, player 1: the host's marker stands");
  r = await F(D, "15:11", 0, null); check(!r.clock, "3:11, player 1 a little over its slot: still within one slot plus grace");
  r = await F(D, "15:12", 0, null); check(r.clock && r.now === 1, "host stalls: 3:12 with player 1 still up, phones follow the clock to player 2");
  r = await F(D, "15:40", 1, null); check(r.clock && r.now === 4, "host stalls longer: 3:40 with player 2 up, the clock says player 5");
  r = await F(D, "15:40", 1, 2 * MIN); check(!r.clock && r.now === 1, "a host tap 2 minutes ago keeps the host in control");
  r = await F(D, "15:40", 4, null); check(!r.clock && r.now === 4, "host catches up: marker at the clock's player, no override");
  r = await F(D, "15:20", 5, null); check(!r.clock && r.now === 5, "host ahead of the clock: never moved backwards");
  r = await F(D, "15:40", 0, 1 * MIN); check(!r.clock && r.now === 0, "host goes back: Previous just now is respected");
  r = await F(D, "15:52", 0, 12 * MIN); check(r.clock && r.now === 6, "after going back, once the host is quiet again the clock leads (forward only)");
  r = await F(D, "16:05", 3, null); check(r.clock && r.now === 7, "clock past 4:00: phones move to the sing-along");
  r = await F(D, "17:30", 6, null); check(r.clock && r.now === 7, "never past the end: the sing-along, not the finish");
  r = await F(D, "18:05", 3, null); check(!r.clock && r.now === 3, "clock past 6:00: the fallback stands aside (the thank-you leads)");
  r = await F(D, "16:30", 7, null); check(!r.clock && r.now === 7, "marker at the sing-along: nothing moves");
  r = await F(D, "15:40", -1, null); check(!r.clock && r.now === -1, "before Start: the fallback is off (the clock already leads)");
  r = await F("2026-12-11", "15:40", 0, null); check(!r.clock && r.now === 0, "the day before: the fallback is off");
  const stage = await R.evaluate(() => { CKC.testClock = () => ({ day: "2026-12-12", min: 18 * 60 + 5 }); const s = CKC.stage(3).kind; delete CKC.testClock; return s; });
  check(stage === "end", "at 6:00 PM a stalled marker shows the thank-you");

  /* ---------- the pages, fed a marker that stalled on player 1 twenty minutes ago ---------- */
  const tv0 = await (await browser.newContext()).newPage();
  await tv0.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE) + "&host=" + KEY); await tv0.waitForSelector("#tvGuests");
  const H = (p, b) => tv0.evaluate(([p, b, k]) => fetch(p, { method: "POST", headers: { "X-Host-Key": k, "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json()), [p, b, KEY]);
  await H("/api/host/wipe", {}); await H("/api/host/now", { now: 0 });
  const real = await tv0.evaluate(() => fetch("/api/state").then((r) => r.json()));
  const fake = (at) => async (route) => {
    const st = Object.assign({}, real, { now: 0, nowAt: real.srv - 20 * MIN, srv: real.srv, sing: null });
    if (/\/api\/state/.test(route.request().url())) return route.fulfill({ status: 200, headers: { "Content-Type": "application/json" }, body: JSON.stringify(st) });
    await route.fulfill({ status: 200, headers: { "Content-Type": "text/event-stream" }, body: "retry: 60000\nevent: state\ndata: " + JSON.stringify(st) + "\n\n" });
  };
  const mk = async (opts, tag, hm) => {
    const ctx = await browser.newContext(opts); const p = await ctx.newPage(); await p.clock.setFixedTime(SAT(hm));
    p.on("pageerror", (e) => errs.push(tag + ": " + e.message)); await p.route("**/api/events*", fake()); await p.route("**/api/state*", fake()); return p;
  };
  const A = await mk(SM, "guest", "15:40");
  await A.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await A.waitForSelector("#welcome:not([hidden])"); await A.click("#wOk"); await A.waitForTimeout(900);
  const rib = await A.textContent("#nowText"), lbl = await A.textContent("#ncLabel");
  check(/^Around now: /.test(rib) && /5 of 7/.test(rib) && /Around now · 5 of 7/.test(lbl), "phone follows the clock with softer wording: " + rib);
  await shot(A, "drift-phone-around-now");
  const tv = await mk({ viewport: { width: 1920, height: 1080 } }, "tv", "15:40");
  await tv.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE)); await tv.waitForTimeout(1200);
  check(/Around now · 5 of 7/.test(await tv.textContent("#nowLbl")), "TV follows the clock: " + (await tv.textContent("#nowLbl")));
  await tv.screenshot({ path: SHOTS ? SHOTS + "/drift-tv.png" : "/dev/null" });
  const host = await mk(SM, "host", "15:40");
  await host.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await host.waitForSelector("#welcome:not([hidden])"); await host.click("#wOk");
  await host.goto(BASE + "/?h#host=" + KEY); await host.waitForSelector("#host:not([hidden])", { state: "attached", timeout: 10000 }); await host.goto(BASE + "/#host"); await host.waitForTimeout(900);
  check(/Following the clock, tap Next to take over/.test(await host.textContent("#hsStatus")) && /take over/i.test(await host.textContent("#next")), "host sees: Following the clock, tap Next to take over");
  await shot(host, "drift-host-status");
  await host.click("#next"); await host.waitForTimeout(500);
  check(/Now playing · 5 of 7/.test(await host.textContent("#hsLabel")) && !/Following the clock/.test(await host.textContent("#hsStatus")), "one host tap takes control at the clock's player: " + (await host.textContent("#hsLabel")));
  check((await tv0.evaluate(() => fetch("/api/state").then((r) => r.json()))).now === 4, "the server marker moves to the player guests were seeing");
  await shot(host, "drift-host-took-over");
  // clock past 4:00 on a stalled marker: phones show the sing-along
  const B = await mk(SM, "guest2", "16:05");
  await B.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await B.waitForSelector("#welcome:not([hidden])"); await B.click("#wOk"); await B.waitForTimeout(900);
  check(/sing-along/i.test(await B.textContent("#nowText")), "4:05 with the marker stuck on player 1: phones show the sing-along");
  const E = await mk(SM, "guest3", "18:10");
  await E.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await E.waitForSelector("#welcome:not([hidden])"); await E.click("#wOk"); await E.waitForTimeout(900);
  check(/Thank you/i.test(await E.textContent("#nowText")), "6:10 with the marker stuck: phones show the thank-you");
  await H("/api/host/now", { now: -1 });
  check(errs.length === 0, "no page errors" + (errs.length ? ": " + errs.join(" | ") : ""));
  await browser.close();
  console.log(fails ? fails + " failed" : "All drift checks passed"); process.exit(fails ? 1 : 0);
})();
