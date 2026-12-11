/* Now singing: during the sing-along the host taps a carol; phones show it on Now with the words open,
 * the Sing list marks and opens it, the TV shows the title, a guest reading another carol gets a chip.
 *   node test/sing.cjs http://127.0.0.1:8099 "silent night" testhostkey123   (SHOTS=dir for screenshots) */
const { chromium } = require("playwright");
const [BASE = "http://127.0.0.1:8787", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
const SAT = (hm) => new Date("2026-12-12T" + hm + ":00+03:00");

(async () => {
  const browser = await chromium.launch(), errs = [];
  const SM = { viewport: { width: 360, height: 560 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  const mk = async (opts, tag) => {
    const p = await (await browser.newContext(opts)).newPage(); await p.clock.setFixedTime(SAT("16:10"));
    p.on("pageerror", (e) => errs.push(tag + ": " + e.message)); return p;
  };
  const shot = (p, n) => SHOTS ? p.screenshot({ path: SHOTS + "/" + n + ".png" }) : null;
  const tv = await mk({ viewport: { width: 1920, height: 1080 } }, "tv");
  await tv.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE) + "&host=" + KEY); await tv.waitForSelector("#tvGuests");
  const H = (p, b) => tv.evaluate(([p, b, k]) => fetch(p, { method: "POST", headers: { "X-Host-Key": k, "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json()), [p, b, KEY]);
  await H("/api/host/wipe", {}); await H("/api/host/now", { now: 3 });
  await tv.reload(); await tv.waitForSelector("#tvGuests");
  const guest = async (tag) => { const p = await mk(SM, tag); await p.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await p.waitForSelector("#welcome:not([hidden])"); await p.click("#wOk"); await p.waitForTimeout(400); return p; };
  const host = await guest("host");
  await host.goto(BASE + "/?h#host=" + KEY); await host.waitForSelector("#host:not([hidden])", { state: "attached", timeout: 10000 }); await host.goto(BASE + "/#host"); await host.waitForTimeout(600);
  check(!(await host.isVisible("#singPick")), "before the sing-along the host has no Now singing picker");
  const A = await guest("A"), B = await guest("B");
  check(!(await A.isVisible("#nowSing")), "during the recital phones show no Now singing card");

  await H("/api/host/now", { now: 7 }); await host.waitForTimeout(900);
  check(await host.isVisible("#singPick") && (await host.$$(".singbtn")).length >= 8, "in the sing-along the host sees the carol picker");
  await shot(host, "sing-host-picker");
  // B is reading another carol of their own choosing
  await B.goto(BASE + "/#carol-hark"); await B.waitForSelector("#reader:not([hidden])");
  // A sits on the Sing list
  await A.goto(BASE + "/#sing"); await A.waitForTimeout(400);
  check(!(await A.isVisible("#reader")), "no carol is pushed before the host picks one");

  await host.click('.singbtn[data-k="silent"]'); await host.waitForTimeout(250);
  check(await host.getAttribute('.singbtn[data-k="silent"]', "aria-pressed") === "true", "one tap, no confirm: Silent Night is marked on the host phone");
  await A.waitForSelector("#reader:not([hidden])", { timeout: 6000 }).catch(() => {});
  check(/Silent Night/.test(await A.textContent("#rdTitle")) && await A.isVisible("#reader"), "a guest on the Sing tab is taken to the words");
  await shot(A, "sing-reader-follows");
  await A.click("#rdClose"); await A.waitForTimeout(400);
  check(await A.isVisible(".carolbtn.singing .nowtag") && /Silent Night/.test(await A.textContent(".carolbtn.singing")), "the Sing list marks Now singing");
  await shot(A, "sing-list-marked");
  check(/Hark/.test(await B.textContent("#rdTitle")), "a guest reading another carol is not yanked away");
  check(await B.isVisible("#rdGo") && /Now singing: Silent Night/.test(await B.textContent("#rdGo")), "they get a Now singing chip instead");
  await shot(B, "sing-chip");
  await B.click("#rdGo"); await B.waitForTimeout(300);
  check(/Silent Night/.test(await B.textContent("#rdTitle")) && !(await B.isVisible("#rdGo")), "the chip takes them there");
  await B.click("#rdClose"); await B.waitForTimeout(300);
  await B.goto(BASE + "/#now"); await B.waitForTimeout(400);
  check(await B.isVisible("#nowSing") && /Silent Night/.test(await B.textContent("#nsTitle")) && /Silent night, holy night/i.test(await B.textContent("#nsWords")), "Now shows Now singing with the words open");
  const fs = await B.$eval("#nsWords", (e) => parseFloat(getComputedStyle(e).fontSize));
  check(fs >= 20, "the words are large (" + fs + "px)");
  await shot(B, "sing-now-card");
  await tv.waitForTimeout(300);
  check(/Now singing/.test(await tv.textContent("#nowLbl")) && /Silent Night/.test(await tv.textContent("#nowName")), "the TV shows the title");
  await tv.screenshot({ path: SHOTS ? SHOTS + "/sing-tv.png" : "/dev/null" });

  // moving along moves everyone (A reading the old one moves with it)
  await A.goto(BASE + "/#carol-silent"); await A.waitForSelector("#reader:not([hidden])");
  await host.click('.singbtn[data-k="wewish"]'); await A.waitForTimeout(900);
  check(/We Wish You/.test(await A.textContent("#rdTitle")), "changing the carol moves a guest along who was on the last one");
  check(/We Wish You/.test(await B.textContent("#nsTitle")), "and the Now card follows");
  // a guest can still open any other carol
  await A.click("#rdNext"); await A.waitForTimeout(200);
  check(!/We Wish You/.test(await A.textContent("#rdTitle")) && await A.isVisible("#rdGo"), "guests can still open any other carol (with the chip to go back)");
  // one tap again clears
  await host.click('.singbtn[data-k="wewish"]'); await B.waitForTimeout(900);
  check(!(await B.isVisible("#nowSing")) && /Words are on the Sing tab/.test(await tv.textContent("#nowNext")), "tapping it again clears it on phones and the TV");
  // after the sing-along it is gone again
  await host.click('.singbtn[data-k="silent"]'); await H("/api/host/now", { now: 8 }); await B.waitForTimeout(900);
  check(!(await B.isVisible("#nowSing")), "after the sing-along the card goes");
  await H("/api/host/sing", { k: null });
  check(errs.length === 0, "no page errors" + (errs.length ? ": " + errs.join(" | ") : ""));
  await browser.close();
  console.log(fails ? fails + " failed" : "All sing checks passed"); process.exit(fails ? 1 : 0);
})();
