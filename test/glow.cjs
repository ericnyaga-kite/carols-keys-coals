/* The afterglow on phones: a "Thanks for joining, relive it" Now card with the cheer button still there, kept-until
 * wording, the phone keeping its nickname across days inside the week, and the thank-you (cheer gone, phone
 * cleared) after it. Sets each page's clock itself.  node test/glow.cjs BASE CODE KEY */
const { chromium, devices } = require("playwright");
const [BASE = "http://127.0.0.1:8787", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
const shift = (iso) => `(() => { let at = ${Date.parse(iso)}; try { const v = localStorage.getItem("__ckc_at"); if (v) at = Date.parse(v); } catch (e) {} const D = Date, OFF = at - D.now(); function F(...a) { if (!new.target) return new D(D.now() + OFF).toString(); return a.length ? new D(...a) : new D(D.now() + OFF); }
  F.prototype = D.prototype; F.now = () => D.now() + OFF; F.UTC = D.UTC; F.parse = D.parse; Object.setPrototypeOf(F, D); window.Date = F; })();`;
(async () => {
  const br = await chromium.launch(), errs = [];
  const H = (p, b) => fetch(BASE + p, { method: "POST", headers: { "X-Host-Key": KEY, "Content-Type": "application/json" }, body: JSON.stringify(b || {}) });
  await H("/api/host/now", { now: -1 });
  const ctx = await br.newContext({ ...devices["iPhone 13"] });
  await ctx.addInitScript(() => { try { localStorage.setItem("ckc-tour", "1"); } catch (e) {} });
  await ctx.addInitScript(shift("2026-12-15T11:00:00+03:00"));
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  const at = (iso) => p.evaluate((v) => localStorage.setItem("__ckc_at", v), iso);

  /* inside the week: Monday 15 December */
  await p.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await p.waitForSelector("#welcome:not([hidden])");
  check(/kept until the end of Saturday 19 December/.test(await p.textContent("#wKeep")), "the welcome says what is kept and until when: " + await p.textContent("#wKeep"));
  await p.click("#wOk"); await p.waitForTimeout(800);
  const nick = await p.evaluate(() => fetch("/api/me").then((r) => r.json()).then((j) => j.nick));
  check(/Relive it/.test(await p.textContent("#nowCard")) && /Encore until Sat 19 Dec/.test(await p.textContent("#ribbon")), "Now says Thanks for joining, relive it; the ribbon says Encore until Sat 19 Dec");
  check(await p.isVisible(".glowbtns") && (await p.$$eval(".glowbtns a", (a) => a.map((x) => x.textContent))).join("|") === "Send a message to the performers" && /^Today/.test(await p.textContent(".glowtoday")), "v58 hero: today's prompt and one action, Send a message to the performers");
  check(await p.isVisible("#relive") && await p.isVisible("#treePeek"), "then Relive Saturday and a peek at the tree");
  check(await p.isVisible("#cheerBtn"), "the cheer button is still there");
  check((await p.getAttribute("body", "data-stage")) === "glow", "the page is in the afterglow");
  if (SHOTS) await p.screenshot({ path: SHOTS + "/glow-now.png" });
  await p.goto(BASE + "/#tree"); await p.waitForTimeout(500);
  check(/kept until the end of Saturday 19 December/.test(await p.textContent("#treeKeep")), "the Tree tab says the tree is kept until the 19th");

  /* the next day, still inside: the phone keeps its nickname */
  await at("2026-12-16T09:00:00+03:00"); await p.reload(); await p.waitForTimeout(1200);
  check((await p.evaluate(() => localStorage.getItem("ckc-day"))) === "2026-12-16" && (await p.evaluate(() => fetch("/api/me").then((r) => r.json()).then((j) => j.nick))) === nick && await p.isHidden("#welcome"), "next day inside the week: same nickname, no new welcome");

  /* the host tile */
  const hc = await br.newContext({ ...devices["iPhone 13"] }); await hc.addInitScript(shift("2026-12-16T09:00:00+03:00")); const h = await hc.newPage();
  await h.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await h.waitForSelector("#welcome:not([hidden])"); await h.click("#wOk");
  await h.goto(BASE + "/?h#host=" + KEY); await h.waitForSelector("#host:not([hidden])", { state: "attached", timeout: 10000 });
  await h.click('#tabs a[data-tab="host"]'); await h.waitForTimeout(400);
  check(/Encore until Saturday 19 December/.test(await h.textContent("#agSum")), "Host tab: Encore until Saturday 19 December");
  await h.click("#agTile > summary"); await h.waitForTimeout(300);
  check(await h.isVisible("#agEnd") && /photos/.test(await h.textContent("#agNote")), "with a way to end it early, and what that clears");
  if (SHOTS) await h.screenshot({ path: SHOTS + "/glow-host.png" });
  await h.click("#agEnd"); check(/Tap again/.test(await h.textContent("#agEnd")), "ending it needs a second tap");

  /* after the week: Sunday 20 December */
  await at("2026-12-20T10:00:00+03:00"); await p.reload(); await p.waitForTimeout(1200);
  check((await p.getAttribute("body", "data-stage")) === "after" && /Thank you for coming/.test(await p.textContent("#nowCard")), "after the 19th: the thank-you");
  check(await p.isHidden("#cheerBtn"), "and the cheer button winds down");
  check(!(await p.evaluate(() => localStorage.getItem("ckc-cid"))), "the phone's own things are cleared");

  check(!errs.length, "no page errors" + (errs.length ? ": " + errs.join(" | ") : ""));
  await br.close();
  console.log(fails ? fails + " failed" : "All afterglow phone checks passed");
  process.exit(fails ? 1 : 0);
})();
