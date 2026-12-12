/* Play subtabs: Spirit / Team / Zones / Carols. Spirit first, the last one is remembered on the phone,
 * links into Play land where they should, and each section shows only its own cards. */
const { chromium, devices } = require("playwright");
const [BASE = "http://127.0.0.1:8787", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
(async () => {
  const br = await chromium.launch(), errs = [];
  const H = (p, b) => fetch(BASE + p, { method: "POST", headers: { "X-Host-Key": KEY, "Content-Type": "application/json" }, body: JSON.stringify(b || {}) }).then((r) => r.json());
  await H("/api/host/acts", { stickers: true, zones: true, spirit: true, share: true, jump: true, quest: true }); await H("/api/host/now", { now: -1 });
  const c = await br.newContext({ ...devices["iPhone 13"] }); const p = await c.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await p.waitForSelector("#welcome:not([hidden])"); await p.click("#wOk");
  await p.goto(BASE + "/#play"); await p.waitForTimeout(900);
  const seg = (s) => `.segs[data-for="play"] button[data-seg="${s}"]`;
  const pressed = () => p.$eval('.segs[data-for="play"] button[aria-pressed="true"]', (b) => b.dataset.seg);
  const labels = await p.$$eval('.segs[data-for="play"] button:not([hidden])', (bs) => bs.map((b) => b.textContent.trim()));
  check(labels.join("|") === "Spirit|Team|My cards|Carols", "Play has Spirit, Team, My cards (Zones) and Carols: " + labels.join(", "));
  check((await pressed()) === "spirit" && await p.isVisible("#spiritCard") && await p.isVisible("#spShare") && await p.isVisible("#shareCard"), "Spirit opens first: the meter, Share the cheer under it and the Share card");
  check(await p.isVisible("#spJump") && await p.isVisible("#jumpCard"), "Jump to refill sits under the meter too, and its card follows");
  const order = await p.evaluate(() => ["spiritCard", "shareCard", "jumpCard"].map((i) => document.getElementById(i).getBoundingClientRect().top));
  check(order[0] < order[1] && order[1] < order[2], "order on Spirit: meter, Share the cheer, Jump");
  check(await p.isHidden("#zonesCard") && await p.isHidden("#myTeam"), "Spirit shows only spirit cards");
  const tb = await p.$eval(".segs[data-for='play']", (n) => getComputedStyle(n).position); check(tb === "sticky", "the subtabs stay at the top while scrolling");
  const h = await p.$eval(seg("team"), (b) => b.getBoundingClientRect().height); check(h >= 44, "subtab buttons are big enough to tap: " + Math.round(h) + "px");
  if (SHOTS) await p.screenshot({ path: SHOTS + "/playtabs-spirit.png" });
  await p.click(seg("team")); await p.waitForTimeout(300);
  check(await p.isVisible("#myTeam") && await p.isHidden("#spiritCard") && await p.isHidden("#zonesCard"), "Team shows your team and the scores only");
  if (SHOTS) await p.screenshot({ path: SHOTS + "/playtabs-team.png" });
  await p.reload(); await p.waitForTimeout(900); await p.goto(BASE + "/#now"); await p.waitForTimeout(300); await p.click('#tabs a[data-tab="play"]'); await p.waitForTimeout(400);
  check((await pressed()) === "team", "Play remembers the last section on the phone (Team after a reload)");
  await p.click(seg("zones")); await p.waitForTimeout(300);
  check(await p.isVisible("#zonesCard") && await p.isHidden("#spiritCard"), "Zones shows the cards and zone codes");
  if (SHOTS) await p.screenshot({ path: SHOTS + "/playtabs-zones.png" });
  await p.goto(BASE + "/#requests"); await p.waitForTimeout(500);
  check((await pressed()) === "req" && await p.isVisible("#reqForm"), "the #requests link opens Carols");
  await p.goto(BASE + "/#now"); await p.waitForTimeout(300);
  if (await p.isVisible("#nowShare")) { await p.click("#nowShare"); await p.waitForTimeout(400); check((await pressed()) === "spirit" && await p.isVisible("#shareCard"), "Share the cheer on Now lands on Spirit"); }
  await p.click(seg("team")); await p.evaluate(() => window.__ckcSpirit && window.__ckcSpirit(12)); await p.waitForTimeout(600);
  if (await p.isVisible("#spBannerGo")) { await p.click("#spBannerGo"); await p.waitForTimeout(500); check((await pressed()) === "spirit" && await p.isVisible("#spiritCard"), "the low-spirit banner's Top up lands on the meter"); }
  else check(true, "(no low banner shown in this run)");
  await H("/api/host/acts", { zones: false }); await p.waitForTimeout(1200);
  check(await p.isHidden(seg("zones")) && await p.isVisible(seg("spirit")), "zones off: the Zones section goes, Spirit stays");
  await H("/api/host/acts", { zones: true, spirit: false }); await p.waitForTimeout(1200);
  check(/Share the cheer/.test(await p.textContent(seg("spirit"))) && await p.isVisible("#shareCard"), "spirit off: the first section is called Share the cheer and still holds it");
  await H("/api/host/acts", { spirit: true });
  check(!errs.length, "no page errors" + (errs.length ? ": " + errs.join(" | ") : ""));
  await br.close();
  console.log(fails ? fails + " failed" : "All Play tab checks passed"); process.exit(fails ? 1 : 0);
})();
