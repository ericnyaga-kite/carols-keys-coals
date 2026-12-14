/* v61: notifications float over the top of the page and swipe away.
 * Checks: the announcement floats (the Now card does not move when it shows), it sits under the section buttons,
 * swiping sideways or up dismisses it and the next one waiting appears, a short drag springs back,
 * off the Now tab it is one line and a tap opens the rest, and a swipe does not count as that tap.
 * usage: node test/banners.cjs BASE CODE KEY */
const { chromium } = require("playwright");
const [BASE = "http://127.0.0.1:8099", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const H = (p, b) => fetch(BASE + p, { method: "POST", headers: { "X-Host-Key": KEY, "Content-Type": "application/json" }, body: JSON.stringify(b || {}) }).then((r) => r.json().catch(() => ({})));
let fails = 0, n = 0;
const check = (ok, what) => { n++; if (!ok) { console.log("FAIL " + what); fails++; } return ok; };

async function open(br, w, h) {
  const ctx = await br.newContext({ viewport: { width: w, height: h }, hasTouch: false });
  const p = await ctx.newPage();
  await p.goto(BASE + "/#code=" + encodeURIComponent(CODE));
  await p.waitForSelector("#welcome:not([hidden]), #view-now:not([hidden])", { timeout: 15000 });
  if (await p.isVisible("#wOk")) { await p.click("#wOk"); await p.waitForTimeout(400); }
  await p.evaluate(() => localStorage.setItem("ckc-keepnote", "1")); // only the announcement in the queue for these checks
  await p.reload(); await p.waitForSelector("#view-now:not([hidden])"); await p.waitForTimeout(800);
  return { ctx, p };
}
const showing = (p) => p.evaluate(() => [...document.querySelectorAll("#banners>*")].filter((e) => e.offsetHeight).map((e) => e.id));
async function drag(p, id, dx, dy) { // grab the banner on its words, not on a button
  const at = await p.evaluate((id) => { const e = document.getElementById(id), t = e.querySelector("#noticeText") || e; const r = t.getBoundingClientRect(); return { x: r.left + Math.min(30, r.width / 2), y: r.top + Math.min(10, r.height / 2) }; }, id);
  await p.mouse.move(at.x, at.y); await p.mouse.down();
  for (let i = 1; i <= 10; i++) await p.mouse.move(at.x + dx * i / 10, at.y + dy * i / 10);
  await p.mouse.up(); await p.waitForTimeout(500);
}

(async () => {
  const br = await chromium.launch(), errs = [];
  await H("/api/host/moment/clear");
  await H("/api/host/notice", { clear: true });
  /* the first-time welcome: "Let's go" comes first, the keep-note waits, the announcement is one line */
  await H("/api/host/notice", { text: "Welcome check: food is ready in the garden! Come and get a plate while it is hot." });
  for (const [w, h] of [[360, 640], [390, 850]]) {
    const ctx = await br.newContext({ viewport: { width: w, height: h } }), p = await ctx.newPage();
    await p.goto(BASE + "/#code=" + encodeURIComponent(CODE));
    await p.waitForSelector("#welcome:not([hidden])", { timeout: 15000 }); await p.waitForTimeout(1200);
    const r = await p.evaluate(() => { const b = document.getElementById("wOk"), q = b.getBoundingClientRect(), t = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
      return { free: b === t || b.contains(t), show: [...document.querySelectorAll("#banners>*")].filter((e) => e.offsetHeight).map((e) => e.id).join(), nh: document.getElementById("notice").getBoundingClientRect().height }; });
    check(r.free, w + "x" + h + " the welcome's Let's go is free to tap");
    check(!/keepNote|install/.test(r.show) && r.nh < 90, w + "x" + h + " during the welcome only a one-line announcement floats: " + r.show + " " + Math.round(r.nh) + "px");
    await p.click("#wOk"); await p.waitForTimeout(600);
    { const s2 = (await showing(p)).join(); check(/^notice/.test(s2), w + "x" + h + " after the welcome the announcement shows first: " + s2); }
    await ctx.close();
  }
  await H("/api/host/notice", { clear: true });
  for (const [w, h] of [[360, 640], [390, 850]]) {
    const size = w + "x" + h;
    const { ctx, p } = await open(br, w, h);
    p.on("pageerror", (e) => errs.push(e.message));
    const top0 = await p.evaluate(() => document.getElementById("nowCard").getBoundingClientRect().top);
    await H("/api/host/notice", { text: "First: food is ready in the garden! Come and get a plate while it is hot." });
    await p.waitForFunction(() => !document.getElementById("notice").hidden, null, { timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(600);
    const g = await p.evaluate(() => {
      const b = document.getElementById("banners"), s = document.querySelector('.segs[data-for="now"]').getBoundingClientRect(), r = b.getBoundingClientRect();
      return { pos: getComputedStyle(b).position, top: r.top, h: r.height, segsBottom: s.bottom, nowTop: document.getElementById("nowCard").getBoundingClientRect().top, txt: document.getElementById("noticeText").textContent };
    });
    check(g.pos === "fixed", size + " the notifications float (position " + g.pos + ")");
    check(Math.abs(g.nowTop - top0) < 1, size + " the Now card did not move when the announcement came (" + top0 + " -> " + g.nowTop + ")");
    check(g.top >= g.segsBottom - 1, size + " the banner sits under the section buttons (" + g.top + " vs " + g.segsBottom + ")");
    check(g.h <= h * 0.35, size + " the banner covers at most 35% of the screen (" + Math.round(g.h) + "px)");
    check((await showing(p)).join() === "notice", size + " one banner at a time: " + (await showing(p)).join());
    const segBtn = await p.evaluate(() => { const b = document.querySelector('.segs[data-for="now"] button[data-seg="prog"]'), r = b.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return b === t || b.contains(t); });
    check(segBtn, size + " the section buttons stay free to tap");
    /* a short drag springs back */
    await drag(p, "notice", 40, 0);
    check((await showing(p)).join() === "notice" && (await p.evaluate(() => document.getElementById("notice").style.transform)) === "", size + " a short drag springs back");
    /* sideways swipe dismisses it; the keep-note waiting behind it comes up next */
    await p.evaluate(() => { localStorage.removeItem("ckc-keepnote"); document.getElementById("keepNote").hidden = false; });
    await p.waitForTimeout(300);
    check((await showing(p)).join() === "notice" && await p.isVisible("#notice .bqmore"), size + " the keep-note waits behind the announcement, with a 1 more badge");
    await p.click('.segs[data-for="now"] button[data-seg="prog"]'); await p.waitForTimeout(300);
    check((await showing(p)).join() === "notice" && !(await p.isVisible("#notice .bqmore")), size + " on Programme the keep-note waits for the Now section");
    const chip = await p.evaluate(() => { const e = document.querySelector("#strip button"), r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e === t || e.contains(t); });
    check(await p.evaluate(() => document.getElementById("notice").getBoundingClientRect().height < 90), size + " on Programme the announcement is one line");
    if (!chip) { await drag(p, "notice", 0, -90); await p.waitForTimeout(200); }
    const chip2 = await p.evaluate(() => { const e = document.querySelector("#strip button"), r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e === t || e.contains(t) || t.outerHTML.slice(0, 60); });
    check(chip2 === true, size + " the programme strip is free to tap (" + (chip ? "beside" : "after swiping away") + " the announcement) " + chip2);
    if (!chip) { await H("/api/host/notice", { text: "First again: food is ready in the garden! Come and get a plate while it is hot." }); await p.waitForFunction(() => !document.getElementById("notice").hidden, null, { timeout: 15000 }).catch(() => {}); }
    await p.click('.segs[data-for="now"] button[data-seg="now"]'); await p.waitForTimeout(300);
    await drag(p, "notice", 160, 0);
    check(await p.evaluate(() => document.getElementById("notice").hidden), size + " a sideways swipe dismisses the announcement");
    check((await showing(p)).join() === "keepNote", size + " the next one shows: " + (await showing(p)).join());
    await drag(p, "keepNote", -160, 0);
    check(!(await showing(p)).length && await p.evaluate(() => localStorage.getItem("ckc-keepnote") === "1"), size + " a swipe to the left dismisses the keep-note for good");
    /* a new announcement */
    await H("/api/host/notice", { text: "Second: the carol singing starts in five minutes by the tree, everyone is welcome to join in." });
    await p.waitForFunction(() => !document.getElementById("notice").hidden, null, { timeout: 15000 }).catch(() => {});
    /* off the Now tab it is one line; a swipe is not a tap */
    await p.click('#tabs a[data-tab="play"]'); await p.waitForTimeout(500);
    const one = await p.evaluate(() => { const e = document.getElementById("notice"); return { h: e.getBoundingClientRect().height, full: e.classList.contains("full"), vis: !!e.offsetHeight }; });
    check(one.vis && !one.full && one.h < 90, size + " off Now the announcement is one line (" + Math.round(one.h) + "px)");
    await p.click("#noticeText"); await p.waitForTimeout(300);
    check(await p.evaluate(() => document.getElementById("notice").classList.contains("full")), size + " a tap opens the rest");
    await p.click("#noticeText"); await p.waitForTimeout(300);
    /* swipe up dismisses */
    await drag(p, "notice", 0, -90);
    check(await p.evaluate(() => document.getElementById("notice").hidden), size + " a swipe up dismisses it");
    check(!(await showing(p)).length, size + " nothing left floating");
    /* a live question: the answers come first */
    await p.click('#tabs a[data-tab="now"]'); await p.waitForTimeout(300);
    await p.evaluate(() => { localStorage.removeItem("ckc-keepnote"); document.getElementById("keepNote").hidden = false; });
    await H("/api/host/notice", { text: "Third: hot chocolate by the fire for everyone who sings along with the choir tonight." });
    await H("/api/host/moment", { game: "tune", title: "Name That Tune", prompt: "Which carol is this?", options: ["Silent Night", "Joy to the World", "The First Noel", "Away in a Manger"], answer: 0 });
    await p.waitForSelector("#joinin:not([hidden])", { timeout: 15000 });
    await p.waitForFunction(() => !document.getElementById("notice").hidden, null, { timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(500);
    const q = await p.evaluate(() => {
      const free = (e) => { const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e === t || e.contains(t); };
      const n = document.getElementById("notice");
      return { show: [...document.querySelectorAll("#banners>*")].filter((e) => e.offsetHeight).map((e) => e.id).join(), noticeH: n.getBoundingClientRect().height, answers: [...document.querySelectorAll("#jiOpts button")].map(free) };
    });
    check(q.show === "notice", size + " with a question open only the announcement floats: " + q.show);
    check(q.noticeH < 90, size + " and it is one line (" + Math.round(q.noticeH) + "px)");
    check(q.answers.length === 4 && q.answers.every(Boolean), size + " every answer is free to tap: " + q.answers.join());
    await p.locator("#jiOpts button").first().click();
    await H("/api/host/moment/close", {}); await H("/api/host/moment/clear");
    await p.waitForSelector("#joinin", { state: "hidden", timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(500);
    check((await showing(p)).join() === "notice" && await p.isVisible("#notice .bqmore"), size + " after the question the keep-note is back in the queue");
    await p.evaluate(() => localStorage.setItem("ckc-keepnote", "1"));
    /* page still works underneath */
    await p.click('#tabs a[data-tab="now"]'); await p.waitForTimeout(400);
    check(await p.isVisible("#nowCard"), size + " Now still works");
    await ctx.close();
    await H("/api/host/notice", { clear: true });
  }
  /* the install steps float as one line; How opens them */
  for (const [w, h] of [[360, 640], [390, 850]]) {
    const ua = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
    const ctx = await br.newContext({ viewport: { width: w, height: h }, userAgent: ua }), p = await ctx.newPage();
    p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(BASE + "/#code=" + encodeURIComponent(CODE));
    await p.waitForSelector("#welcome:not([hidden]), #view-now:not([hidden])", { timeout: 15000 });
    if (await p.isVisible("#wOk")) { await p.click("#wOk"); await p.waitForTimeout(400); }
    if (await p.isVisible("#keepNoteOk")) { await p.click("#keepNoteOk"); await p.waitForTimeout(400); }
    const a = await p.evaluate(() => { const b = document.getElementById("install"); return { vis: !!b.offsetHeight, h: b.getBoundingClientRect().height, steps: !!document.getElementById("installSteps").offsetHeight }; });
    check(a.vis && !a.steps && a.h < 100, w + "x" + h + " the install card floats as one line (" + Math.round(a.h) + "px)");
    await p.click("#installHow"); await p.waitForTimeout(300);
    const b = await p.evaluate(() => { const e = document.getElementById("install"); return { steps: !!document.getElementById("installSteps").offsetHeight, h: e.getBoundingClientRect().height }; });
    check(b.steps && b.h <= h * 0.6 + 1, w + "x" + h + " How opens the steps (" + Math.round(b.h) + "px)");
    await p.click("#installX"); await p.waitForTimeout(300);
    check(!(await showing(p)).length, w + "x" + h + " Not now dismisses it");
    await ctx.close();
  }
  check(!errs.length, "no page errors" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));
  await br.close();
  console.log(fails ? fails + " of " + n + " banner checks failed" : "All " + n + " banner checks passed");
  process.exit(fails ? 1 : 0);
})();
