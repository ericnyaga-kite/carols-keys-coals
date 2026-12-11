/* Christmas spirit refills: each phone's meter runs down, a zone visit (typed code or a tablet read) fills it,
 * the same zone twice in a row does not, and the host switch hides it.
 *   node test/spirit.cjs http://127.0.0.1:8099 "silent night" testhostkey123
 * SHOTS=dir saves screenshots. */
const { chromium, devices } = require("playwright");
const [BASE = "http://127.0.0.1:8787", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch();
  const errs = [];
  const shot = (p, name) => SHOTS ? p.screenshot({ path: SHOTS + "/" + name + ".png" }) : null;
  const ctx = await browser.newContext({ ...devices["iPhone 13"] });
  const g = await ctx.newPage();
  g.on("pageerror", (e) => errs.push(e.message));
  const H = (path, body) => g.evaluate(([p, b, k]) => fetch(p, { method: "POST", headers: { "X-Host-Key": k, "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json()), [path, body, KEY]);
  await g.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await g.waitForSelector("#welcome:not([hidden])"); await g.click("#wOk");
  await H("/api/host/acts", { stickers: true, zones: true, spirit: true, quest: true, tune: true, charades: true, cheer: true });
  await g.waitForTimeout(500);
  const openZones = async () => { await g.click('#tabs a[data-tab="play"]'); await g.waitForTimeout(400); await g.click('.segs[data-for="play"] button[data-seg="zones"]'); await g.waitForTimeout(300); };
  await openZones();
  check(await g.isVisible("#spiritCard"), "spirit meter shows on the Zones section");
  check(/Full of Christmas spirit/.test(await g.textContent("#spiritTxt")), "a new phone starts full: " + await g.textContent("#spiritTxt"));
  check(/piano or the garden or the coals/.test(await g.textContent("#spiritHow")) && /sticker or card/.test(await g.textContent("#spiritHow")), "says where and how to refill");
  await shot(g, "spirit-full");

  /* it runs down: pretend an hour has passed on this phone */
  await g.evaluate(() => { window.__realNow = Date.now; const real = Date.now; const off = 61 * 60 * 1000; Date.now = () => real() + off; });
  await g.evaluate(() => window.dispatchEvent(new Event("focus")));
  await g.waitForTimeout(100);
  await g.evaluate(() => { document.querySelector('.segs[data-for="play"] button[data-seg="req"]').click(); document.querySelector('.segs[data-for="play"] button[data-seg="zones"]').click(); });
  await g.waitForTimeout(31000);
  const low = await g.getAttribute("#spiritBar", "aria-valuenow");
  check(+low < 25 && /Running low/.test(await g.textContent("#spiritTxt")), "after an hour the meter is low: " + low + "% " + await g.textContent("#spiritTxt"));
  check(await g.isVisible("#toast") && /running low/i.test(await g.textContent("#toast")), "the phone is nudged once when it runs low");
  await shot(g, "spirit-low");
  await g.evaluate(() => { Date.now = window.__realNow; });

  /* refill by typed code */
  await g.fill("#zoneCode", "PIANO"); await g.click('#codeForm button[type="submit"]');
  await g.waitForSelector("#reveal:not([hidden])", { timeout: 8000 }).catch(async () => console.log("zoneMsg:", await g.textContent("#zoneMsg")));
  check(/refilled to 100%/.test(await g.textContent("#rvSpirit")), "typed code at the piano refills: " + await g.textContent("#rvSpirit"));
  await shot(g, "spirit-refilled");
  await g.click("#rvOk");
  check((await g.getAttribute("#spiritBar", "aria-valuenow")) === "100", "meter back to 100%");
  check(!/the piano/.test(await g.textContent("#spiritHow")) && /different zone/.test(await g.textContent("#spiritHow")), "next refill points to a different zone");
  /* same zone again straight away */
  await g.fill("#zoneCode", "PIANO"); await g.click('#codeForm button[type="submit"]');
  await g.waitForSelector("#reveal:not([hidden])", { timeout: 8000 });
  check(/different zone/.test(await g.textContent("#rvSpirit")), "same zone twice in a row does not refill");
  await g.click("#rvOk");

  /* refill by a tablet read of this phone's sticker */
  await g.evaluate(() => fetch("/api/me/sticker", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ n: 42 }) }));
  await g.reload(); await g.waitForTimeout(1200);
  const tab = await browser.newPage();
  await tab.goto(BASE + "/games/zone.html?zone=garden#code=" + encodeURIComponent(CODE) + "&host=" + KEY); await tab.waitForTimeout(1200);
  await tab.evaluate(() => { CKC.tags["E2AA0042"] = undefined; });
  await tab.evaluate(() => window.CKCLive && CKCLive.tags({ E2AA0042: 42 }));
  await tab.waitForTimeout(500); await tab.reload(); await tab.waitForTimeout(1500);
  await tab.evaluate(() => CKC.emit("E2AA0042", -30, "uhf"));
  await tab.waitForSelector("#phone:not(.hidden)", { timeout: 8000 }).catch(() => {});
  check(/spirit refilled/.test(await tab.textContent("#phonesub")), "zone tablet says the spirit was refilled: " + await tab.textContent("#phonesub"));
  await shot(tab, "spirit-tablet");
  await g.waitForSelector("#reveal:not([hidden])", { timeout: 8000 });
  check(/refilled/.test(await g.textContent("#rvSpirit")), "the phone shows the refill from the tablet read");
  await g.click("#rvOk");

  /* host switch off: meter and refill lines go */
  await H("/api/host/acts", { spirit: false }); await g.waitForTimeout(800);
  await openZones();
  check(await g.isHidden("#spiritCard"), "spirit off: meter hidden");
  await g.fill("#zoneCode", "COALS"); await g.click('#codeForm button[type="submit"]');
  await g.waitForSelector("#reveal:not([hidden])", { timeout: 8000 });
  check(await g.isHidden("#rvSpirit"), "spirit off: zone reveal has no spirit line");
  await g.click("#rvOk");
  await H("/api/host/acts", { spirit: true, zones: false }); await g.waitForTimeout(800);
  check(await g.isVisible("#spiritCard"), "zones off, Share the cheer on: the meter stays (sharing tops it up)");
  await H("/api/host/acts", { share: false }); await g.waitForTimeout(800);
  check(await g.isHidden("#spiritCard"), "zones and Share the cheer off: meter hidden too (nowhere to refill)");
  await H("/api/host/acts", { share: true }); await g.waitForTimeout(300);
  await H("/api/host/acts", { zones: true }); await g.waitForTimeout(800);
  /* stickers off: refill text mentions only the typed code */
  await H("/api/host/acts", { stickers: false }); await g.waitForTimeout(800); await openZones();
  check(!/sticker/i.test(await g.textContent("#spiritHow")), "stickers off: refill text asks only for the typed code");
  await H("/api/host/acts", { stickers: true });

  check(!errs.length, "no page errors" + (errs.length ? ": " + errs.join(" | ") : ""));
  await browser.close();
  console.log(fails ? fails + " failed" : "all spirit checks passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
