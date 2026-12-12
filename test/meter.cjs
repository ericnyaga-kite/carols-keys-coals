/* The spirit meter on the Play tab: one of two looks (snow globe or tree lights) picked at random per phone and
 * kept, "Change look" in More, the "Fill it up" top-up on every rise, the sound cue, the Sound/Vibrate switches,
 * and the fit at 390 and 320px (Share the cheer above the fold).
 *   node test/meter.cjs http://127.0.0.1:8099 "silent night" testhostkey123
 * SHOTS=dir saves screenshots. */
const { chromium, devices } = require("playwright");
const [BASE = "http://127.0.0.1:8787", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
(async () => {
  const br = await chromium.launch(), errs = [];
  const H = (p, b) => fetch(BASE + p, { method: "POST", headers: { "X-Host-Key": KEY, "Content-Type": "application/json" }, body: JSON.stringify(b || {}) }).then((r) => r.json());
  await H("/api/host/acts", { stickers: true, zones: true, spirit: true, share: true, jump: true }); await H("/api/host/now", { now: -1 });
  async function phone(o, look) {
    const c = await br.newContext(o); if (look) await c.addInitScript((l) => { try { if (!localStorage.getItem("ckc-meter")) localStorage.setItem("ckc-meter", l); } catch (e) {} }, look);
    const p = await c.newPage(); p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await p.waitForSelector("#welcome:not([hidden])"); await p.click("#wOk");
    await p.goto(BASE + "/#play"); await p.waitForTimeout(900); return p;
  }
  const looks = [];
  for (let i = 0; i < 8; i++) { const c = await br.newContext(); const p = await c.newPage(); await p.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await p.waitForSelector("#welcome:not([hidden])"); await p.click("#wOk"); await p.goto(BASE + "/#play"); await p.waitForTimeout(500); looks.push(await p.evaluate(() => localStorage.getItem("ckc-meter"))); await c.close(); }
  check(looks.every((l) => l === "globe" || l === "lights") && looks.includes("globe") && looks.includes("lights"), "each new phone gets one of the two looks at random: " + looks.join(" "));
  for (const [W, Hh, tag] of [[390, 844, "390"], [320, 640, "320"]]) for (const look of ["globe", "lights"]) {
    const p = await phone({ viewport: { width: W, height: Hh }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, look);
    await p.click('.segs[data-for="play"] button[data-seg="spirit"]').catch(() => {}); await p.waitForTimeout(300);
    const m = await p.evaluate(() => { const b = document.getElementById("spiritBar"), s = document.getElementById("spShare").getBoundingClientRect(), nav = document.querySelector(".tabs") || document.querySelector("#tabs"); return { lights: b.classList.contains("gl-lights"), bulbs: b.querySelectorAll(".gl-bulb").length, shareBottom: s.bottom, navTop: nav ? nav.getBoundingClientRect().top : innerHeight, pct: document.getElementById("spiritPct").textContent, off: [...document.querySelectorAll("#spiritCard *")].filter((e) => e.offsetParent && e.getBoundingClientRect().right > innerWidth + 1).length }; });
    check(m.lights === (look === "lights") && m.bulbs === 13, `${tag}px ${look}: the ${look === "globe" ? "snow globe" : "tree lights"} with 13 bulbs, ${m.pct}`);
    check(m.shareBottom <= m.navTop && m.off === 0, `${tag}px ${look}: Share the cheer is above the fold (bottom ${Math.round(m.shareBottom)} ≤ ${Math.round(m.navTop)}) and nothing runs off`);
    await p.evaluate(() => window.__ckcSpirit(12)); await p.waitForTimeout(800);
    const lowFit = await p.evaluate(() => ({ banner: !document.getElementById("spBanner").hidden, b: document.getElementById("spShare").getBoundingClientRect().bottom, nav: (document.querySelector(".tabs") || document.querySelector("#tabs")).getBoundingClientRect().top }));
    check(lowFit.b <= lowFit.nav, `${tag}px ${look}: at 12%${lowFit.banner ? " with the low banner" : ""} Share the cheer is still above the fold (${Math.round(lowFit.b)} ≤ ${Math.round(lowFit.nav)})`);
    if (SHOTS) { for (const v of [0, 20, 60, 100]) { await p.evaluate((v) => window.__ckcSpirit(v), v); await p.waitForTimeout(2700); await p.screenshot({ path: `${SHOTS}/meter-${look}-${tag}-${v}.png` }); } }
    if (look === "globe" && tag === "390") {
      /* a rise plays the top-up: pop, sparkles, count-up, bulbs one by one */
      await p.evaluate(() => window.__ckcSpirit(30)); await p.waitForTimeout(300);
      await p.evaluate(() => window.__ckcSpirit(90));
      await p.waitForTimeout(250);
      const a = await p.evaluate(() => ({ pop: /pop[12]/.test(document.getElementById("spiritCard").className), spk: document.querySelectorAll("#spiritCard .spk").length, swirl: document.getElementById("spiritBar").classList.contains("gl-swirl") }));
      check(a.pop && a.spk >= 12 && a.swirl, "a rise plays the Fill it up top-up: pop, " + a.spk + " sparkles, a snow swirl");
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/meter-topup.png` });
      await p.waitForTimeout(2200);
      check((await p.textContent("#spiritPct")) === "90%" && (await p.$$eval("#spiritBar .gl-bulb.on", (b) => b.length)) === 12, "it counts up to 90% and 12 of 13 bulbs light");
      await p.evaluate(() => window.__ckcSpirit(100)); await p.waitForTimeout(250);
      check(await p.isVisible("#spiritCard .full-msg") && /pop2/.test(await p.getAttribute("#spiritCard", "class")), "filling up gets the big celebration: 'Full of spirit!'");
      /* the slow run-down does not pop */
      await p.waitForTimeout(2200); await p.evaluate(() => window.__ckcSpirit(80)); await p.waitForTimeout(700);
      check((await p.$$eval("#spiritCard .spk", (s) => s.length)) === 0 && (await p.textContent("#spiritPct")) === "80%", "running down just updates, no pop");
      /* sound cue and switches */
      const fresh = await phone({ ...devices["Pixel 7"] }, "globe");
      check(await fresh.isVisible("#spSound") || (await fresh.evaluate(() => !CKCGlobe.locked())), "before any tap: a small 'Tap for sound' cue (sound is locked until a tap)");
      await fresh.click("#spSound").catch(() => {}); await fresh.waitForTimeout(400);
      check(await fresh.isHidden("#spSound"), "after a tap the cue goes");
      await fresh.click('#tabs a[data-tab="more"]'); await fresh.waitForTimeout(300);
      check(await fresh.isVisible("#swSnd") && await fresh.isVisible("#swVib") && await fresh.isVisible("#swLook"), "More has Sound, Vibrate and Change look");
      await fresh.click("#swLook"); await fresh.waitForTimeout(300);
      check((await fresh.evaluate(() => localStorage.getItem("ckc-meter"))) === "lights", "Change look flips it and keeps it on the phone");
      await fresh.reload(); await fresh.waitForTimeout(900); await fresh.goto(BASE + "/#play"); await fresh.waitForTimeout(700);
      check(await fresh.evaluate(() => document.getElementById("spiritBar").classList.contains("gl-lights")), "after a reload it is still the tree lights (never switches by itself)");
      await fresh.click('#tabs a[data-tab="more"]'); await fresh.click("#swSnd"); await fresh.waitForTimeout(100);
      check((await fresh.evaluate(() => localStorage.getItem("ckc-snd"))) === "0", "the Sound switch turns sound off and is kept");
      if (SHOTS) await fresh.screenshot({ path: `${SHOTS}/meter-more.png` });
    }
    await p.context().close();
  }
  check(errs.length === 0, "no page errors" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));
  await br.close();
  console.log(fails ? fails + " failed" : "All meter checks passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
