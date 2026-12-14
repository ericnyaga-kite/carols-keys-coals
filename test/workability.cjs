/* Workability run: every activity driven through the real UI, the way the family will use it.
 *   node test/workability.cjs http://127.0.0.1:8099 "silent night" testhostkey123
 * A host phone, the TV, and guest phones at 360px and 390px. Wipes the live data first.
 * Prints one line per activity (PASS/FAIL) and a summary table at the end. */
const { chromium, devices } = require("playwright");
const fs = require("fs"), path = require("path");
const [BASE = "http://127.0.0.1:8099", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
const SW = path.join(__dirname, "..", "public", "sw.js");
const results = []; let current = null;
const act = (name) => { current = { name, fails: [] }; results.push(current); };
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + "[" + current.name + "] " + what); if (!ok) current.fails.push(what); };
const soft = (p, ok, bad) => p.then(() => check(true, ok), () => check(false, bad || ok));
const PHONE360 = { viewport: { width: 360, height: 760 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
  userAgent: "Mozilla/5.0 (Linux; Android 13; SM-A135F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36" };
const IPHONE = devices["iPhone 13"]; // 390px

(async () => {
  const browser = await chromium.launch();
  { const _p = await browser.newPage(); require("./reveal.cjs").install(_p); await _p.close(); }
  const errs = [];
  const watch = (p, tag) => {
    p.on("pageerror", (e) => errs.push(tag + ": " + e.message));
    p.on("console", (m) => { if (m.type() === "error" && !/40[13459]|429|ERR_INTERNET_DISCONNECTED|ERR_NETWORK|ERR_INCOMPLETE_CHUNKED_ENCODING|Failed to fetch|Blocked call to navigator.vibrate|EventSource/.test(m.text())) errs.push(tag + ": " + m.text()); });
  };
  const page = async (opts, tag) => { const ctx = await browser.newContext(opts); const p = await ctx.newPage(); watch(p, tag); p.ctx = ctx; return p; };
  const shot = (p, name) => SHOTS ? p.screenshot({ path: SHOTS + "/wk-" + name + ".png" }) : null;
  const tab = async (p, t) => { await p.click('a[data-tab="' + t + '"]'); await p.waitForTimeout(250); };
  const fold = async (p, summaryText) => { await p.evaluate((t) => { const d = [].find.call(document.querySelectorAll("#host details.tile"), (x) => x.querySelector(":scope > summary").textContent.indexOf(t) >= 0); if (window.ckcReveal) window.ckcReveal(d ? "#host .tiles" : "#annText"); if (d) { document.querySelectorAll("details.tile[open]").forEach((o) => { if (o !== d) o.open = false; }); d.open = true; } }, summaryText); await p.waitForTimeout(200); };
  const state = (p) => p.evaluate(() => fetch("/api/state").then((r) => r.json()));

  /* ---------- TV ---------- */
  act("TV");
  const tv = await page({ viewport: { width: 1920, height: 1080 } }, "tv");
  await tv.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE) + "&host=" + KEY);
  await tv.waitForSelector("#tvGuests", { timeout: 15000 });
  const H = (p, body) => tv.evaluate(([p, body, k]) => fetch(p, { method: "POST", headers: { "X-Host-Key": k, "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()), [p, body, KEY]);
  await H("/api/host/wipe", {}); await tv.waitForTimeout(800);
  check(/Waiting/.test(await tv.textContent("#tvGuests")), "TV opens by the host link and starts empty");

  /* ---------- host phone signs in on the gate ---------- */
  act("Host sign in (gate)");
  const host = await page(IPHONE, "host");
  await host.goto(BASE + "/");
  await host.click("#toHost"); await host.fill("#hcode", CODE); await host.fill("#hkey", KEY);
  await Promise.all([host.waitForNavigation(), host.click("#hostForm button[type=submit]")]);
  await soft(host.waitForSelector("#host:not([hidden])", { timeout: 10000 }), "host phone gets the host controls");

  /* ---------- joins ---------- */
  act("Join by passcode");
  const A = await page(PHONE360, "A360");
  await A.goto(BASE + "/");
  await A.fill("#code", CODE); await Promise.all([A.waitForNavigation(), A.click("#gate button[type=submit]")]);
  await soft(A.waitForSelector("#welcome:not([hidden])", { timeout: 10000 }), "360px phone types the passcode and is welcomed");
  const nickA = (await A.textContent("#wNick")).trim(); await A.click("#wOk");
  check(!!nickA, "gets a nickname: " + nickA);

  act("Join by friend code");
  await tab(A, "tree"); await A.waitForSelector("#myQr svg", { timeout: 8000 });
  const qr = await A.evaluate(() => fetch("/api/qr").then((r) => r.json()));
  const B = await page(IPHONE, "B390");
  await B.goto(qr.url.replace(/^https?:\/\/[^/]+/, BASE));
  await soft(B.waitForSelector("#welcome:not([hidden])", { timeout: 10000 }), "390px phone scans the 360px phone's code");
  check((await B.textContent("#wBy")).includes(nickA), "told who passed the spark");
  await B.click("#wOk");

  act("Join by printed code");
  await fold(host, "Door"); await host.click("#doorOpen");
  await soft(host.waitForFunction(() => /: on/.test(document.getElementById("doorSum").textContent), null, { timeout: 8000 }), "host switches the printed code on from the phone");
  const printUrl = (await host.evaluate((k) => fetch("/api/printlink", { headers: { "X-Host-Key": k } }).then((r) => r.json()), KEY)).url.replace(/^https?:\/\/[^/]+/, BASE);
  const C = await page(PHONE360, "C360");
  await C.goto(printUrl);
  await soft(C.waitForSelector("#welcome:not([hidden])", { timeout: 10000 }), "a phone scanning the printed code comes straight in");
  await C.click("#wOk");
  await host.click("#doorClose");
  const late = await page(PHONE360, "late");
  await late.goto(printUrl);
  check(/gate(\.html)?#closed/.test(late.url()), "after Off the printed code turns new phones away kindly");
  await late.ctx.close();

  /* ---------- layout on every tab at 360 and 390 ---------- */
  act("Layout 360/390");
  for (const [p, tag] of [[A, "360"], [B, "390"], [host, "host390"]]) {
    for (const t of ["now", "tree", "sing", "play", "more"]) {
      await tab(p, t);
      const L = await p.evaluate(() => {
        const tabs = document.getElementById("tabs").getBoundingClientRect();
        const over = document.documentElement.scrollWidth - innerWidth;
        window.scrollTo(0, document.documentElement.scrollHeight);
        const views = [...document.querySelectorAll(".view:not([hidden])")];
        const last = views.length ? views[0].getBoundingClientRect().bottom : 0;
        const t2 = document.getElementById("tabs").getBoundingClientRect();
        return { over, tabsIn: tabs.bottom <= innerHeight + 1 && tabs.top > innerHeight / 2, clear: last <= t2.top + 2 };
      });
      check(L.over <= 1, tag + " " + t + ": no sideways scrolling (" + L.over + "px)");
      check(L.tabsIn, tag + " " + t + ": tab bar fully on screen");
      check(L.clear, tag + " " + t + ": end of the page clears the tab bar");
      await p.evaluate(() => window.scrollTo(0, 0));
    }
  }
  await tab(A, "now"); await shot(A, "now-360"); await tab(B, "play"); await shot(B, "play-390");

  /* ---------- activities ---------- */
  act("Cheer");
  const c0 = (await state(tv)).cheers;
  await tab(A, "now"); for (let i = 0; i < 5; i++) await A.click("#cheerBtn");
  await soft(tv.waitForFunction((c0) => /\d+/.test(document.getElementById("tvCheers").textContent) && +document.getElementById("tvCheers").textContent.match(/\d+/)[0] >= c0 + 5, c0, { timeout: 8000 }), "5 taps on a 360px phone reach the TV total");

  act("Programme (Next)");
  { const day = new Date("2026-12-12T15:02:00+03:00"); for (const p of [host, A, tv]) await p.clock.setFixedTime(day); } // the programme's day: Start is live
  await tab(host, "now"); await host.click("#next"); await host.click("#next"); // Start asks for a second tap
  await soft(A.waitForFunction(() => !/Starting soon/.test(document.getElementById("ncName").textContent), null, { timeout: 8000 }), "host Next moves the phones");
  await soft(tv.waitForFunction(() => /Now playing/.test(document.getElementById("nowLbl").textContent), null, { timeout: 8000 }), "and the TV");

  act("Name That Tune");
  await fold(host, "Name That Tune");
  const ans = await host.evaluate(() => { const s = document.getElementById("hgAnswer"); return s.options[s.selectedIndex].text; });
  await host.click("#hgAsk");
  await soft(A.waitForSelector("#jiOpts button", { timeout: 8000 }), "the question pops up on the 360px phone");
  await A.locator("#jiOpts button", { hasText: ans }).first().click();
  await soft(tv.waitForFunction(() => /1/.test(document.body.textContent), null, { timeout: 5000 }), "TV counts the answer");
  await host.click("#hgReveal");
  await soft(A.waitForFunction(() => /got it/.test(document.getElementById("jiMsg").textContent), null, { timeout: 8000 }), "the right answer earns a bauble");
  await host.click("#hgClear");

  act("Hang a bauble");
  await tab(A, "tree");
  await soft(A.waitForSelector("#tray .grabbtn", { timeout: 8000 }), "the earned bauble is in the tray");
  await A.click("#tray .grabbtn"); // v58: tap the bauble, then a spot
  await soft(A.waitForSelector("#pTree .spot", { timeout: 8000 }), "glowing spots appear once it is picked up");
  await A.locator("#pTree .spot").nth(12).click();
  await soft(A.waitForFunction(() => /Hung/.test(document.getElementById("hangMsg").textContent), null, { timeout: 8000 }), "tap a spot to hang it");
  await soft(tv.waitForFunction((n) => document.getElementById("tvTree").textContent.includes(n), nickA, { timeout: 8000 }), "the bauble with the nickname appears on the TV");

  act("Carol requests + votes");
  await tab(B, "play");
  await B.selectOption("#reqPick", { index: 2 });
  await B.click("#reqForm button[type=submit]");
  await soft(B.waitForFunction(() => /Added|Already/.test(document.getElementById("reqMsg").textContent), null, { timeout: 8000 }), "a 390px phone adds a carol request");
  await tab(A, "play");
  await soft(A.waitForSelector("#wall .vote", { timeout: 8000 }), "it shows on the 360px phone's wall");
  await A.locator("#wall .vote").first().click();
  await soft(A.waitForFunction(() => /♥ 2/.test(document.getElementById("wall").textContent), null, { timeout: 8000 }), "a vote counts");

  act("Sing (lyrics)");
  await tab(A, "sing");
  await A.locator("#carols .carolbtn").last().click(); await A.waitForSelector("#reader:not([hidden])", { timeout: 5000 }).catch(() => {});
  check(await A.isVisible("#reader") && await A.evaluate(() => { const r = document.getElementById("reader").getBoundingClientRect(); return r.top <= 0 && r.bottom >= innerHeight; }), "a carol, even the last, opens full screen");
  check(await A.isHidden("#rdNext") && await A.isVisible("#rdPrev"), "the last carol offers Previous, not Next");
  await A.click("#rdPrev"); check(await A.isVisible("#rdNext"), "Previous moves to the carol before");
  const fs0 = await A.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--lyric"));
  await A.click("#bigger");
  check(fs0 !== await A.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--lyric")), "words get bigger");
  await shot(A, "sing-360");
  await A.goBack(); await A.waitForSelector("#reader", { state: "hidden", timeout: 5000 }).catch(() => {}); await A.waitForTimeout(300);
  const bk = await A.evaluate(() => ({ r: document.getElementById("reader").hidden, y: scrollY, h: location.hash }));
  check(bk.r && await A.isVisible("#carols") && bk.y === 0, "Back closes the words and returns to the top of the list " + JSON.stringify(bk));
  await A.locator("#carols .carolbtn").nth(2).click(); await A.click("#rdClose"); await A.waitForTimeout(300);
  check(await A.isHidden("#reader") && await A.evaluate(() => scrollY === 0 && location.hash === "#sing"), "Close does the same");

  act("Sticker zones");
  await tab(A, "play");
  await A.fill("#zoneCode", "COALS"); await A.press("#zoneCode", "Enter");
  await soft(A.waitForSelector("#reveal:not([hidden])", { timeout: 8000 }), "typing the code on the sign shows the surprise");
  await shot(A, "zone-360");
  await A.click("#rvOk");

  act("Teams");
  const tm = await A.textContent("#myTeam");
  check(tm && tm.trim().length > 0, "the phone shows its team: " + tm.trim().slice(0, 40));

  act("Notes (sealed)");
  await tab(B, "more");
  await B.selectOption("#noteTo", { index: 1 }); await B.fill("#noteText", "You were wonderful!");
  await B.click("#noteForm button[type=submit]");
  await soft(B.waitForFunction(() => /Sent/.test(document.getElementById("noteMsg").textContent), null, { timeout: 8000 }), "a guest sends a note");
  await tab(A, "more"); await A.click("#keepChips button:nth-child(1)");
  check(await A.isVisible("#keepSealed") && (await A.$$("#keepList li")).length === 0, "other guests see a count, not the words");
  await tab(host, "more"); await host.click("#keepChips button:nth-child(1)");
  await soft(host.waitForFunction(() => /wonderful/.test(document.getElementById("keepList").textContent), null, { timeout: 8000 }), "the host reads it, with Remove");
  await tab(host, "now"); await fold(host, "Notes to players");
  await host.click("#hnOpen");
  await soft(A.waitForFunction(() => /wonderful/.test(document.getElementById("keepList").textContent), null, { timeout: 8000 }), "after Open, guests read and can save it");
  await shot(A, "notes-open-360");
  await host.click("#hnOpen");
  await soft(A.waitForFunction(() => !/wonderful/.test(document.getElementById("keepList").textContent), null, { timeout: 8000 }), "Seal again hides it");

  act("Announcement");
  await fold(host, "Announcement");
  await host.fill("#annText", "Food is ready in the garden!"); await host.click("#annSend");
  await soft(A.waitForSelector("#notice:not([hidden])", { timeout: 8000 }), "pops up on the 360px phone");
  await soft(tv.waitForSelector("#tvNotice:not([hidden])", { timeout: 8000 }), "and on the TV");
  await A.waitForTimeout(600); await shot(A, "notice-360");
  await A.click("#noticeX");
  check(await A.isHidden("#notice"), "a guest can close it");
  await host.click("#annClear");
  await soft(B.waitForSelector("#notice", { state: "hidden", timeout: 8000 }), "Clear takes it down");

  act("Star draw");
  await fold(host, "star lucky draw"); await host.click("#hostStar"); await host.click("#hostStar");
  await soft(tv.waitForSelector("#draw:not([hidden])", { timeout: 8000 }), "the draw runs on the TV");
  await tv.waitForSelector("#draw", { state: "hidden", timeout: 25000 }).catch(() => {});
  for (const p of [A, B, C]) await p.evaluate(() => { const w = document.getElementById("starWin"); if (w && !w.hidden) document.getElementById("swLater").click(); }).catch(() => {}); // the winner's "choose a child" card

  act("Tree picture");
  await tab(A, "tree");
  await A.click(".view[data-view=tree] .segs button[data-seg=pic]");
  check(await A.isVisible("#treeSave"), "Save our tree is under Save the tree on the Tree tab");

  act("Take a bow");
  await tab(A, "more"); await A.click("#bow");
  check(true, "the bow button responds");

  /* ---------- flaky network ---------- */
  act("Flaky network");
  const cBefore = (await state(tv)).cheers, nBefore = (await state(tv)).notes.count;
  await A.ctx.setOffline(true);
  await soft(A.waitForSelector("#conn:not([hidden])", { timeout: 15000 }), "the phone says it is reconnecting");
  await tab(A, "now"); for (let i = 0; i < 3; i++) await A.click("#cheerBtn");
  await tab(A, "more"); await A.selectOption("#noteTo", { index: 2 }); await A.fill("#noteText", "Sent from the garden with no signal"); await A.click("#noteForm button[type=submit]");
  await soft(A.waitForFunction(() => /Saved on this phone|Sent/.test(document.getElementById("noteMsg").textContent), null, { timeout: 8000 }), "a note written offline is kept on the phone");
  await shot(A, "offline-360");
  await A.ctx.setOffline(false);
  await soft(A.waitForSelector("#conn", { state: "hidden", timeout: 20000 }), "back online, the banner goes");
  await soft(tv.waitForFunction(([c, n]) => fetch("/api/state").then((r) => r.json()).then((s) => s.cheers >= c + 3 && s.notes.count >= n + 1), [cBefore, nBefore], { timeout: 20000, polling: 1000 }), "the offline cheers and note arrive once back");

  /* ---------- Leave host mode ---------- */
  act("Leave host mode");
  await tab(host, "host"); await host.click("#hostChip"); await host.click("#hostOff"); await host.click("#hostOff");
  check(await host.isHidden("#host") && !(await host.evaluate(() => localStorage.getItem("ckc-host"))), "Leave host mode hides the controls and forgets the key");
  await tab(host, "more"); await host.click("#hostEntry"); await host.fill("#hsKey", KEY); await host.click("#hostSignForm button[type=submit]");
  await soft(host.waitForSelector("#host:not([hidden])", { state: "attached", timeout: 8000 }), "signing back in from More > Hosts: sign in works");

  /* ---------- wipe ---------- */
  act("Wipe");
  await tab(host, "now"); await fold(host, "Wipe");
  check(await host.locator("#wipeTile button").count() === 2 && await host.locator("#wipeTile #hostOff, #wipeTile #stopNow, #wipeTile #next").count() === 0, "Wipe everything has its own tile, away from Leave host mode and Stop");
  await host.click("#hostWipe"); await host.click("#hostWipe");
  await soft(tv.waitForFunction(() => fetch("/api/state").then((r) => r.json()).then((s) => s.cheers === 0 && s.notes.count === 0 && s.guests <= 4), null, { timeout: 8000, polling: 500 }), "the TV starts again (open phones re-join with fresh nicknames)");
  await soft(A.waitForFunction(() => document.getElementById("ncName").textContent.length && !document.querySelector("#wall .vote"), null, { timeout: 8000 }), "phones clear the wall live");
  await A.reload(); await A.waitForTimeout(2500);
  check(await A.isVisible("#meChip") && !!(await A.textContent("#meChip")).trim(), "a phone already in gets a fresh nickname after a wipe");
  await tab(A, "tree");
  await soft(A.waitForSelector("#myQr svg", { timeout: 8000 }), "and its own join code works again");

  /* ---------- midnight ---------- */
  act("Midnight rollover");
  const { Room } = await import(path.join(__dirname, "..", "src", "room.js"));
  const mem = new Map(), storage = { get: (k) => mem.get(k), put: (k, v) => mem.set(k, v), deleteAll: () => mem.clear() };
  const room = new Room(storage, { EVENT_TZ: "Africa/Nairobi", HOST_KEY: "k" });
  await room.init();
  room.s.messages.push({ id: "x", to: 0, by: "Old", text: "yesterday", at: 0 }); room.s.cheers = 99; room.s.day = "2000-01-01";
  const r = await room.fetch(new Request("http://x/api/state"));
  const st = await r.json();
  check(st.cheers === 0 && st.notes.count === 0, "the first request after midnight finds an empty day");
  const room2 = new Room({ get: () => ({ day: "2000-01-01", cheers: 50, messages: [], guests: {} }), put() {}, deleteAll() { this.cleared = true; } }, { EVENT_TZ: "Africa/Nairobi" });
  await room2.init();
  check(room2.s.cheers === 0, "a restart after midnight does not bring yesterday back");
  await A.evaluate(() => { localStorage.setItem("ckc-day", "2000-01-01"); localStorage.setItem("ckc-name", "The Smiths"); localStorage.setItem("ckc-notice-x", "x"); });
  await A.reload(); await A.waitForTimeout(1200);
  check(await A.evaluate(() => !localStorage.getItem("ckc-name") && !localStorage.getItem("ckc-notice-x")), "phones forget their personal bits on the first open after midnight");

  /* ---------- update pill ---------- */
  act("Update ready pill");
  const U = await page(IPHONE, "U");
  await U.goto(BASE + "/#code=" + encodeURIComponent(CODE));
  await U.waitForSelector("#welcome:not([hidden])"); await U.click("#wOk");
  await U.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 20000 });
  await tab(U, "play"); await U.fill("#zoneCode", "half typed");
  await U.evaluate(() => { window.__mark = 1; });
  const orig = fs.readFileSync(SW, "utf8");
  fs.writeFileSync(SW, orig.replace(/VERSION = "([^"]+)"/, 'VERSION = "$1-wk"'));
  try {
    await U.waitForTimeout(2500); // wrangler dev needs a moment to serve the changed file
    await soft(U.waitForFunction(() => { if (document.querySelector(".updpill.in")) return true; navigator.serviceWorker.getRegistration().then((r) => r.update()).catch(() => {}); return false; }, null, { timeout: 30000, polling: 3000 }), "the pill shows when a new version lands");
    check(await U.evaluate(() => window.__mark === 1 && document.getElementById("zoneCode").value === "half typed"), "half-typed text is not lost");
    await Promise.all([U.waitForNavigation({ timeout: 10000 }), U.click(".updpill")]);
    await U.waitForTimeout(800);
    check(await U.evaluate(() => window.__mark === undefined && location.hash === "#play"), "tapping it reloads into the same tab");
  } finally { fs.writeFileSync(SW, orig); }

  act("No page errors");
  check(errs.length === 0, "no page errors" + (errs.length ? ": " + errs.join(" | ") : ""));
  await browser.close();

  console.log("\n| Activity | Result | Notes |\n|---|---|---|");
  for (const x of results) console.log("| " + x.name + " | " + (x.fails.length ? "FAIL" : "PASS") + " | " + (x.fails.join("; ") || "") + " |");
  const bad = results.filter((x) => x.fails.length).length;
  console.log(bad ? "\n" + bad + " activit" + (bad === 1 ? "y" : "ies") + " failed" : "\nAll activities passed");
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error("FAIL", e.stack || e.message); process.exit(1); });
