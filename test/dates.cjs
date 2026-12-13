/* The programme's date and times lead everything: 12 Dec 2026, Nairobi.
 * 1:00 PM arrival and BBQ, 2:45 gather round the piano, 3:00 recital, 4:00 sing-along and sweet treats.
 * Walks a guest phone, the host phone, the TV and the piano zone tablet through Fri evening, Sat 11:00,
 * 1:30, 2:45, 3:05, 4:10, 6:30 and Sunday, plus the server's refusal of a live Start before the day.
 *   node test/dates.cjs http://127.0.0.1:8099 "silent night" testhostkey123
 * The test server runs with EVENT_DAY in the past so it accepts Start; the "before the day" refusal is
 * checked against the room code directly. SHOTS=dir saves screenshots. */
const { chromium, devices } = require("playwright");
const path = require("path");
const { pathToFileURL } = require("url");
const [BASE = "http://127.0.0.1:8787", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
const EAT = (day, hm) => new Date(day + "T" + hm + ":00+03:00");

(async () => {
  /* ---------- the server: a live Start before the day is refused ---------- */
  const core = await import(pathToFileURL(path.join(__dirname, "..", "src", "core.js")).href);
  const s = core.emptyState("2026-12-11");
  const fri = { host: true, today: "2026-12-11", eventDay: "2026-12-12", allow: () => true };
  let r = core.handle(s, "POST", "/api/host/now", { now: 0 }, fri);
  check(r.status === 409 && r.body.practice && s.now === -1, "server: Start on Friday is refused (409 practice); nothing moves for guests");
  r = core.handle(s, "POST", "/api/host/now", { now: -1 }, fri);
  check(r.status === 200 && s.now === -1, "server: Stop is always allowed");
  r = core.handle(s, "POST", "/api/host/now", { now: 0 }, Object.assign({}, fri, { today: "2026-12-12" }));
  check(r.status === 200 && s.now === 0 && s.nowAt > 0 && r.event && r.event[1].nowAt === s.nowAt, "server: Start on Saturday goes live and records when it changed");
  check(core.publicState(s).nowAt === s.nowAt, "server: the time it last changed is in the shared state");

  /* ---------- the pages ---------- */
  const browser = await chromium.launch();
  const errs = [];
  const watch = (p, tag) => {
    p.on("pageerror", (e) => errs.push(tag + ": " + e.message));
    p.on("console", (m) => { if (m.type() === "error" && !/40[13459]|429|ERR_|Failed to load resource|vibrate|EventSource/.test(m.text())) errs.push(tag + ": " + m.text()); });
  };
  const mk = async (opts, tag, when) => { const p = await (await browser.newContext(opts)).newPage(); watch(p, tag); await p.clock.setFixedTime(when); return p; };
  const shot = (p, name) => SHOTS ? p.screenshot({ path: SHOTS + "/" + name + ".png" }) : null;
  const vis = (p) => p.evaluate(() => document.body.innerText);
  const start = EAT("2026-12-11", "19:00");

  const tv = await mk({ viewport: { width: 1920, height: 1080 } }, "tv", start);
  await tv.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE) + "&host=" + KEY); await tv.waitForSelector("#tvGuests");
  const H = (p, b) => tv.evaluate(([p, b, k]) => fetch(p, { method: "POST", headers: { "X-Host-Key": k, "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json()), [p, b, KEY]);
  const state = () => tv.evaluate(() => fetch("/api/state").then((r) => r.json()));
  await H("/api/host/wipe", {}); await H("/api/host/acts", { stickers: true, zones: true, quest: true, tune: true, charades: true, cheer: true, spirit: true });

  const A = await mk({ ...devices["Pixel 7"] }, "guest", start);
  await A.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await A.waitForSelector("#welcome:not([hidden])"); await A.click("#wOk");
  const host = await mk({ ...devices["iPhone 13"] }, "host", start);
  await host.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await host.waitForSelector("#welcome:not([hidden])"); await host.click("#wOk");
  await host.goto(BASE + "/?h#host=" + KEY); await host.waitForSelector("#host:not([hidden])", { state: "attached", timeout: 10000 });
  const Z = await mk({ viewport: { width: 1280, height: 800 } }, "zone", start);
  await Z.goto(BASE + "/games/zone.html?zone=piano#code=" + encodeURIComponent(CODE) + "&host=" + KEY); await Z.waitForTimeout(800);

  const pages = [tv, A, host, Z];
  const at = async (day, hm) => { for (const p of pages) await p.clock.setFixedTime(EAT(day, hm)); for (const p of pages) { await p.reload(); } await tv.waitForSelector("#tvGuests"); await A.waitForSelector("#nowText"); await host.waitForSelector("#host:not([hidden])", { state: "attached" }); await A.waitForTimeout(700); };
  const guest = async () => ({ ribbon: (await A.textContent("#nowText")).trim(), label: (await A.textContent("#ncLabel")).trim(), name: (await A.textContent("#ncName")).trim(), rows: await A.locator("#ncPieces li.sched").count(), all: await vis(A), chipNow: await A.locator(".pchip.now").count() });
  const tvNow = async () => ({ lbl: (await tv.textContent("#nowLbl")).trim(), name: (await tv.textContent("#nowName")).trim(), next: (await tv.textContent("#nowNext")).trim() });
  const hostTab = async () => { await host.click('#tabs a[data-tab="host"]'); await host.waitForTimeout(200); };
  const status = async () => (await host.textContent("#hsStatus")).trim();
  const twoTaps = async (sel) => { await host.click(sel); const armed = (await host.textContent(sel)).trim(); await host.click(sel); await host.waitForTimeout(700); return armed; };

  /* ---------- Friday evening, and the marker was left on a player (what the owner saw) ---------- */
  await H("/api/host/now", { now: 2 });
  await at("2026-12-11", "19:00");
  let g = await guest(), t = await tvNow();
  check(g.ribbon === "Tomorrow, from 1:00 PM", "Fri 7 PM: guest ribbon says Tomorrow, from 1:00 PM (got " + g.ribbon + ")");
  check(!/now playing|playing now/i.test(g.all) && g.chipNow === 0, "Fri 7 PM: nothing on the guest phone says Now playing, even with the marker on player 3");
  check(g.rows === 4 && /2:45 PM/.test(await A.textContent("#ncPieces")), "Fri 7 PM: the Now card previews the afternoon (4 programme rows)");
  check(!/now playing/i.test(t.lbl) && /1:00 PM/.test(t.next) && /Tomorrow/.test(t.lbl), "Fri 7 PM: the TV says tomorrow and shows the afternoon (" + t.lbl + " / " + t.next + ")");
  check(await Z.evaluate(() => ctx().now) === -1, "Fri 7 PM: the piano zone tablet gives no player story");
  await shot(A, "fri-guest"); await shot(tv, "fri-tv");
  await hostTab();
  check(/^Not started/.test(await status()), "Fri 7 PM: host card says Not started (" + await status() + ")");
  check((await host.textContent("#next")).trim() === "Start a practice", "Fri 7 PM: the host's button reads Start a practice");
  await H("/api/host/now", { now: -1 }); await host.waitForTimeout(500);

  /* host practises on Friday: only their phone moves */
  check(/Tap again/.test(await twoTaps("#next")), "Fri: Start asks for a second tap");
  check(/Practice/.test(await status()) && /Practice: Now playing/.test(await host.textContent("#nowText")), "Fri: the host gets a practice view (" + await status() + ")");
  await host.click("#next"); await host.waitForTimeout(700);
  check(/2 of/.test(await host.textContent("#hsLabel")), "Fri: Next moves the practice to player 2");
  check((await state()).now === -1, "Fri: the server marker never moved");
  g = await guest(); t = await tvNow();
  check(g.ribbon === "Tomorrow, from 1:00 PM" && !/now playing/i.test(t.lbl), "Fri: guests and the TV still see tomorrow");
  await shot(host, "fri-host-practice");
  check(/Tap again/.test(await twoTaps("#stopNow")), "Fri: Stop asks for a second tap");
  check(/^Not started/.test(await status()) && (await host.textContent("#next")).trim() === "Start a practice", "Fri: Stop ends the practice");

  /* ---------- Saturday by the clock ---------- */
  const steps = [["11:00", /Today, from 1:00 PM/, true], ["13:30", /BBQ time/, false], ["14:45", /Gather round the piano/, false], ["15:05", /Starting any moment/, false]];
  for (const [hm, re, preview] of steps) {
    await at("2026-12-12", hm);
    g = await guest(); t = await tvNow();
    check(re.test(g.ribbon) && !/now playing/i.test(g.all) && (!preview || g.rows === 4), "Sat " + hm + ": guest ribbon " + g.ribbon + (preview ? ", with the afternoon preview" : ""));
    check(!/now playing/i.test(t.lbl), "Sat " + hm + ": TV " + t.lbl + " / " + t.name);
    await hostTab(); check(/^Not started/.test(await status()), "Sat " + hm + ": host card says Not started");
    await shot(A, "sat-" + hm.replace(":", "") + "-guest");
  }
  /* 3:05 the host starts */
  await shot(host, "sat-1505-host-not-started");
  check(/Tap again/.test(await twoTaps("#next")), "Sat 3:05: Start recital asks for a second tap");
  await A.waitForFunction(() => /Now playing · 1 of/.test(document.getElementById("ncLabel").textContent), null, { timeout: 8000 }).then(() => check(true, "Sat 3:05: guests see Now playing 1 of N"), () => check(false, "guests see player 1"));
  await tv.waitForFunction(() => /Now playing/.test(document.getElementById("nowLbl").textContent), null, { timeout: 8000 }).then(() => check(true, "and the TV"), () => check(false, "TV now playing"));
  await host.waitForTimeout(400);
  check(await status() === "Live: guests see this" && /Last changed \d{1,2}:\d\d [AP]M/.test(await host.textContent("#hsWhen")), "Sat 3:05: host card says Live: guests see this, with when it last changed (" + await host.textContent("#hsWhen") + ")");
  check(await Z.evaluate(() => ctx().now) === 0, "Sat 3:05: the piano zone tablet tells player 1's story");
  await shot(host, "sat-1505-host-live");
  check((await host.textContent("#prev")).trim() === "Back to not started", "player 1: Previous reads Back to not started");
  await host.click("#prev");
  await A.waitForFunction(() => !/Now playing/.test(document.getElementById("ncLabel").textContent), null, { timeout: 8000 }).then(() => check(true, "Previous from player 1 returns everyone to not started"), () => check(false, "prev from 1"));
  check((await state()).now === -1 && /^Not started/.test(await status()), "the server marker is back to not started");
  await host.waitForTimeout(700); await twoTaps("#next"); await host.click("#next"); await host.waitForTimeout(700); await host.click("#next"); await host.waitForTimeout(700);
  check((await state()).now === 2, "Start then Next twice: player 3");

  /* ---------- 4:10 ---------- */
  await at("2026-12-12", "16:10");
  g = await guest();
  check(/Now playing/.test(g.label), "Sat 4:10, recital running over: the host still leads (" + g.ribbon + ")");
  await hostTab(); await twoTaps("#stopNow");
  await A.waitForFunction(() => /Sing-along and sweet treats/.test(document.getElementById("nowText").textContent), null, { timeout: 8000 }).then(() => check(true, "Sat 4:10, stopped: guests see Sing-along and sweet treats, no stale player"), () => check(false, "4:10 stopped"));
  t = await tvNow(); check(!/now playing/i.test(t.lbl), "Sat 4:10: TV no stale player (" + t.name + ")");
  const N = await A.evaluate(() => CKC.PERF.length);
  await H("/api/host/now", { now: N });
  await A.waitForFunction(() => /Carol sing-along/.test(document.getElementById("nowText").textContent), null, { timeout: 8000 }).then(() => check(true, "Sat 4:10: host's To the sing-along shows the carol sing-along"), () => check(false, "sing"));
  await shot(A, "sat-1610-guest");

  /* ---------- 6:30 PM, marker left on a player ---------- */
  await H("/api/host/now", { now: 2 });
  await at("2026-12-12", "18:30");
  g = await guest(); t = await tvNow();
  check(/Thank you/.test(g.ribbon) && !/now playing/i.test(g.all) && !/now playing/i.test(t.lbl), "Sat 6:30 PM: thank-you, never a stale player");

  /* ---------- Sunday ---------- */
  await at("2026-12-13", "10:00");
  g = await guest(); t = await tvNow();
  check(/Encore until Sat 19 Dec/.test(g.ribbon) && !/now playing/i.test(g.all) && /Thanks for joining/.test(t.name + t.lbl), "Sunday: the Encore thank-you only, on phones and the TV");
  check(await Z.evaluate(() => ctx().now) === -1, "Sunday: the piano zone tablet gives no player story");
  await shot(A, "sun-guest");

  await H("/api/host/now", { now: -1 });
  check(errs.length === 0, "no page errors" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));
  await browser.close();
  console.log(fails ? fails + " failed" : "All date checks passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
