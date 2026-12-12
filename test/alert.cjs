/* Low-spirit alert: permission is asked only from the button, a phone notification (tagged, replaces itself) when
 * allowed, a banner when not, honest notes for iPhone, and quiet during a performance.
 *   node test/alert.cjs http://127.0.0.1:8099 "silent night" testhostkey123 */
const { chromium, devices } = require("playwright");
const [BASE = "http://127.0.0.1:8787", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
/* records notifications and permission asks instead of showing them */
const SPY = `window.__asks = 0; window.__notes = [];
  if (window.Notification) { const real = Notification.requestPermission; Notification.requestPermission = function () { window.__asks++; return real.call(Notification); }; }
  if (window.ServiceWorkerRegistration) ServiceWorkerRegistration.prototype.showNotification = function (t, o) { window.__notes.push({ t, tag: o.tag, vibrate: o.vibrate, silent: o.silent, ri: o.requireInteraction, url: o.data && o.data.url }); return Promise.resolve(); };`;
const SAT = (hm) => new Date("2026-12-12T" + hm + ":00+03:00");
(async () => {
  const br = await chromium.launch(), errs = [];
  const H = (p, b) => fetch(BASE + p, { method: "POST", headers: { "X-Host-Key": KEY, "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json());
  await H("/api/host/acts", { stickers: true, zones: true, spirit: true, share: true }); await H("/api/host/now", { now: -1 });
  async function phone(dev, perms, hm) {
    const ctx = await br.newContext({ ...devices[dev], permissions: perms || [] }); await ctx.addInitScript(SPY);
    const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
    await p.clock.setFixedTime(SAT(hm || "13:30"));
    await p.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await p.waitForSelector("#welcome:not([hidden])"); await p.click("#wOk");
    await p.goto(BASE + "/#play"); await p.waitForTimeout(600);
    await p.click('.segs[data-for="play"] button[data-seg="zones"]'); await p.fill("#zoneCode", "COALS"); await p.click('#codeForm button[type="submit"]'); await p.waitForSelector("#reveal:not([hidden])"); await p.click("#rvOk");
    return p;
  }
  const runDown = async (p) => { await p.clock.setFixedTime(new Date(SAT("13:30").getTime() + 61 * 60000)); await p.waitForTimeout(31000); };
  /* Android with notifications allowed */
  const a = await phone("Pixel 7", ["notifications"]);
  check((await a.evaluate(() => window.__asks)) === 0, "nothing asks for notifications on load");
  // headless Chromium reports notifications as denied even when granted, so stand in for a phone that allowed them
  await a.evaluate(() => Object.defineProperty(Notification, "permission", { get: () => "granted" }));
  await a.click("#spAlert"); await a.waitForTimeout(300);
  check(/alerts are on/i.test(await a.textContent("#spAlert")) && /phone notification/.test(await a.textContent("#spAlertNote")) && /Nothing is sent once you close it/.test(await a.textContent("#spAlertNote")), "the button turns alerts on and says honestly when they work: " + await a.textContent("#spAlertNote"));
  if (SHOTS) await a.screenshot({ path: SHOTS + "/alert-on.png" });
  await runDown(a);
  const n = await a.evaluate(() => window.__notes);
  check(n.length === 1 && n[0].tag === "ckc-spirit" && n[0].silent === false && n[0].ri === false && n[0].vibrate && n[0].url === "/#play", "running low sends one tagged phone notification (replaces itself, vibrates, phone's own sound, opens Play): " + JSON.stringify(n[0] || {}));
  /* Android with notifications blocked: banner instead */
  const b = await phone("Pixel 7", []);
  await b.evaluate(() => Object.defineProperty(Notification, "permission", { get: () => "denied" }));
  await b.click("#spAlert"); await b.waitForTimeout(300);
  check(/blocked/.test(await b.textContent("#spAlertNote")), "blocked in settings: the note says a banner will show instead");
  await runDown(b);
  check(await b.isVisible("#spBanner") && (await b.evaluate(() => window.__notes.length)) === 0, "blocked: the banner shows, no notification");
  if (SHOTS) await b.screenshot({ path: SHOTS + "/alert-banner.png" });
  await b.click("#spBannerX"); await b.waitForTimeout(200);
  check(!(await b.isVisible("#spBanner")), "the banner goes when dismissed");
  /* iPhone in Safari (not on the Home Screen) */
  const i = await phone("iPhone 13", []);
  await i.click("#spAlert"); await i.waitForTimeout(300);
  check(/Home Screen/.test(await i.textContent("#spAlertNote")) && (await i.evaluate(() => window.__asks)) === 0, "iPhone in Safari: says notifications need the Home Screen app, and doesn't ask");
  if (SHOTS) await i.screenshot({ path: SHOTS + "/alert-iphone.png" });
  /* during a performance: no alert */
  await H("/api/host/now", { now: 2 });
  const q = await phone("Pixel 7", ["notifications"], "15:20"); await q.evaluate(() => Object.defineProperty(Notification, "permission", { get: () => "granted" })); await q.click("#spAlert");
  await q.clock.setFixedTime(new Date(SAT("15:20").getTime() + 61 * 60000)); await q.waitForTimeout(31000);
  check((await q.evaluate(() => window.__notes.length)) === 0 && !(await q.isVisible("#spBanner")), "while someone is playing: no notification and no banner");
  await H("/api/host/now", { now: -1 });
  check(!errs.length, "no page errors" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));
  await br.close();
  console.log(fails ? fails + " failed" : "All alert checks passed"); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
