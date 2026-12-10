/* End-to-end check on two phones (guest + host).
 *   node test/smoke.cjs http://127.0.0.1:8787 "silent night" testhostkey123
 * Needs Playwright with Chromium. */
const { chromium, devices } = require("playwright");
const [BASE = "http://127.0.0.1:8787", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const mk = async () => {
    const c = await b.newContext({ ...devices["iPhone 13"] });
    const p = await c.newPage();
    p.on("pageerror", (e) => errs.push(String(e)));
    p.on("console", (m) => { if (m.type() === "error" && !/ERR_INTERNET_DISCONNECTED|401|403/.test(m.text())) errs.push(m.text()); });
    return [c, p];
  };
  const [c1, guest] = await mk();
  const [, host] = await mk();

  await guest.goto(BASE + "/");
  check(await guest.isVisible("#gate"), "gate shows before passcode");
  await guest.fill("#code", "wrong"); await guest.click("#gate button"); await guest.waitForTimeout(400);
  check((await guest.textContent("#msg")).includes("didn’t work"), "wrong passcode refused");
  await guest.fill("#code", CODE); await guest.click("#gate button");
  await guest.waitForSelector("#perfs .perf");
  check(true, "passcode lets guest in");

  await host.goto(BASE + "/#code=" + encodeURIComponent(CODE) + "&host=" + KEY);
  await host.waitForSelector("#perfs .perf"); await host.waitForTimeout(800);
  check(await host.isVisible("#host summary"), "host link turns on host controls");
  check(await guest.isHidden("#host"), "guests do not see host controls");

  await host.evaluate((k) => fetch("/api/host/wipe", { method: "POST", headers: { "Content-Type": "application/json", "X-Host-Key": k }, body: "{}" }), KEY);
  await host.reload(); await host.waitForSelector("#perfs .perf"); await guest.waitForTimeout(800);
  await host.click("#host summary"); await host.click("#next"); await host.click("#next");
  await guest.waitForTimeout(800);
  check((await guest.textContent("#nowText")) === "II. Sifu", "playing-now marker reaches guest");

  for (let i = 0; i < 6; i++) await guest.click("#player-1 .clap");
  await guest.waitForTimeout(1800);
  check((await host.textContent("#player-1 .clap-count")).startsWith("6 claps"), "applause reaches host");

  await guest.selectOption("#reqPick", "Silent Night"); await guest.fill("#reqName", "Wanjiru Kamau"); await guest.click("#reqForm button");
  await guest.waitForTimeout(500);
  await host.selectOption("#reqPick", "Silent Night"); await host.click("#reqForm button"); await host.waitForTimeout(800);
  const wall = await guest.textContent("#wall");
  check(wall.includes("Asked by Wanjiru") && wall.includes("♥ 2"), "request wall: first name only, duplicate merges into a vote");

  await guest.selectOption("#noteTo", "2"); await guest.fill("#noteText", "Beautiful playing! <b>wow</b>"); await guest.click("#noteForm button");
  await guest.waitForTimeout(600);
  await host.click("#keepChips button:nth-child(3)"); await host.waitForTimeout(300);
  check((await host.textContent("#keepList")).includes("<b>wow</b>"), "note reaches keepsake, shown as plain text");
  const [dl] = await Promise.all([host.waitForEvent("download", { timeout: 5000 }).catch(() => null), host.click("#keepSave")]);
  if (dl) await dl.saveAs("/tmp/keepsake.png");
  check(!!dl, "keepsake picture downloads");

  // games: host phone asks a play-along question, guest answers for a team
  await host.evaluate(() => { document.getElementById("host").open = true; });
  await host.selectOption("#hgAnswer", { label: "Silent Night" }); await host.click("#hgAsk");
  await guest.waitForSelector("#joinin:not([hidden])", { timeout: 5000 });
  check(true, "play-along card pops up on guest phone");
  await guest.click("#jiTeams button:nth-child(2)");
  await guest.click("#jiOpts button:text-is('Silent Night')"); await guest.waitForTimeout(600);
  check((await host.textContent("#hgNote")).startsWith("1 phones"), "host sees the answer count");
  await host.click("#hgReveal"); await guest.waitForTimeout(800);
  check((await guest.textContent("#jiMsg")).includes("You got it") && (await guest.textContent("#jiMsg")).includes("Crowd point for 🎄 Trees"), "reveal shows result and crowd point");
  check((await guest.textContent("#scores li.mine .pts")) === "1", "team score updates on guest phone");
  // a tablet game page using /live.js: sticker claps and points feed the same totals
  await host.evaluate(() => new Promise((res) => { const s = document.createElement("script"); s.src = "/live.js"; s.onload = res; document.head.appendChild(s); }));
  await host.evaluate(() => Promise.all([CKCLive.clap(0, 4), CKCLive.addPoints(1, 2), CKCLive.quest({ found: 2, total: 6, lines: ["Silent night, holy night!", "All is calm, all is bright"] })]));
  await guest.waitForTimeout(1200);
  check((await guest.textContent("#player-0 .clap-count")).startsWith("4 claps"), "sticker claps from a tablet add to phone totals");
  check((await guest.textContent("#scores li.mine .pts")) === "3", "tablet points add to the same team score");
  check((await guest.textContent("#questCount")).startsWith("2 of 6"), "quest progress shows on phones");
  await host.click("#hgClear"); await guest.waitForTimeout(600);
  check(await guest.isHidden("#joinin"), "clearing takes the card off phones");

  await c1.setOffline(true);
  await guest.selectOption("#noteTo", "0"); await guest.fill("#noteText", "Offline note"); await guest.click("#noteForm button");
  await guest.waitForTimeout(300);
  check((await guest.textContent("#noteMsg")).includes("Saved on this phone"), "offline note is kept on the phone");
  await guest.reload().catch(() => {});
  check((await guest.locator(".carol").count()) === 11, "page and words load with no signal");
  await c1.setOffline(false);
  await guest.waitForTimeout(8000);
  check((await host.textContent("#keepChips button:nth-child(1)")).includes("(1)"), "offline note sends once back online");

  check(errs.length === 0, "no page errors " + (errs.length ? JSON.stringify(errs) : ""));
  await guest.goto(BASE + "/#programme"); await guest.waitForTimeout(800); await guest.screenshot({ path: "/tmp/s1.png" });
  await guest.goto(BASE + "/#requests"); await guest.waitForTimeout(600); await guest.screenshot({ path: "/tmp/s2.png" });
  await host.goto(BASE + "/#notes"); await host.waitForTimeout(800); await host.screenshot({ path: "/tmp/s3.png" });
  await b.close();
  console.log(fails ? fails + " failed" : "all passed");
  process.exit(fails ? 1 : 0);
})();
