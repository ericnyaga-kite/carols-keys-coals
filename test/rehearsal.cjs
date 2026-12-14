/* Dress rehearsal: the whole day in order, every device at once, with the clock set to each moment (Nairobi time).
 * Host phone, TV, three guest phones (Android 360, iPhone, small Android), a zone tablet and the applause tablet.
 *   SHOTS=/tmp/rehearsal node test/rehearsal.cjs http://127.0.0.1:8099 "silent night" testhostkey123
 * Prints a table of moments; exits 1 if any check failed. */
const { chromium, devices } = require("playwright");
const fs = require("fs");
const [BASE = "http://127.0.0.1:8099", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const results = []; let cur = null;
const act = (n, at) => { cur = { name: n, at, fails: [], oks: 0, shots: [] }; results.push(cur); console.log("\n== " + at + "  " + n); };
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (ok) cur.oks++; else cur.fails.push(what); };
/* v61: the keep-note floats over the Now card until the guest reads it and taps OK, as a guest would */
async function welcomeOk(p) { await p.click("#wOk"); await p.waitForTimeout(400); if (await p.isVisible("#keepNoteOk")) await p.click("#keepNoteOk"); }
const soft = (p, what) => p.then(() => check(true, what), () => check(false, what));
const ANDROID = { viewport: { width: 360, height: 740 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36" };
const SMALL = Object.assign({}, ANDROID, { viewport: { width: 360, height: 640 } });
const TABLET = { viewport: { width: 800, height: 1280 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 };
const TABLET_L = { viewport: { width: 1280, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 };
const FAKE_BRIDGE = () => {
  window.JasTapUHF = {};
  ["connect", "startScan", "stopScan", "setGateMode", "setDedupeWindow", "clearDedupeCache", "setPower", "setBeep", "writeEpc"].forEach((k) => { window.JasTapUHF[k] = function () {}; });
  window.JasTapUHF.getStatus = () => JSON.stringify({ connected: true, scanning: true });
};
const T = (hhmm, day) => new Date("2026-12-" + (day || "12") + "T" + hhmm + ":00+03:00");

(async () => {
  const browser = await chromium.launch();
  { const _p = await browser.newPage(); require("./reveal.cjs").install(_p); await _p.close(); }
  const errs = [], pages = [];
  const page = async (opts, tag, bridge) => {
    const ctx = await browser.newContext(opts); if (bridge) await ctx.addInitScript(FAKE_BRIDGE);
    const p = await ctx.newPage(); p.tag = tag; pages.push(p);
    p.on("pageerror", (e) => errs.push(tag + ": " + e.message));
    p.on("console", (m) => { if (m.type() === "error" && !/40[13459]|429|ERR_|Failed to fetch|EventSource|vibrate/.test(m.text())) errs.push(tag + ": " + m.text()); });
    return p;
  };
  const at = async (when) => { for (const p of pages) await p.clock.setFixedTime(when).catch(() => {}); for (const p of pages) await p.evaluate(() => window.dispatchEvent(new Event("focus"))).catch(() => {}); };
  const shot = async (p, name) => { if (!SHOTS) return; await p.waitForTimeout(250); await p.screenshot({ path: SHOTS + "/" + name + ".png" }); cur.shots.push(name + ".png"); };
  const tab = async (p, t) => { await p.click('a[data-tab="' + t + '"]'); await p.waitForTimeout(200); };

  /* ---------- 12:30  set up: TV and the host ---------- */
  act("Set up: TV on, host signs in", "12:30");
  const tv = await page({ viewport: { width: 1920, height: 1080 } }, "tv");
  await tv.clock.setFixedTime(T("12:30"));
  await tv.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE) + "&host=" + KEY); await tv.waitForSelector("#tvGuests");
  const H = (path, body) => tv.evaluate(([p, b, k]) => fetch(p, { method: "POST", headers: { "X-Host-Key": k, "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json()), [path, body, KEY]);
  const state = () => tv.evaluate(() => fetch("/api/state").then((r) => r.json()));
  await H("/api/host/wipe", {}); await tv.reload(); await tv.waitForSelector("#tvGuests"); await tv.waitForTimeout(800);
  check(/Waiting/.test(await tv.textContent("#tvGuests")), "TV starts empty");
  const N = await tv.evaluate(() => window.CKC.PERF.length);
  const host = await page(devices["iPhone 13"], "host");
  await host.clock.setFixedTime(T("12:30"));
  await host.goto(BASE + "/gate.html#host-sign-in");
  check(await host.isHidden("#code") && await host.isVisible("#hkey"), "the host link opens only the host form");
  await shot(host, "01-host-gate");
  await host.fill("#hcode", CODE); await host.fill("#hkey", KEY);
  await Promise.all([host.waitForNavigation(), host.click("#hostForm button[type=submit]")]);
  await soft(host.waitForSelector('#tabs a[data-tab="host"]:not([hidden])', { timeout: 10000 }), "the Host tab appears");
  await tab(host, "host"); await shot(host, "02-host-tab");
  await shot(tv, "03-tv-before");

  /* ---------- 12:50  guests arrive ---------- */
  act("Guests arrive and join", "12:50");
  await at(T("12:50"));
  const A = await page(ANDROID, "A-android"); await A.clock.setFixedTime(T("12:50"));
  await A.goto(BASE + "/"); await A.fill("#code", CODE);
  await Promise.all([A.waitForNavigation(), A.click("#gate button[type=submit]")]);
  await soft(A.waitForSelector("#welcome:not([hidden])", { timeout: 10000 }), "Android phone types the passcode and is welcomed");
  await shot(A, "04-guest-welcome"); await welcomeOk(A);
  const nickA = (await A.textContent("#meChip")).trim();
  check(/Today, from 1:00 PM/.test(await A.textContent("#nowText")), "before 1 PM the ribbon looks ahead: " + (await A.textContent("#nowText")).trim());
  await tab(A, "tree"); await A.click(".view[data-view=tree] .segs button[data-seg=spark]"); await A.waitForSelector("#myQr svg", { timeout: 8000 });
  const qr = await A.evaluate(() => fetch("/api/qr").then((r) => r.json()));
  const B = await page(devices["iPhone 13"], "B-iphone"); await B.clock.setFixedTime(T("12:52"));
  await B.goto(qr.url.replace(/^https?:\/\/[^/]+/, BASE));
  await soft(B.waitForSelector("#welcome:not([hidden])", { timeout: 10000 }), "iPhone scans the Android's code");
  check((await B.textContent("#wBy")).includes(nickA), "and is told who passed the spark");
  await welcomeOk(B);
  await host.click("#doorOpen");
  const printUrl = (await host.evaluate((k) => fetch("/api/printlink", { headers: { "X-Host-Key": k } }).then((r) => r.json()), KEY)).url.replace(/^https?:\/\/[^/]+/, BASE);
  const C = await page(SMALL, "C-small"); await C.clock.setFixedTime(T("12:55"));
  await C.goto(printUrl);
  await soft(C.waitForSelector("#welcome:not([hidden])", { timeout: 10000 }), "a small phone scans the printed code at the door");
  await welcomeOk(C);
  await host.click("#doorClose"); await host.click('#tabs a[data-tab="host"]');
  await soft(tv.waitForFunction(() => /3/.test(document.getElementById("tvGuests").textContent), null, { timeout: 8000 }), "TV counts 3 phones");
  await shot(tv, "05-tv-guests");

  /* ---------- 13:05  BBQ ---------- */
  act("BBQ: announcement", "13:05");
  await at(T("13:05"));
  await host.fill("#annText", "Food is ready in the garden!"); await host.click("#annSend");
  await soft(A.waitForSelector("#notice:not([hidden])", { timeout: 8000 }), "the announcement reaches the Android");
  await soft(C.waitForSelector("#notice:not([hidden])", { timeout: 8000 }), "and the small phone");
  await soft(tv.waitForSelector("#tvNotice:not([hidden])", { timeout: 8000 }), "and the TV");
  await tab(A, "now"); await A.waitForTimeout(700); await shot(A, "06-guest-notice"); await shot(tv, "07-tv-notice");
  await host.click("#annClear");
  await soft(A.waitForSelector("#notice", { state: "hidden", timeout: 8000 }), "Clear takes it down");

  /* ---------- 13:40  garden: sticker zones on a tablet ---------- */
  act("Garden: sticker zone tablet", "13:40");
  await at(T("13:40"));
  { // the sticker roll was numbered on a tablet beforehand; that tablet shares its numbers when it opens
    const S = await page(TABLET, "stickers-tablet", true); await S.clock.setFixedTime(T("13:35"));
    await S.goto(BASE + "/games/stickers.html#code=" + encodeURIComponent(CODE) + "&host=" + KEY);
    await S.waitForFunction(() => window.CKC && window.CKC.onTag && document.readyState === "complete", null, { timeout: 15000 });
    await S.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; }));
    await S.click("#phones");
    for (let i = 1; i <= 3; i++) { // one Read per sticker, the rest of the roll a little way off
      await S.click("#read"); await S.waitForTimeout(420);
      await S.evaluate((e) => { window.onUHFTagScanned(e, -30); window.onUHFTagScanned("E2900000FF", -58); }, "E29000000" + i);
      await S.waitForFunction(() => !window.CKC.isCapturing(), null, { timeout: 4000 });
    }
    check((await S.textContent("#count")).trim() === "3", "stickers 1 to 3 numbered with one Read each");
    await S.click("#sync");
    await soft(S.waitForFunction(() => /Shared/.test(document.getElementById("syncmsg").textContent), null, { timeout: 8000 }), "the numbering tablet shares sticker numbers 1 to 3");
    await S.context().close(); pages.splice(pages.indexOf(S), 1);
  }
  await tab(B, "play");
  await B.click('#famLabels button[data-label="me"]'); await B.fill("#famN", "1"); await B.press("#famN", "Enter");
  await soft(B.waitForFunction(() => /added/i.test(document.getElementById("zoneMsg").textContent), null, { timeout: 8000 }), "iPhone adds sticker 1");
  const Z = await page(TABLET, "zone-tablet", true); await Z.clock.setFixedTime(T("13:40"));
  await Z.goto(BASE + "/games/zone.html?zone=piano#code=" + encodeURIComponent(CODE) + "&host=" + KEY);
  await Z.waitForFunction(() => window.CKC && window.CKC.onTag && document.readyState === "complete", null, { timeout: 15000 });
  await Z.waitForFunction(() => window.CKCNumbers && window.CKCNumbers.of("E290000001") === 1, null, { timeout: 10000 }).catch(() => {});
  await Z.evaluate(() => window.onUHFTagScanned("E290000001", -30));
  await soft(B.waitForSelector("#reveal:not([hidden])", { timeout: 8000 }), "sticker 1 at the piano tablet: the surprise pops up on the iPhone");
  await shot(Z, "08-zone-tablet"); await shot(B, "09-guest-reveal");
  await B.click("#rvOk");
  await tab(C, "play"); await C.fill("#zoneCode", "STAR"); await C.press("#zoneCode", "Enter");
  await soft(C.waitForSelector("#reveal:not([hidden])", { timeout: 8000 }), "no sticker: the small phone types the code on the garden sign");
  await C.click("#rvOk");

  /* ---------- 14:10  the reader plays up: the host switches stickers off, then on again ---------- */
  act("Switch: stickers off and on mid-event", "14:10–14:40");
  await at(T("14:10"));
  {
    const flip = async (on) => {
      await host.click('#tabs a[data-tab="host"]');
      await host.evaluate(() => { const d = document.getElementById("actTile"); document.querySelectorAll("details.tile[open]").forEach((o) => { if (o !== d) o.open = false; }); d.open = true; });
      const box = host.locator('#acts input[data-act="stickers"]');
      if ((await box.isChecked()) !== on) await box.click();
      await host.waitForFunction((on) => /switched/.test(document.getElementById("actNote").textContent) && document.querySelector('#acts input[data-act="stickers"]').checked === on, on, { timeout: 8000 });
      await host.evaluate(() => { document.getElementById("actTile").open = false; });
    };
    const before = await state();
    const visitsBefore = await B.evaluate(() => fetch("/api/me").then((r) => r.json()).then((m) => m.visits));
    await shot(host, "13a-host-switches");
    await flip(false);
    await soft(Z.waitForFunction(() => document.body.classList.contains("nofid"), null, { timeout: 8000 }), "stickers off: the zone tablet switches live, no reload");
    await Z.waitForSelector("#idle:not(.hidden)", { timeout: 10000 }).catch(() => {});
    check(await Z.isVisible("#pad button") && !/sticker|hold your|card here/i.test(await Z.evaluate(() => document.body.innerText)), "stickers off: the zone tablet shows the number pad and never mentions stickers");
    check(/Buttons only/.test(await Z.textContent("#pill")), "stickers off: the tablet's reader pill says Buttons only");
    await Z.evaluate(() => window.onUHFTagScanned("E290000003", -30)); await Z.waitForTimeout(400);
    check(await Z.isHidden("#show") && await Z.isHidden("#phone"), "stickers off: a stray sticker read does nothing");
    await shot(Z, "13b-zone-no-stickers");
    await soft(B.waitForFunction(() => document.getElementById("famForm").hidden && !document.getElementById("zoneCode").closest("form").hidden, null, { timeout: 8000 }), "stickers off: phones switch live to the typed code only");
    await tab(B, "play"); await B.click('.segs[data-for="play"] button[data-seg="zones"]');
    const zt = await B.innerText("#zonesCard"); await B.click('.segs[data-for="play"] button[data-seg="spirit"]'); await B.waitForTimeout(200);
    check(!/sticker|tap/i.test(zt) && !/sticker|tap/i.test(await B.innerText("#spiritCard")), "stickers off: the phone's zones and spirit cards never mention stickers or tapping");
    await shot(B, "13c-phone-no-stickers");
    const mid = await state();
    check(mid.cheers === before.cheers && JSON.stringify(mid.teams.score) === JSON.stringify(before.teams.score) && mid.spark.stations === before.spark.stations, "switching keeps cheers, team points and lights");
    /* the iPhone's sticker 1 was tapped at the piano; now it types the piano code: the same visit, not a second one */
    await B.fill("#zoneCode", "PIANO"); await B.press("#zoneCode", "Enter");
    await soft(B.waitForSelector("#reveal:not([hidden])", { timeout: 8000 }), "the iPhone types the piano code");
    const after = await state();
    check(after.spark.stations === before.spark.stations && JSON.stringify(after.teams.score) === JSON.stringify(before.teams.score), "typed code after a sticker tap at the same zone does not count twice");
    const visitsAfter = await B.evaluate(() => fetch("/api/me").then((r) => r.json()).then((m) => m.visits));
    check((visitsAfter["1"] || []).filter((v) => v.zone === "piano").length === (visitsBefore["1"] || []).filter((v) => v.zone === "piano").length + 1 && !visitsAfter.me, "it is logged under the same sticker number (second visit, k=2)");
    check(/different zone/.test(await B.textContent("#rvSpirit")), "and the spirit refill isn't given twice for the same zone");
    await B.click("#rvOk");
    /* a typed number on the tablet counts like the same sticker read */
    await Z.click('#pad button[data-k="2"]'); await Z.click('#pad button[data-k="Go"]');
    await soft(Z.waitForSelector("#show:not(.hidden)", { timeout: 8000 }), "the tablet takes a typed number with stickers off");
    check(/Number 2/.test(await Z.textContent("#who")), "and calls it Number 2");
    await Z.click("#done");
    await at(T("14:40"));
    await flip(true);
    await soft(Z.waitForFunction(() => !document.body.classList.contains("nofid"), null, { timeout: 8000 }), "stickers back on: the tablet switches back live");
    check(/Hold your phone sticker/.test(await Z.evaluate(() => document.body.innerText)), "stickers on: the tablet asks for a sticker again");
    await Z.evaluate(() => window.onUHFTagScanned("E290000002", -30));
    await soft(Z.waitForSelector("#show:not(.hidden)", { timeout: 8000 }), "a sticker read works again at once");
    const v2 = await tv.evaluate(() => fetch("/api/state").then((r) => r.json()));
    check(v2.cheers === before.cheers, "cheers unchanged through the switch and back");
    await Z.click("#done");
    await B.waitForFunction(() => !document.getElementById("famForm").hidden, null, { timeout: 8000 }).then(() => check(true, "phones show the sticker form again"), () => check(false, "phones show the sticker form again"));
    check(await B.isVisible("#zoneCode"), "typed sign codes stay available with stickers on");
  }

  /* ---------- 14:45  gather; requests ---------- */
  act("Gather: carol requests", "14:45");
  await at(T("14:45"));
  await B.click(".view[data-view=play] .segs button[data-seg=req]");
  await B.selectOption("#reqPick", { index: 2 }); await B.click("#reqForm button[type=submit]");
  await soft(A.waitForFunction(() => document.querySelectorAll("#wall li").length >= 1, null, { timeout: 8000 }), "a request appears on the other phones' wall");

  /* ---------- 15:00  the recital ---------- */
  act("Recital: Start, cheers, notes", "15:00");
  await at(T("15:00"));
  check(!/Now playing/i.test(await A.textContent("#ncLabel")) && /Not started/.test(await host.textContent("#hsStatus")), "at 3:00, before the host starts, nothing says Now playing and the host card says Not started");
  await host.click('#tabs a[data-tab="host"]'); await host.click("#next");
  check(/Tap again/.test(await host.textContent("#next")) && !/Now playing/i.test(await A.textContent("#ncLabel")), "Start recital asks for a second tap first");
  await host.click("#next");
  await soft(host.waitForFunction(() => /Live: guests see this/.test(document.getElementById("hsStatus").textContent), null, { timeout: 8000 }), "the host card says Live: guests see this");
  await soft(A.waitForFunction(() => /Now playing/i.test(document.getElementById("ncLabel").textContent), null, { timeout: 8000 }), "Start recital: phones show player 1");
  await soft(tv.waitForFunction(() => /Now playing/i.test(document.getElementById("nowLbl").textContent), null, { timeout: 8000 }), "and the TV");
  check((await host.textContent("#hsNow")).trim() === (await A.textContent("#ncName")).trim(), "the Host tab shows the same player");
  await tab(A, "now"); await shot(A, "10-guest-playing"); await shot(tv, "11-tv-playing"); await shot(host, "12-host-runshow");
  const c0 = (await state()).cheers;
  for (const p of [A, B, C]) { await tab(p, "now"); for (let i = 0; i < 3; i++) await p.click("#cheerBtn"); }
  const AP = await page(TABLET_L, "applause-tablet", true); await AP.clock.setFixedTime(T("15:05"));
  await AP.goto(BASE + "/games/applause.html?sim=1#code=" + encodeURIComponent(CODE) + "&host=" + KEY);
  await AP.waitForFunction(() => window.CKC && window.CKC.onTag && document.readyState === "complete", null, { timeout: 15000 });
  await AP.click("#open"); await AP.click("#clap");
  await soft(tv.waitForFunction((c0) => fetch("/api/state").then((r) => r.json()).then((s) => s.cheers >= c0 + 10), c0, { timeout: 10000, polling: 500 }), "9 phone cheers and a tablet clap reach the one room total");
  await tab(B, "more");
  await B.selectOption("#noteTo", { index: 1 }); await B.fill("#noteText", "You were wonderful!"); await B.click("#noteForm button[type=submit]");
  await soft(B.waitForFunction(() => /Sent/.test(document.getElementById("noteMsg").textContent), null, { timeout: 8000 }), "a guest sends a note to player 1 (sealed)");

  act("Recital: Name That Tune", "15:20");
  await at(T("15:20"));
  await host.click('#tabs a[data-tab="host"]'); await host.click("#next"); await host.waitForTimeout(650); await host.click("#next");
  const ans = await host.evaluate(() => { const s = document.getElementById("hgAnswer"); return s.options[s.selectedIndex].text; });
  await host.click("#hgAsk");
  await soft(A.waitForSelector("#jiOpts button", { timeout: 8000 }), "the question pops up on the phones");
  await tab(A, "now"); await shot(A, "13-guest-question");
  await A.locator("#jiOpts button", { hasText: ans }).first().click();
  await C.locator("#jiOpts button").last().click().catch(() => {});
  await host.click("#hgReveal");
  await soft(A.waitForFunction(() => /got it/.test(document.getElementById("jiMsg").textContent), null, { timeout: 8000 }), "the right answer earns a bauble");
  await shot(tv, "14-tv-reveal");
  await host.click("#hgClear");
  await tab(A, "tree");
  await soft(A.waitForSelector("#tray .grabbtn", { timeout: 8000 }), "the bauble can be hung");
  await A.click("#tray .grabbtn");
  await soft(A.waitForSelector("#pTree .spot", { timeout: 8000 }), "spots glow once it is picked up");
  await A.locator("#pTree .spot").nth(10).click();
  await soft(tv.waitForFunction((n) => document.getElementById("tvTree").textContent.includes(n), nickA, { timeout: 8000 }), "it appears on the TV tree with the nickname");

  act("Recital: every player in turn", "15:25–15:55");
  let ok = true;
  for (let i = (await state()).now + 1; i < N; i++) {
    await at(new Date(T("15:25").getTime() + i * 4 * 60000));
    await host.waitForTimeout(650); await host.click("#next"); // taps under 0.6 s apart count as one (double-tap guard)
    const got = await A.waitForFunction((i) => window.CKC && document.getElementById("ncName").textContent.trim() === window.CKC.PERF[i].name, i, { timeout: 8000 }).then(() => true, () => false);
    if (!got) { ok = false; check(false, "phone did not follow to player " + (i + 1)); }
  }
  check(ok, "Next walks the phones through all " + N + " players");

  /* ---------- 16:00  sing-along ---------- */
  act("Sing-along: full-screen words", "16:00");
  await at(T("16:00"));
  await host.waitForTimeout(650); await host.click("#next");
  await soft(A.waitForFunction(() => /sing/i.test(document.getElementById("nowText").textContent), null, { timeout: 8000 }), "phones switch to the sing-along");
  await tab(A, "now"); await A.locator("#ncNext a.btn", { hasText: "Open the words" }).click();
  await A.locator("#carols .carolbtn").first().click(); await A.waitForSelector("#reader:not([hidden])");
  check(await A.evaluate(() => { const r = document.getElementById("reader").getBoundingClientRect(); return r.top <= 0 && r.bottom >= innerHeight; }), "the words fill the screen");
  await A.click("#bigger"); await shot(A, "15-guest-reader");
  await A.click("#rdNext"); check(await A.isVisible("#rdPrev"), "Next carol works");
  await A.goBack(); await A.waitForTimeout(300);
  check(await A.isHidden("#reader") && await A.evaluate(() => scrollY === 0), "Back closes the words, at the top of the list");
  await B.locator("#carols .carolbtn").last().click().catch(async () => { await tab(B, "sing"); await B.locator("#carols .carolbtn").last().click(); });
  await B.waitForSelector("#reader:not([hidden])", { timeout: 5000 }).catch(() => {});
  check(await B.isVisible("#reader"), "the last carol opens full screen on the iPhone too"); await shot(B, "16-iphone-reader-last");
  await B.click("#rdClose");

  /* ---------- 16:40  finish ---------- */
  act("Finish: thank you, star draw, notes, keepsakes", "16:40");
  await at(T("16:40"));
  await host.click('#tabs a[data-tab="host"]'); await host.click("#next");
  await soft(A.waitForFunction(() => /thank/i.test(document.getElementById("ncName").textContent + document.getElementById("nowText").textContent), null, { timeout: 8000 }), "phones show the thank-you");
  await tab(A, "now"); await shot(A, "17-guest-finish");
  await host.click("#hostStar"); await host.click("#hostStar");
  await soft(tv.waitForSelector("#draw:not([hidden])", { timeout: 8000 }), "the star lucky draw runs on the TV");
  await tv.waitForTimeout(1500); await shot(tv, "18-tv-draw");
  await tv.waitForSelector("#draw", { state: "hidden", timeout: 25000 }).catch(() => {});
  for (const p of [A, B, C]) await p.evaluate(() => { const w = document.getElementById("starWin"); if (w && !w.hidden) document.getElementById("swLater").click(); }).catch(() => {}); // the winner's "choose a child" card
  await host.click("#hnOpen");
  await tab(C, "more"); await C.click(".view[data-view=more] .segs button[data-seg=keep]"); await C.click("#keepChips button:nth-child(1)");
  await soft(C.waitForFunction(() => /wonderful/.test(document.getElementById("keepList").textContent), null, { timeout: 8000 }), "after the host opens the notes, player 1's keepsake shows the note");
  await shot(C, "19-keepsake");
  await tab(A, "tree"); await A.click(".view[data-view=tree] .segs button[data-seg=pic]");
  check(await A.isVisible("#treeSave"), "Save our tree picture is there");
  await A.click("#treeSave");
  await soft(A.waitForFunction(() => /Saved|Merry|picture/i.test(document.getElementById("treeSaveMsg").textContent), null, { timeout: 10000 }), "the tree picture saves");

  /* ---------- after midnight ---------- */
  act("After midnight: the afterglow", "00:30, 13 Dec");
  await at(T("00:30", "13"));
  await tab(A, "now"); await A.reload(); await A.waitForSelector("#nowText"); await A.waitForTimeout(800);
  check(await A.evaluate(() => document.body.dataset.stage) === "glow", "the phone shows the afterglow thank-you");
  check(/Thanks for joining/.test(await A.textContent("#ncName")), "Now says Thanks for joining");
  check(await A.isVisible("#cheerBtn"), "Cheer stays on through the afterglow week");
  await shot(A, "20-after");

  act("No page errors", "all day");
  check(!errs.length, "no page errors" + (errs.length ? ": " + errs.slice(0, 4).join(" | ") : ""));

  console.log("\n| Time | Moment | Result | Notes |\n|---|---|---|---|");
  for (const r of results) console.log("| " + r.at + " | " + r.name + " | " + (r.fails.length ? "FAIL" : "PASS") + " | " + r.fails.join("; ") + " |");
  if (SHOTS) fs.writeFileSync(SHOTS + "/rehearsal.json", JSON.stringify(results, null, 1));
  const bad = results.filter((r) => r.fails.length).length;
  console.log(bad ? bad + " moments failed" : "Dress rehearsal passed");
  await browser.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
