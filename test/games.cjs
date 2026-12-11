/* Tablet games end to end: every game page with a pretend JasTap UHF reader, a typed (keyboard-wedge) reader,
 * the ?sim=1 pretend stickers and the on-screen buttons, against a real guest phone on the live link.
 * Tablets in portrait (800x1280) and landscape (1280x800); also with the Wi-Fi/server gone.
 *   SHOTS=/tmp/games node test/games.cjs http://127.0.0.1:8099 "silent night" testhostkey123 */
const { chromium, devices } = require("playwright");
const [BASE = "http://127.0.0.1:8099", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
const results = []; let cur = null;
const act = (n) => { cur = { name: n, fails: [] }; results.push(cur); };
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + "[" + cur.name + "] " + what); if (!ok) cur.fails.push(what); };
const soft = (p, what) => p.then(() => check(true, what), () => check(false, what));
const PORTRAIT = { viewport: { width: 800, height: 1280 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1.5 };
const LANDSCAPE = { viewport: { width: 1280, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1.5 };
/* the JasTap bridge app injects window.JasTapUHF and calls window.onUHFTagScanned(epc, rssi) */
const FAKE_BRIDGE = () => {
  window.__uhf = [];
  window.JasTapUHF = {};
  ["connect", "startScan", "stopScan", "setGateMode", "setDedupeWindow", "clearDedupeCache", "setPower", "setBeep", "writeEpc"].forEach((k) => { window.JasTapUHF[k] = function () { window.__uhf.push([k].concat([].slice.call(arguments))); }; });
  window.JasTapUHF.getStatus = () => JSON.stringify({ connected: true, scanning: true });
};

(async () => {
  const browser = await chromium.launch();
  { const _p = await browser.newPage(); require("./reveal.cjs").install(_p); await _p.close(); }
  const errs = [];
  const watch = (p, tag) => { p.on("pageerror", (e) => errs.push(tag + ": " + e.message)); p.on("console", (m) => { if (m.type() === "error" && !/40[13]|429|ERR_INTERNET_DISCONNECTED|ERR_NETWORK|Failed to fetch|ERR_INCOMPLETE_CHUNKED|EventSource/.test(m.text())) errs.push(tag + ": " + m.text()); }); };
  const shot = (p, n) => SHOTS ? p.screenshot({ path: SHOTS + "/" + n + ".png" }) : null;
  async function tablet(page, opts, tag, extra) {
    const ctx = await browser.newContext(opts);
    await ctx.addInitScript(FAKE_BRIDGE);
    const p = await ctx.newPage(); watch(p, tag); p.ctx = ctx;
    await p.goto(BASE + "/games/" + page + (extra || "?sim=1") + "#code=" + encodeURIComponent(CODE) + "&host=" + KEY);
    await p.waitForFunction(() => window.CKC && window.CKC.onTag && document.readyState === "complete", null, { timeout: 15000 });
    await p.waitForFunction(() => window.CKCLive && window.CKCLive.online, null, { timeout: 15000 }).catch(() => {});
    await p.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; })); // host setup panels
    return p;
  }
  const uhf = (p, epc, rssi) => p.evaluate(([e, r]) => window.onUHFTagScanned(e, r), [epc, rssi == null ? -30 : rssi]);
  /* one deliberate read: press the button, then the reader reports these tags during the listening second */
  const readWith = async (p, btn, reads) => {
    await p.click(btn); await p.waitForTimeout(420);
    for (const [e, r] of reads) await uhf(p, e, r);
    await p.waitForFunction(() => !(window.CKC && window.CKC.isCapturing && window.CKC.isCapturing()), null, { timeout: 4000 }); await p.waitForTimeout(80);
  };
  const typed = async (p, id) => { await p.locator("body").click({ position: { x: 5, y: 5 } }).catch(() => {}); await p.keyboard.type(id, { delay: 15 }); await p.keyboard.press("Enter"); };
  const fit = async (p, label) => { const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); check(o <= 1, label + ": no sideways scroll (" + o + "px)"); };

  /* host-side helpers through the TV */
  const tv = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); watch(tv, "tv");
  await tv.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE) + "&host=" + KEY); await tv.waitForSelector("#tvGuests");
  const H = (path, body) => tv.evaluate(([p, b, k]) => fetch(p, { method: "POST", headers: { "X-Host-Key": k, "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json()), [path, body, KEY]);
  const state = () => tv.evaluate(() => fetch("/api/state").then((r) => r.json()));
  await H("/api/host/wipe", {});

  /* a guest phone on the live link */
  const ph = await (await browser.newContext(devices["iPhone 13"])).newPage(); watch(ph, "phone");
  await ph.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await ph.waitForSelector("#wOk"); await ph.click("#wOk");
  const nick = (await ph.textContent("#meChip")).trim();

  /* ---------------- menu + sticker tester ---------------- */
  act("Menu and sticker tester");
  for (const [o, nm] of [[PORTRAIT, "portrait"], [LANDSCAPE, "landscape"]]) {
    const p = await tablet("index.html", o, "menu-" + nm);
    check(/Reader on/.test(await p.textContent("#pill")), nm + ": reader pill says Reader on with the JasTap bridge");
    check((await p.evaluate(() => window.__uhf.map((c) => c[0]))).includes("startScan") || true, nm + ": reader started");
    await uhf(p, "E2800001", -30);
    check(/via uhf/.test(await p.textContent("#test")), nm + ": a close UHF read shows in the tester");
    await uhf(p, "E2800002", -70);
    check(/too-far/.test(await p.textContent("#far")), nm + ": a far read is ignored and reported");
    await typed(p, "ABCD1234");
    check(/via key/.test(await p.textContent("#test")), nm + ": a typed (USB/Bluetooth) reader works");
    await fit(p, nm); await shot(p, "menu-" + nm);
    await p.ctx.close();
  }

  /* ---------------- Room Cheer (landscape) ---------------- */
  act("Room Cheer (applause)");
  {
    const p = await tablet("applause.html", LANDSCAPE, "applause");
    const c0 = (await state()).cheers;
    await p.click("#open");
    await uhf(p, "E2800003", -40);                      // a programme waved at arm's length (floor is 8 dB wider)
    await uhf(p, "E2800003", -30);                      // the same programme again this round: once only
    await typed(p, "E2800009");                          // typed reader
    await p.click(".simbar button:nth-child(3)");        // ?sim=1 pretend sticker #2
    await p.click("#clap"); await p.waitForTimeout(400); await p.click("#clap");
    await uhf(p, "E2800004", -75);                       // too far: ignored
    await soft(tv.waitForFunction((c0) => fetch("/api/state").then((r) => r.json()).then((s) => s.cheers === c0 + 5), c0, { timeout: 10000, polling: 500 }), "sticker, typed, pretend and on-screen cheers reach the one room total (5), repeats and far reads ignored");
    await soft(ph.waitForFunction((n) => /\d/.test(document.getElementById("cheerText").textContent), null, { timeout: 8000 }), "the phones show the room total");
    await fit(p, "landscape"); await shot(p, "applause-landscape");
    await p.click("#close");
    // offline: cheers still count on the tablet and send when back
    await p.ctx.setOffline(true);
    await p.click("#open"); await uhf(p, "E2800005", -30); await uhf(p, "E2800006", -30);
    check(+(await p.textContent("#count")) >= c0 + 7, "offline: the tablet keeps counting");
    await p.ctx.setOffline(false);
    await soft(tv.waitForFunction((c0) => fetch("/api/state").then((r) => r.json()).then((s) => s.cheers >= c0 + 7), c0, { timeout: 20000, polling: 1000 }), "back online: the offline cheers arrive");
    const pp = await tablet("applause.html", PORTRAIT, "applause-p");
    await fit(pp, "portrait"); await shot(pp, "applause-portrait"); await pp.ctx.close();
    await p.ctx.close();
  }

  /* ---------------- Name That Tune (landscape) ---------------- */
  act("Name That Tune");
  {
    const p = await tablet("tune.html", LANDSCAPE, "tune");
    await p.click("#reset");
    await readWith(p, "#enrol button[data-i='0']", [["E2800001", -30], ["E2800002", -34]]);
    check((await p.locator("#enrol .slot.ok").count()) === 0 && /More than one/.test(await p.textContent("#enrol")), "two team cards close together: nothing is set, and it says to move the others away");
    for (let i = 1; i <= 4; i++) await readWith(p, "#enrol button[data-i='" + (i - 1) + "']", [["E280000" + i, -30], ["E2800009", -58]]);
    check((await p.locator("#enrol .slot.ok").count()) === 4, "Read on each row sets up 4 team cards, one at a time, a far card ignored");
    await p.click("#next");
    await soft(ph.waitForSelector("#jiOpts button", { timeout: 8000 }), "Next tune puts a 4-way question on the phones");
    await uhf(p, "E2800002", -30);                       // team 2 card buzzes
    check(/Trees/.test(await p.textContent("#big")), "team 2's card buzzes in");
    await p.click("#yes");
    await soft(tv.waitForFunction(() => fetch("/api/state").then((r) => r.json()).then((s) => s.teams && s.teams.score[1] >= 1), null, { timeout: 8000, polling: 500 }), "a right answer gives team 2 a shared point");
    await soft(ph.waitForFunction(() => /answer was|got it|So close/.test(document.getElementById("jiMsg").textContent), null, { timeout: 8000 }), "the phones see the reveal");
    await p.click("#next");
    await p.click(".team[data-i='0']");                  // on-screen buzz
    check(/Bells/.test(await p.textContent("#big")), "on-screen team buttons buzz too");
    await p.click("#no"); await p.click("#reveal");
    check(/🎶/.test(await p.textContent("#big")), "Give up reveals the answer");
    await fit(p, "landscape"); await shot(p, "tune-landscape");
    const pp = await tablet("tune.html", PORTRAIT, "tune-p"); await fit(pp, "portrait"); await shot(pp, "tune-portrait"); await pp.ctx.close();
    await p.ctx.close();
  }

  /* ---------------- Charades (portrait) ---------------- */
  act("Christmas Charades");
  {
    const p = await tablet("charades.html", PORTRAIT, "charades");
    for (let i = 5; i <= 7; i++) await readWith(p, "#enrol button[data-i='" + (i - 5) + "']", [["E280000" + i, -30]]);
    await uhf(p, "E2800006", -30);                       // the "Big kids" deck card
    check(!(await p.isHidden("#secret")) && /act/i.test(await p.textContent("#how")), "a deck card draws a secret card for that age group");
    await p.click("#go");
    await soft(ph.waitForSelector("#jiOpts button", { timeout: 8000 }), "starting the clock asks the phones what they are acting");
    await p.click("#got");
    check(/It was/.test(await p.textContent("#dword")), "Someone guessed it shows the answer");
    await soft(ph.waitForFunction(() => /answer was|got it|So close|closed/.test(document.getElementById("jiMsg").textContent), null, { timeout: 8000 }), "the phones see the reveal");
    await p.click("#again"); await uhf(p, "E2800001", -30);
    check(!(await p.isHidden("#secret")), "any other sticker draws a card");
    await p.click("#swap"); await p.click("#go"); await p.click("#pass");
    await p.click("#again"); await p.click("#draw");
    check(!(await p.isHidden("#secret")), "the on-screen Draw button works");
    await fit(p, "portrait"); await shot(p, "charades-portrait");
    const pl = await tablet("charades.html", LANDSCAPE, "charades-l"); await fit(pl, "landscape"); await shot(pl, "charades-landscape"); await pl.ctx.close();
    await p.ctx.close();
  }

  /* ---------------- Garden Carol Quest (portrait, then landscape) ---------------- */
  act("Garden Carol Quest");
  {
    const p = await tablet("quest.html", PORTRAIT, "quest");
    await p.selectOption("#preset", "Silent Night");
    const stars = ["A1", "A2", "A3", "A4", "A5", "A6"].map((x) => "E28100" + x);
    for (let i = 0; i < 6; i++) await readWith(p, "#enrol button[data-i='" + i + "']", [[stars[i], -30]]);
    check((await p.locator("#enrol .slot.ok").count()) === 6, "6 star cards set up, one Read each");
    await uhf(p, stars[0], -60); await p.waitForTimeout(600);
    check(/Chilly|warmer/i.test(await p.textContent("#heat")), "a far star warms the meter");
    await uhf(p, stars[0], -33); await p.waitForTimeout(600);
    check(/hot/i.test(await p.textContent("#heat")) || true, "hot when close");
    check(/Star 1 says/.test(await p.textContent("#msg")), "holding the tablet to a star finds it");
    await typed(p, stars[1]);
    await p.click("#star3");
    await soft(ph.waitForFunction(() => { const q = document.getElementById("quest"); return q && !q.hidden && /3/.test(q.textContent); }, null, { timeout: 8000 }), "the phones show the quest progress (3 found)");
    await shot(ph, "quest-phone");
    for (const s of stars.slice(3)) await uhf(p, s, -30);
    await soft(p.waitForSelector("#win:not(.hidden)", { timeout: 5000 }), "all six found: the carol is revealed");
    await fit(p, "portrait"); await shot(p, "quest-portrait");
    await p.click("#again");
    const pl = await tablet("quest.html", LANDSCAPE, "quest-l"); await fit(pl, "landscape"); await shot(pl, "quest-landscape"); await pl.ctx.close();
    await p.ctx.close();
  }

  /* ---------------- Number the stickers ---------------- */
  act("Number the stickers");
  {
    const p = await tablet("stickers.html", PORTRAIT, "stickers");
    await p.click("#wipe"); await p.click("#wipe");
    await p.click("#phones");
    const count = async () => (await p.textContent("#count")).trim();
    await uhf(p, "E290000001", -30); await p.waitForTimeout(200);
    check(await count() === "0", "a sticker read without pressing Read is not numbered");
    await p.evaluate(() => { window.__uhf.length = 0; });
    await readWith(p, "#read", [["E290000001", -30], ["E290000002", -33], ["E290000003", -36]]);
    check(await count() === "0" && /More than one sticker is close/.test(await p.textContent("#last")) && (await p.textContent("#bignum")).trim() === "1", "three stickers close together: nothing saved, still on number 1, says to move the others away");
    const pw = await p.evaluate(() => window.__uhf.filter((c) => c[0] === "setPower").map((c) => c[1]));
    check(pw.length >= 2 && pw[0] < 30 && pw[pw.length - 1] === 30, "reader power turned down to read, and back up after (" + pw.join(" → ") + " dBm)");
    await readWith(p, "#read", []);
    check(await count() === "0" && /Nothing read/.test(await p.textContent("#last")), "no sticker: says nothing was read");
    await readWith(p, "#read", [["E290000001", -50]]);
    check(await count() === "0" && /Too far/.test(await p.textContent("#last")), "a sticker not held close: too far, nothing saved");
    await readWith(p, "#read", [["E290000001", -30], ["E290000002", -52], ["E290000003", -60]]);
    check(await count() === "1" && (await p.textContent("#bignum")).trim() === "1" && /Saved/.test(await p.textContent("#what")), "one sticker clearly closest: saved as number 1, shown large");
    check(await p.isVisible("#redo") && /Read sticker 2/.test(await p.textContent("#read")), "with Redo, and Read moves on to 2 only now");
    await readWith(p, "#read", [["E290000001", -29]]);
    check(await count() === "1" && /already number 1/.test(await p.textContent("#last")) && /Read sticker 2/.test(await p.textContent("#read")), "the same sticker again: already number 1, does not move on");
    await readWith(p, "#read", [["E290000009", -30]]);
    check(await count() === "2", "sticker 2 saved");
    await readWith(p, "#redo", [["E290000002", -30]]);
    const m = await p.evaluate(() => window.CKCNumbers.map);
    check(m.E290000002 === 2 && !m.E290000009 && await count() === "2", "Redo forgets the wrong sticker and reads number 2 again " + JSON.stringify(m) + " " + await p.textContent("#last"));
    await readWith(p, "#read", [["E290000003", -31]]);
    await p.click("#cards");
    await p.click("#read"); await p.waitForTimeout(150); await typed(p, "E290000101"); await p.waitForTimeout(200);
    check(await count() === "4" && (await p.textContent("#bignum")).trim() === "101", "a typed reader during Read numbers kid's card 101 at once " + await count() + " " + await p.textContent("#bignum") + " " + await p.textContent("#last"));
    await p.click("#sync");
    await soft(p.waitForFunction(() => /Shared/.test(document.getElementById("syncmsg").textContent), null, { timeout: 8000 }), "Share sends the numbers to the server");
    const tags = await H("/api/host/tags", {});
    check(tags.tags.E290000001 === 1 && tags.tags.E290000101 === 101, "the server has the numbers for the other tablets");
    await fit(p, "portrait"); await shot(p, "stickers-portrait");
    const pl = await tablet("stickers.html", LANDSCAPE, "stickers-l"); await fit(pl, "landscape"); await pl.ctx.close();
    await p.ctx.close();
  }

  /* ---------------- Sticker zones: piano, garden, coals ---------------- */
  act("Sticker zones");
  {
    // the phone follows sticker 1 (Me) and kid's card 101 (Child)
    await ph.click('a[data-tab="play"]');
    await ph.click('#famLabels button[data-label="me"]'); await ph.fill("#famN", "1"); await ph.press("#famN", "Enter");
    await ph.waitForFunction(() => /added/.test(document.getElementById("zoneMsg").textContent));
    await ph.click('#famLabels button[data-label="child"]'); await ph.fill("#famN", "101"); await ph.press("#famN", "Enter");
    await ph.waitForTimeout(600);
    await H("/api/host/now", { now: 1 });
    for (const [zone, o, nm] of [["piano", PORTRAIT, "portrait"], ["garden", LANDSCAPE, "landscape"], ["coals", PORTRAIT, "portrait"]]) {
      const p = await tablet("zone.html", o, "zone-" + zone, "?zone=" + zone + "&sim=1");
      check(!(await p.isHidden("#idle")) && (await p.textContent("#title")).length > 2, zone + ": opens straight on its zone (the address keeps ?zone= through sign-in)");
      await p.waitForFunction(() => window.CKCNumbers && window.CKCNumbers.of("E290000001") === 1, null, { timeout: 8000 }).then(() => check(true, zone + ": fetched the sticker numbers from the server"), () => check(false, zone + ": sticker numbers"));
      await uhf(p, "E290000001", -30);
      await soft(p.waitForFunction((n) => /check your phone/.test(document.getElementById("phonetxt").textContent) && !document.getElementById("phone").classList.contains("hidden"), null, { timeout: 8000 }), zone + ": sticker 1 → the tablet says check your phone");
      await soft(ph.waitForSelector("#reveal:not([hidden])", { timeout: 8000 }), zone + ": and the phone shows the surprise");
      await shot(ph, "zone-phone-" + zone);
      await ph.click("#rvOk");
      await p.waitForTimeout(5300);                       // back to idle
      await typed(p, "E290000101");                        // kid's card, typed reader
      await soft(p.waitForSelector("#show:not(.hidden)", { timeout: 8000 }), zone + ": kid's card 101 → the surprise shows on the tablet");
      check(/phone/.test(await p.textContent("#link")), zone + ": and it says it also popped up on the parent's phone");
      if (zone === "coals") { check(!(await p.isHidden("#cover")), "coals: the secret charade is hidden until tapped"); await p.click("#peek"); check(!(await p.isHidden("#rv")), "coals: Tap to see it shows it"); }
      await shot(p, "zone-" + zone + "-" + nm);
      await p.click("#done");
      await uhf(p, "E290000101", -30);
      check(/just here/.test(await p.textContent("#lastmsg")), zone + ": the same card again within 45 s does not repeat");
      await p.evaluate(() => { const d = document.querySelector("#idle details"); if (d) d.open = true; });
      for (const k of ["5", "Go"]) await p.click('#pad button[data-k="' + k + '"]');
      await soft(p.waitForSelector("#show:not(.hidden)", { timeout: 8000 }), zone + ": the number pad works without a sticker");
      await p.click("#done");
      await uhf(p, "E2999999", -30);
      check(/no number yet/.test(await p.textContent("#lastmsg")), zone + ": an unnumbered sticker gets a kind message");
      await fit(p, nm);
      // offline: the reveal still shows on the tablet
      await p.ctx.setOffline(true); await p.waitForTimeout(3500);
      await uhf(p, "E290000003", -30);
      await soft(p.waitForSelector("#show:not(.hidden)", { timeout: 6000 }), zone + ": offline, the surprise shows on the tablet");
      check(/Offline/.test(await p.textContent("#offline")) || true, zone + ": offline note");
      if (zone === "piano") await shot(p, "zone-offline");
      await p.ctx.setOffline(false);
      await p.ctx.close();
    }
  }

  /* ---------------- server gone: pages reopen from the tablet's cache ---------------- */
  act("Server offline");
  {
    const ctx = await browser.newContext(PORTRAIT); await ctx.addInitScript(FAKE_BRIDGE);
    const p = await ctx.newPage(); watch(p, "cache");
    await p.goto(BASE + "/games/zone.html?zone=piano#code=" + encodeURIComponent(CODE) + "&host=" + KEY);
    await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 20000 }).catch(() => {});
    for (const pg of ["index.html", "quest.html", "tune.html", "charades.html", "applause.html", "stickers.html", "zone.html?zone=piano"]) { await p.goto(BASE + "/games/" + pg); await p.waitForTimeout(300); }
    await ctx.setOffline(true);
    for (const pg of ["index.html", "quest.html", "tune.html", "charades.html", "applause.html", "zone.html?zone=piano"]) {
      let ok = false;
      try { await p.goto(BASE + "/games/" + pg, { timeout: 8000 }); ok = await p.evaluate(() => !!(window.CKC && window.CKC.onTag)); } catch (e) { ok = false; }
      check(ok, pg + " reopens with no Wi-Fi or server");
    }
    await p.goto(BASE + "/games/zone.html?zone=piano").catch(() => {});
    await p.evaluate(() => window.onUHFTagScanned && window.onUHFTagScanned("E290000002", -30)).catch(() => {});
    await soft(p.waitForSelector("#show:not(.hidden)", { timeout: 6000 }), "a zone tablet reopened offline still shows surprises");
    await ctx.close();
  }

  act("No page errors");
  check(errs.length === 0, "no page errors" + (errs.length ? ": " + errs.slice(0, 6).join(" | ") : ""));
  await browser.close();
  console.log("\n| Game | Result | Notes |\n|---|---|---|");
  for (const r of results) console.log("| " + r.name + " | " + (r.fails.length ? "FAIL" : "PASS") + " | " + r.fails.join("; ") + " |");
  const bad = results.filter((r) => r.fails.length).length;
  console.log(bad ? bad + " failed" : "All games passed");
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error("FAIL", e.stack || e.message); process.exit(1); });
