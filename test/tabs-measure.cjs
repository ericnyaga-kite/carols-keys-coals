/* How much scrolling each tab needs, in screens, at 360x740: guest and host.
 *   OUT=/tmp/tabs-before node test/tabs-measure.cjs http://127.0.0.1:8099 "silent night" testhostkey123
 * Writes OUT/<role>-<tab>[-<segment>].png (full page) and OUT/measure.json. */
const { chromium } = require("playwright");
const fs = require("fs");
const [BASE = "http://127.0.0.1:8099", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const OUT = process.env.OUT || "/tmp/tabs";
fs.mkdirSync(OUT, { recursive: true });
const PHONE = { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
(async () => {
  const browser = await chromium.launch();
  const rows = [];
  { // start from a clean day so no game card or leftover notes skew the heights
    const c = await browser.newContext(); const w = await c.newPage(); await w.goto(BASE + "/#code=" + encodeURIComponent(CODE));
    await w.evaluate((k) => fetch("/api/host/wipe", { method: "POST", headers: { "X-Host-Key": k, "Content-Type": "application/json" }, body: "{}" }), KEY); await c.close();
  }
  for (const role of ["guest", "host"]) {
    const ctx = await browser.newContext(PHONE);
    const p = await ctx.newPage();
    await p.goto(BASE + "/#code=" + encodeURIComponent(CODE) + (role === "host" ? "&host=" + KEY : ""));
    await p.waitForSelector("#wOk", { timeout: 15000 }).then(() => p.click("#wOk")).catch(() => {});
    await p.evaluate(() => { const x = document.getElementById("installX"); if (x && x.offsetParent) x.click(); });
    if (role === "host") await p.waitForSelector("#host:not([hidden]), a[data-tab=host]", { timeout: 10000 }).catch(() => {});
    await p.waitForTimeout(500);
    const tabs = await p.$$eval("#tabs a[data-tab]", (as) => as.filter((a) => !a.hidden && a.offsetParent).map((a) => a.dataset.tab));
    for (const t of tabs) {
      await p.click('#tabs a[data-tab="' + t + '"]'); await p.waitForTimeout(350);
      const segs = await p.$$eval('.view[data-view="' + t + '"] .segs button[data-seg]', (bs) => bs.filter((b) => !b.hidden).map((b) => b.dataset.seg)).catch(() => []);
      for (const seg of segs.length ? segs : [null]) {
        if (seg) { await p.click('.view[data-view="' + t + '"] .segs button[data-seg="' + seg + '"]'); await p.waitForTimeout(250); }
        await p.evaluate(() => window.scrollTo(0, 0));
        const m = await p.evaluate(() => ({ h: document.documentElement.scrollHeight, vh: innerHeight }));
        const screens = Math.round((m.h / m.vh) * 10) / 10;
        const id = role + "-" + t + (seg ? "-" + seg : "");
        await p.screenshot({ path: OUT + "/" + id + ".png", fullPage: true });
        rows.push({ id, role, tab: t, seg, screens, px: m.h });
        console.log(id.padEnd(26), screens, "screens");
      }
    }
    await ctx.close();
  }
  fs.writeFileSync(OUT + "/measure.json", JSON.stringify(rows, null, 1));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
