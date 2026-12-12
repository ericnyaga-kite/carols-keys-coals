/* Self-updates after a deploy: change sw.js's VERSION on disk (the test servers serve public/ live) and prove
 *  - the TV reloads only in a quiet gap: never during a question or a performance, and still updates when /sw.js says 401;
 *  - a phone shows "Update ready", never reloads mid-question, and updates at the next safe moment
 *    (a tab change, a Play section change, or going to the background).
 * Do not run at the same time as fit.cjs (both edit sw.js). sw.js is always put back. */
const { chromium, devices } = require("playwright");
const fs = require("fs"), path = require("path");
const [BASE = "http://127.0.0.1:8787", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const SW = path.join(__dirname, "..", "public", "sw.js"), ORIG = fs.readFileSync(SW, "utf8");
let fails = 0, n = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
const bump = () => fs.writeFileSync(SW, ORIG.replace(/VERSION = "([^"]+)"/, 'VERSION = "$1-upd' + (++n) + '"'));
const H = (p, b) => fetch(BASE + p, { method: "POST", headers: { "X-Host-Key": KEY, "Content-Type": "application/json" }, body: JSON.stringify(b || {}) }).then((r) => r.json().catch(() => ({})));
const ask = () => H("/api/host/moment", { game: "tune", title: "Name That Tune", prompt: "Which carol is this?", options: ["Silent Night", "Jingle Bells", "Away in a Manger", "O Holy Night"], answer: 1 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const br = await chromium.launch(), errs = [];
  try {
    await H("/api/host/moment/close", {}); await H("/api/host/moment/clear", {}); await H("/api/host/now", { now: -1 }); await H("/api/host/star", { clear: true });
    /* ---------- the TV ---------- */
    const tv = await (await br.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); tv.on("pageerror", (e) => errs.push("tv: " + e.message));
    await tv.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE) + "&host=" + KEY); await tv.waitForSelector("#tvGuests"); await tv.waitForTimeout(1500);
    const mark = () => tv.evaluate(() => { window.__mark = 1; });
    const marked = () => tv.evaluate(() => window.__mark === 1);
    await ask(); await tv.waitForSelector("#moment:not([hidden])", { timeout: 8000 });
    await mark(); bump(); await tv.evaluate(() => CKCTV.checkVersion()); await tv.waitForTimeout(800);
    const w1 = await tv.evaluate(() => CKCTV.verLog.slice(-1)[0]);
    check(await marked() && w1 && w1.wait === "question", "TV: a new version during a question waits (" + (w1 && w1.wait) + ")");
    await H("/api/host/moment/close", {}); await tv.waitForTimeout(1500); await tv.evaluate(() => CKCTV.checkVersion()); await tv.waitForTimeout(800);
    check(await marked(), "TV: while the answers are still on screen it keeps waiting");
    await H("/api/host/moment/clear", {}); await tv.waitForSelector("#moment", { state: "hidden", timeout: 8000 });
    await Promise.all([tv.waitForEvent("load", { timeout: 30000 }), tv.evaluate(() => CKCTV.checkVersion())]).then(() => check(true, "TV: once the question closes it reloads at the next quiet check"), () => check(false, "TV reload after the question"));
    await tv.waitForSelector("#tvGuests"); await tv.waitForTimeout(1500);
    check(!(await marked()), "TV: it really reloaded");
    /* during a performance */
    await H("/api/host/now", { now: 0 }); await tv.waitForTimeout(1200); await mark(); bump();
    await tv.evaluate(() => CKCTV.checkVersion()); await tv.waitForTimeout(800);
    const w2 = await tv.evaluate(() => CKCTV.verLog.slice(-1)[0]);
    check(await marked() && w2 && w2.wait === "performance", "TV: a new version during a performance waits (" + (w2 && w2.wait) + ")");
    await H("/api/host/now", { now: -1 }); await tv.waitForTimeout(1200);
    await Promise.all([tv.waitForEvent("load", { timeout: 30000 }), tv.evaluate(() => CKCTV.checkVersion())]).then(() => check(true, "TV: after the performance it reloads"), () => check(false, "TV reload after the performance"));
    await tv.waitForSelector("#tvGuests"); await tv.waitForTimeout(1500);
    /* signed out: /sw.js answers 401 without the host key; the TV retries with its key and still updates */
    await tv.route("**/sw.js", (r) => r.request().headers()["x-host-key"] ? r.continue() : r.fulfill({ status: 401, contentType: "application/json", body: '{"error":"passcode"}' }));
    await mark(); bump();
    await Promise.all([tv.waitForEvent("load", { timeout: 30000 }), tv.evaluate(() => CKCTV.checkVersion())]).then(() => check(true, "TV: a 401 from /sw.js is retried with the host key and the update still lands"), () => check(false, "TV update after a 401"));
    await tv.unroute("**/sw.js");
    await tv.waitForSelector("#tvGuests"); await tv.waitForTimeout(800);
    check(await tv.isVisible("#soundPill") || await tv.evaluate(() => CKCSound.state().running), "TV: after a reload either the sound runs (autoplay allowed) or the sound pill shows");

    /* ---------- a phone ---------- */
    const c = await br.newContext({ ...devices["Pixel 7"] }); const p = await c.newPage(); p.on("pageerror", (e) => errs.push("phone: " + e.message));
    await p.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await p.waitForSelector("#welcome:not([hidden])"); await p.click("#wOk");
    await p.goto(BASE + "/#play"); await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 20000 });
    await p.waitForTimeout(800);
    const pmark = () => p.evaluate(() => { window.__mark = 1; }), pmarked = () => p.evaluate(() => window.__mark === 1);
    // ask for the update now and again every 8 s (wrangler dev takes a moment to pick up the edited file); an install takes a few seconds
    const waitPill = () => p.waitForFunction(() => { const u = window.__ckcUpdate && window.__ckcUpdate(); if (u && u.ready) return true; const t = Date.now(); if (!window.__askAt || t - window.__askAt > 8000) { window.__askAt = t; navigator.serviceWorker.getRegistration().then((r) => r && r.update()).catch(() => {}); } return false; }, null, { timeout: 60000, polling: 500 });
    await ask(); await p.waitForTimeout(1500); await pmark(); bump();
    await waitPill().then(() => check(true, "phone: the new version is found and waits"), () => check(false, "phone never saw the update"));
    check(await p.isVisible(".updpill"), "phone: an Update ready pill shows");
    await p.click('#tabs a[data-tab="tree"]'); await p.waitForTimeout(1200);
    check(await pmarked(), "phone: with a question open and unanswered, a tab change does not reload");
    await H("/api/host/moment/close", {}); await p.waitForTimeout(1500);
    await Promise.all([p.waitForEvent("load", { timeout: 15000 }), p.click('#tabs a[data-tab="play"]')]).then(() => check(true, "phone: after the question, the next tab change applies the update"), () => check(false, "phone update on tab change"));
    await p.waitForTimeout(1200);
    check(!(await pmarked()) && /Updated to the latest version/.test(await p.textContent("#toast").catch(() => "")), "phone: it reloaded and says Updated to the latest version");
    /* a Play section change is a safe moment too */
    await p.waitForTimeout(3000); // let the reload's own update check finish, or the next one merges into it
    await pmark(); bump(); await waitPill().catch(() => {});
    await Promise.all([p.waitForEvent("load", { timeout: 15000 }), p.click('.segs[data-for="play"] button[data-seg="team"]')]).then(() => check(true, "phone: a Play section change applies a waiting update"), () => check(false, "phone update on a section change"));
    await p.waitForTimeout(1200);
    /* going to the background applies it */
    await p.waitForTimeout(3000); // let the reload's own update check finish, or the next one merges into it
    await pmark(); bump(); await waitPill().catch(() => {});
    await Promise.all([p.waitForEvent("load", { timeout: 15000 }), p.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); })]).then(() => check(true, "phone: going to the background applies a waiting update"), () => check(false, "phone update in the background"));
    await p.waitForTimeout(800);
    /* never while a code is on show for a friend to scan: open the code first, then the update arrives */
    await p.click('.segs[data-for="play"] button[data-seg="spirit"]').catch(() => {}); await p.waitForTimeout(3000);
    if (await p.isVisible("#shareShow")) { await p.click("#shareShow"); await p.waitForTimeout(500); }
    await pmark(); bump(); await waitPill().catch(() => {});
    const sb = await p.evaluate(() => ({ box: !document.getElementById("shareBox").hidden, u: window.__ckcUpdate() }));
    check(sb.box && sb.u.ready && !sb.u.safe && await pmarked(), "phone: an update that lands while a share code is on show waits (no reload, pill instead)");
    check(!errs.length, "no page errors" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));
  } catch (e) { console.log("FAIL " + (e && e.message)); fails++; }
  finally { fs.writeFileSync(SW, ORIG); await H("/api/host/moment/close", {}); await H("/api/host/moment/clear", {}); await H("/api/host/now", { now: -1 }); await br.close(); }
  console.log(fails ? fails + " failed" : "All update checks passed"); process.exit(fails ? 1 : 0);
})();
