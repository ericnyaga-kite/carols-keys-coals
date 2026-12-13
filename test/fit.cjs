/* Fit review: screen sizes and the shape of the day, with screenshots for a contact sheet.
 *   OUT=/tmp/fit node test/fit.cjs http://127.0.0.1:8099 "silent night" testhostkey123
 * Writes OUT/<id>.png and OUT/results.json ([{id, group, title, pass, notes}]). Wipes the live data first. */
const { chromium, devices } = require("playwright");
const fs = require("fs"), path = require("path");
const [BASE = "http://127.0.0.1:8099", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const OUT = process.env.OUT || "/tmp/fit";
fs.mkdirSync(OUT, { recursive: true });
const SW = path.join(__dirname, "..", "public", "sw.js");
const results = [];
const EAT = (d, hm) => new Date(d + "T" + hm + ":00+03:00");

(async () => {
  const browser = await chromium.launch();
  { const _p = await browser.newPage(); require("./reveal.cjs").install(_p); await _p.close(); }
  const errs = [];
  const tv = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  await tv.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE) + "&host=" + KEY);
  await tv.waitForSelector("#tvGuests");
  const H = (p, body) => tv.evaluate(([p, body, k]) => fetch(p, { method: "POST", headers: { "X-Host-Key": k, "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()), [p, body, KEY]);
  await H("/api/host/wipe", {});
  const N = await tv.evaluate(() => window.CKC.PERF.length);

  async function phone(opts, at) {
    const ctx = await browser.newContext(Object.assign({ deviceScaleFactor: 2, isMobile: true, hasTouch: true }, opts));
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errs.push(e.message));
    if (at) await p.clock.setFixedTime(at);
    await p.goto(BASE + "/#code=" + encodeURIComponent(CODE));
    await p.waitForSelector("#wOk", { timeout: 15000 }); await p.click("#wOk");
    await p.evaluate(() => { const x = document.getElementById("installX"); if (x && x.offsetParent) x.click(); });
    await p.waitForTimeout(300);
    return p;
  }
  async function measure(p) {
    return p.evaluate(() => {
      const vw = innerWidth, vh = innerHeight, tabs = document.getElementById("tabs").getBoundingClientRect();
      const over = document.documentElement.scrollWidth - vw;
      const nc = document.getElementById("nowCard").getBoundingClientRect();
      const ribbon = document.querySelector(".ribbon").getBoundingClientRect();
      const offenders = [...document.querySelectorAll(".view:not([hidden]) *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > vw + 1 && getComputedStyle(e).position !== "fixed"; }).slice(0, 3).map((e) => e.id || e.className || e.tagName);
      return { over, offenders, tabsOk: tabs.bottom <= vh + 1, nowTop: nc.top, nowBottom: nc.bottom, tabsTop: tabs.top, ribbonH: ribbon.height, vh };
    });
  }
  async function record(id, group, title, p, checks, opts) {
    await p.screenshot({ path: OUT + "/" + id + ".png", fullPage: !!(opts && opts.full) });
    const fails = checks.filter((c) => !c[0]).map((c) => c[1]);
    results.push({ id, group, title, pass: !fails.length, notes: fails.join("; ") || (opts && opts.note) || "" });
    console.log((fails.length ? "FAIL " : "ok   ") + id + " " + title + (fails.length ? " :: " + fails.join("; ") : ""));
  }
  const tab = async (p, t) => { await p.click('a[data-tab="' + t + '"]'); await p.waitForTimeout(300); await p.evaluate(() => scrollTo(0, 0)); };

  /* ---------------- 1. screen sizes, mid programme (longest titles: player IV) ---------------- */
  await H("/api/host/now", { now: 3 });
  const SIZES = [
    ["p320", "Phone 320 wide", { viewport: { width: 320, height: 640 } }],
    ["p360", "Phone 360 wide (Android)", { viewport: { width: 360, height: 760 } }],
    ["p390", "Phone 390 wide (iPhone)", Object.assign({}, devices["iPhone 13"])],
    ["p430", "Phone 430 wide (large iPhone)", { viewport: { width: 430, height: 932 } }],
    ["short", "Short phone 360x560", { viewport: { width: 360, height: 560 } }],
    ["land", "Phone landscape 844x390", { viewport: { width: 844, height: 390 } }],
    ["tablet", "Tablet 820x1180", { viewport: { width: 820, height: 1180 }, isMobile: true }],
    ["laptop", "Laptop 1366x768", { viewport: { width: 1366, height: 768 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 }],
  ];
  for (const [id, title, opts] of SIZES) {
    const p = await phone(opts);
    const m = await measure(p);
    const firstScreen = m.nowTop < m.tabsTop - 60; // the Playing-now card starts on the first screen
    await record("size-" + id, "Screen sizes", title + ": Now", p, [
      [m.over <= 1, "sideways scroll " + m.over + "px (" + m.offenders.join(",") + ")"], [m.tabsOk, "tab bar off screen"],
      [firstScreen, "Playing now is below the first screen"], [m.ribbonH < 80, "ribbon too tall (" + Math.round(m.ribbonH) + "px)"]]);
    for (const t of ["play", "sing"]) {
      await tab(p, t);
      const m2 = await measure(p);
      await record("size-" + id + "-" + t, "Screen sizes", title + ": " + t[0].toUpperCase() + t.slice(1), p, [[m2.over <= 1, "sideways scroll " + m2.over + "px (" + m2.offenders.join(",") + ")"], [m2.tabsOk, "tab bar off screen"]]);
    }
    await p.context().close();
  }
  /* large system text: 130% text on a 360 phone */
  {
    const p = await phone({ viewport: { width: 360, height: 760 } });
    await p.evaluate(() => { document.documentElement.style.fontSize = "130%"; });
    await p.waitForTimeout(300);
    let m = await measure(p);
    await record("size-bigtext", "Screen sizes", "Large system text (130%) 360: Now", p, [[m.over <= 1, "sideways scroll " + m.over + "px (" + m.offenders.join(",") + ")"], [m.tabsOk, "tab bar off screen"]]);
    for (const t of ["play", "sing", "more"]) {
      await tab(p, t); if (t === "sing") { await p.locator("#carols .carolbtn").first().click(); await p.waitForSelector("#reader:not([hidden])"); await p.click("#bigger"); await p.click("#bigger"); }
      m = await measure(p);
      await record("size-bigtext-" + t, "Screen sizes", "Large system text (130%) 360: " + t, p, [[m.over <= 1, "sideways scroll " + m.over + "px (" + m.offenders.join(",") + ")"], [m.tabsOk, "tab bar off screen"]]);
      if (t === "sing") await p.click("#rdClose");
    }
    await p.context().close();
  }
  /* TVs */
  for (const [w, h] of [[1280, 720], [1920, 1080]]) {
    const t2 = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
    t2.on("pageerror", (e) => errs.push("tv: " + e.message));
    await t2.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE) + "&host=" + KEY);
    await t2.waitForSelector("#tvGuests"); await t2.waitForTimeout(800);
    const m = await t2.evaluate(() => {
      const foot = document.querySelector(".foot").getBoundingClientRect(), name = document.getElementById("nowName").getBoundingClientRect();
      return { over: document.documentElement.scrollWidth - innerWidth, overY: document.documentElement.scrollHeight - innerHeight, footIn: foot.bottom <= innerHeight + 1, nameFits: name.bottom < foot.top };
    });
    await record("tv-" + w, "Screen sizes", "TV " + w + "x" + h + " (longest titles)", t2, [[m.over <= 1 && m.overY <= 1, "TV scrolls"], [m.footIn, "footer cut off"], [m.nameFits, "title runs into footer"]]);
    await t2.context().close();
  }
  results.push({ id: "", group: "Screen sizes", title: "Installed app with a notch", pass: true, notes: "Checked in the code: the ribbon, tab bar, toast, update pill and frame all use the safe-area insets. Headless Chromium can't draw a notch, so there is no picture." });

  /* ---------------- 2. through the day (390 phone + TV) ---------------- */
  const STAGES = [
    ["day-before", "The evening before (Fri 8 PM)", "2026-12-11", "20:00", -1, /See you/],
    ["day-morning", "Saturday morning (10 AM)", "2026-12-12", "10:00", -1, /BBQ from 1:00/],
    ["day-bbq", "1 PM: arrival and BBQ (1:30 PM)", "2026-12-12", "13:30", -1, /BBQ is on|Recital at 3/],
    ["day-gather", "Just before 3 PM (2:55 PM)", "2026-12-12", "14:55", -1, /First up/],
    ["day-late", "Host behind the clock (3:10 PM, not started)", "2026-12-12", "15:10", -1, /any moment/],
    ["day-ahead", "Host ahead of the clock (started 2:40 PM)", "2026-12-12", "14:40", 0, /Now playing/i],
    ["day-first", "First carol (3:02 PM)", "2026-12-12", "15:02", 0, /Now playing/i],
    ["day-mid", "Mid programme (3:30 PM)", "2026-12-12", "15:30", 3, /Now playing/i],
    ["day-sing", "Finale: carol sing-along (4:05 PM)", "2026-12-12", "16:05", N, /sing-along/],
    ["day-end", "After the end (5:30 PM)", "2026-12-12", "17:30", N + 1, /wrap|thank/i],
    ["day-midnight", "Past midnight (00:30 Sun): the Encore", "2026-12-13", "00:30", -1, /Encore until Sat 19 Dec/],
  ];
  for (const [id, title, d, hm, now, expect] of STAGES) {
    await H("/api/host/now", { now });
    const p = await phone(devices["iPhone 13"], EAT(d, hm));
    const txt = await p.evaluate(() => document.getElementById("nowCard").innerText + " | " + document.getElementById("nowText").textContent);
    const m = await measure(p);
    await record(id, "Through the day", title, p, [[expect.test(txt), "shows: " + txt.replace(/\s+/g, " ").slice(0, 90)], [m.nowTop < m.tabsTop - 60, "the Now card is not on the first screen"]], { note: txt.split("\n").slice(0, 2).join(" · ") });
    await p.context().close();
  }
  /* TV through the day: before, play, sing, end */
  for (const [id, title, d, hm, now] of [["tv-day-bbq", "TV at 1:30 PM", "2026-12-12", "13:30", -1], ["tv-day-sing", "TV at the sing-along", "2026-12-12", "16:05", N], ["tv-day-end", "TV after the end", "2026-12-12", "17:30", N + 1]]) {
    await H("/api/host/now", { now });
    const t2 = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
    await t2.clock.setFixedTime(EAT(d, hm));
    await t2.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE) + "&host=" + KEY);
    await t2.waitForSelector("#tvGuests"); await t2.waitForTimeout(800);
    const txt = await t2.textContent(".now");
    await record(id, "Through the day", title, t2, [[txt && txt.trim().length > 5, "empty"]], { note: txt.replace(/\s+/g, " ").trim().slice(0, 80) });
    await t2.context().close();
  }
  await H("/api/host/now", { now: 2 });

  /* late joiner mid programme */
  {
    const p = await (await browser.newContext(devices["iPhone 13"])).newPage();
    await p.clock.setFixedTime(new Date("2026-12-12T15:30:00+03:00"));
    await p.goto(BASE + "/#code=" + encodeURIComponent(CODE));
    await p.waitForSelector("#welcome:not([hidden])");
    await record("late-join", "Through the day", "Guest joining late (mid programme): welcome card", p, [[true, ""]]);
    await p.click("#wOk"); await p.waitForTimeout(300);
    const txt = await p.textContent("#nowCard");
    await record("late-join-now", "Through the day", "Guest joining late: then Playing now", p, [[/Now playing/i.test(txt), "not on Playing now"]]);
    await p.context().close();
  }

  /* announcement and update pill at once, on a 360 phone */
  {
    const p = await phone({ viewport: { width: 360, height: 760 } });
    await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 20000 });
    await H("/api/host/notice", { text: "Food is ready in the garden! Please bring your plates back to the kitchen table when you are done, thank you." });
    await p.waitForSelector("#notice:not([hidden])");
    await p.click('a[data-tab="play"]'); await p.fill("#famN", "1"); // a field with a value: the update waits politely
    const orig = fs.readFileSync(SW, "utf8");
    fs.writeFileSync(SW, orig.replace(/VERSION = "([^"]+)"/, 'VERSION = "$1-fit"'));
    try {
      await p.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
      await p.waitForFunction(() => { if (document.querySelector(".updpill.in")) return true; navigator.serviceWorker.getRegistration().then((r) => r.update()).catch(() => {}); return false; }, null, { timeout: 30000, polling: 3000 }); // wrangler reloads after the edit, so ask again
      await p.waitForTimeout(700);
      const o = await p.evaluate(() => { const a = document.getElementById("notice").getBoundingClientRect(), b = document.querySelector(".updpill").getBoundingClientRect(); const t = document.getElementById("tabs").getBoundingClientRect(); return { overlap: !(a.bottom <= b.top || b.bottom <= a.top || a.right <= b.left || b.right <= a.left), pillAboveTabs: b.bottom <= t.top + 1 }; });
      await record("notice-pill", "Edge cases", "Announcement and Update ready pill at the same time (360)", p, [[!o.overlap, "they overlap"], [o.pillAboveTabs, "pill hidden by tab bar"]]);
    } finally { fs.writeFileSync(SW, orig); }
    await H("/api/host/notice", { clear: true });
    await p.context().close();
  }

  /* many guests, notes and requests */
  {
    const t0 = Date.now();
    const made = await tv.evaluate(async ([code]) => {
      // each "guest" here is a cookie jar in the TV page is not possible; use separate logins via credentials:'omit' + returned ids is not exposed,
      // so we just count joins: the server creates one guest per passcode login
      const r = await Promise.all(Array.from({ length: 120 }, () => fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ passcode: code }), credentials: "omit" }).then((x) => x.status)));
      return r.filter((x) => x === 200).length;
    }, [CODE]);
    const notes = [];
    for (let i = 0; i < 90; i++) notes.push(H("/api/message", { to: i % N, text: "Note " + (i + 1) + ": that was beautiful, well done! ".repeat(1 + (i % 4)).trim(), cid: (0x10000000 + i).toString(16) + "abcdef00" }));
    await Promise.all(notes);
    await H("/api/host/notes", { open: true });
    const p = await phone({ viewport: { width: 360, height: 760 } });
    await tab(p, "more"); await p.click("#keepChips button:nth-child(1)"); await p.waitForTimeout(400);
    const m = await measure(p);
    await record("many-notes", "Edge cases", "Many guests (" + made + " more) and 90 notes: keepsakes on a 360 phone", p, [[m.over <= 1, "sideways scroll"], [(await p.$$("#keepList li")).length >= 10, "notes missing"]], { full: false });
    const t3 = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
    await t3.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE) + "&host=" + KEY); await t3.waitForSelector("#tvGuests"); await t3.waitForTimeout(1000);
    const tvm = await t3.evaluate(() => ({ over: document.documentElement.scrollHeight - innerHeight, guests: document.getElementById("tvGuests").textContent }));
    await record("many-tv", "Edge cases", "TV with " + tvm.guests, t3, [[tvm.over <= 1, "TV scrolls"]]);
    await H("/api/host/notes", { open: false });
    await t3.context().close(); await p.context().close();
    console.log("many-guests setup took", Date.now() - t0, "ms");
  }

  /* longest lyrics at 320 with biggest words */
  {
    const p = await phone({ viewport: { width: 320, height: 640 } });
    await tab(p, "sing");
    const n = await p.locator("#carols .carolbtn").count();
    await p.locator("#carols .carolbtn").last().click(); await p.waitForSelector("#reader:not([hidden])");
    for (let i = 0; i < 6; i++) await p.click("#bigger");
    const over = [];
    for (let i = 0; i < n; i++) { // walk back through every carol with Previous, biggest words
      const o = await p.evaluate(() => { const b = document.getElementById("rdBody"), r = document.getElementById("reader").getBoundingClientRect(); return { over: b.scrollWidth - b.clientWidth, full: r.top <= 0 && r.bottom >= innerHeight && r.width >= innerWidth, t: document.getElementById("rdTitle").textContent }; });
      if (o.over > 1 || !o.full) over.push(o.t + (o.full ? "" : " not full screen") + (o.over > 1 ? " sideways " + o.over + "px" : ""));
      if (i < n - 1) await p.click("#rdPrev");
    }
    await record("lyrics-320", "Edge cases", "All " + n + " carols in the reader, biggest words, 320 phone", p, [[!over.length, over.join(", ")]]);
    await p.context().close();
  }

  results.push({ id: "", group: "Edge cases", title: "Page errors", pass: errs.length === 0, notes: errs.join(" | ") });
  fs.writeFileSync(OUT + "/results.json", JSON.stringify(results, null, 1));
  await browser.close();
  const bad = results.filter((r) => !r.pass);
  console.log(bad.length ? bad.length + " failed" : "All fit checks passed");
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error("FAIL", e.stack || e.message); process.exit(1); });
