/* Jump to refill: the server caps (count, 10-minute gap, 3 a day, locked until you share), the host switch, and a
 * phone that counts jumps from real devicemotion events, stops when the page is hidden, and says so honestly.
 *   node test/jump.cjs http://127.0.0.1:8099 "silent night" testhostkey123
 * SHOTS=dir saves 390x844 and 320x640 screenshots. */
const { chromium, devices } = require("playwright");
const path = require("path");
const { pathToFileURL } = require("url");
const [BASE = "http://127.0.0.1:8787", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };

(async () => {
  /* ---------- the rules, straight against the room code ---------- */
  const core = await import(pathToFileURL(path.join(__dirname, "..", "src", "core.js")).href);
  const s = core.emptyState("2026-12-12");
  const ctx = (gid) => ({ gid, ip: gid, allow: () => true });
  const join = (gid, nick) => { s.guests[gid] = { nick, team: 0, by: "", at: Date.now() - 60000, baubles: 0, hung: 0, invites: 0 }; };
  const [A, B, C, D] = ["aaaaaaaaaa", "bbbbbbbbbb", "cccccccccc", "dddddddddd"];
  join(A, "Jolly Otter"); join(B, "Merry Fox"); join(C, "Snowy Owl"); join(D, "Cosy Elf");
  const jump = (g, n) => core.handle(s, "POST", "/api/jump", { count: n == null ? core.JUMP_N : n }, ctx(g));
  const share = (g, other) => core.handle(s, "POST", "/api/share", { code: core.handle(s, "POST", "/api/share/code", {}, ctx(other)).body.code }, ctx(g));
  check(core.me(s, A).jump.on && core.me(s, A).jump.left === core.JUMP_CAP && !core.me(s, A).jump.lock, "a new phone can jump: " + core.JUMP_CAP + " left, not locked");
  check(jump(A, 3).status === 400, "fewer than " + core.JUMP_N + " jumps is refused");
  let r = jump(A);
  check(r.status === 200 && r.body.spirit.level - r.body.spirit.was === core.JUMP_ADD && core.JUMP_ADD <= 10, "ten jumps: +" + core.JUMP_ADD + "% (small, never a full refill)");
  check(!s.guests[A].sp.z, "a jump is not a zone visit: the zone rule is untouched");
  r = jump(A);
  check(r.status === 409 && /Share the cheer with someone to unlock another jump/.test(r.body.error) && core.me(s, A).jump.lock, "the next jump is locked until this phone shares the cheer");
  check(share(B, A).status === 200 && !core.me(s, A).jump.lock, "A shows their code and B scans it: A's next jump unlocks (giving counts)");
  r = jump(A);
  check(r.status === 429 && /again in 10 min/.test(r.body.error), "and still one jump refill per 10 minutes");
  s.guests[A].jp.at -= core.JUMP_GAP_MS;
  check(jump(A).status === 200, "after 10 minutes and a share, jump number 2 works");
  s.guests[A].sh.at = 0; check(share(A, C).status === 200 && !core.me(s, A).jump.lock, "A scans C: unlocked again (receiving counts too)");
  s.guests[A].jp.at -= core.JUMP_GAP_MS;
  check(jump(A).status === 200, "jump number 3 works");
  s.guests[A].sh.at = 0; share(A, D); s.guests[A].jp.at -= core.JUMP_GAP_MS;
  r = jump(A);
  check(r.status === 409 && /all 3 jump refills/.test(r.body.error) && core.me(s, A).jump.left === 0, "a fourth is refused: " + core.JUMP_CAP + " a day at most");
  s.acts = Object.assign(core.allOn(), { jump: false });
  check(jump(B).status === 409 && !core.me(s, B).jump.on, "switched off: refused, and the phone is told it is off");
  s.acts = Object.assign(core.allOn(), { spirit: false });
  check(jump(B).status === 409, "with the spirit meter off there is nothing to refill");
  s.acts = core.allOn();
  const limited = core.handle(s, "POST", "/api/jump", { count: 10 }, { gid: B, ip: B, allow: () => false });
  check(limited.status === 429, "the jump call is rate-limited per connection");

  /* ---------- on phones ---------- */
  const br = await chromium.launch(), errs = [];
  const H = (p, b) => fetch(BASE + p, { method: "POST", headers: { "X-Host-Key": KEY, "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json());
  await H("/api/host/acts", { stickers: true, zones: true, spirit: true, share: true, jump: true }); await H("/api/host/now", { now: -1 });
  async function phone(o) {
    const c = await br.newContext(o); const p = await c.newPage(); p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await p.waitForSelector("#welcome:not([hidden])"); await p.click("#wOk");
    await p.goto(BASE + "/#play"); await p.waitForTimeout(700); return p;
  }
  const motion = (p, z) => p.evaluate((z) => window.dispatchEvent(new DeviceMotionEvent("devicemotion", { accelerationIncludingGravity: { x: 0, y: 0, z } })), z);
  const hop = async (p) => { await motion(p, 9.8); await motion(p, 22); await p.waitForTimeout(360); await motion(p, 9.8); };
  const P = await phone({ ...devices["Pixel 7"], viewport: { width: 390, height: 844 }, permissions: ["accelerometer", "gyroscope"] });
  check(await P.isVisible("#jumpCard") && (await P.textContent("#jumpGo")).trim() === "Jump to refill", "Play shows the Jump to refill card with a clear button");
  check(/screen on/.test(await P.textContent("#jumpNote")) && /Shaking counts too/.test(await P.textContent("#jumpNote")) && /Walking isn’t counted/.test(await P.textContent("#jumpNote")) && /can’t vibrate/.test(await P.textContent("#jumpNote")), "the card is honest: screen on, shaking counts, no walking, iPhones can't vibrate");
  check((await P.textContent("#spiritPct")).trim() === "39%" || (await P.textContent("#spiritPct")).trim() === "40%", "a new phone starts at 40%: " + (await P.textContent("#spiritPct")).trim());
  check(await P.isVisible("#shareShow") && await P.isHidden("#shareLow"), "at 40% it can give: Show my code is there");
  if (SHOTS) { await P.$eval("#jumpCard", (e) => e.scrollIntoView({ block: "start" })); await P.screenshot({ path: SHOTS + "/jump-390-ready.png" }); }
  await P.click("#jumpGo"); await P.waitForSelector("#jumpCount:not([hidden])");
  check(await P.isVisible("#jumpCount") && (await P.textContent("#jumpCount")).replace(/\s+/g, " ").trim() === "0 of 10", "a live counter: 0 of 10");
  for (let i = 0; i < 5; i++) await hop(P);
  await motion(P, 22); await motion(P, 9); await motion(P, 23); await motion(P, 9.8);
  check((await P.textContent("#jumpN")).trim() === "6", "six jumps counted (6 of 10); a double bounce inside a third of a second counts once");
  if (SHOTS) await P.screenshot({ path: SHOTS + "/jump-390-counting.png" });
  await P.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
  await P.waitForTimeout(100);
  check(await P.isHidden("#jumpCount") && /screen went off/.test(await P.textContent("#jumpMsg")), "the screen goes off: counting stops cleanly and says why");
  await P.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => false }); });
  await P.click("#jumpGo"); await P.waitForSelector("#jumpCount:not([hidden])"); for (let i = 0; i < 10; i++) await hop(P);
  await P.waitForSelector(".topup", { timeout: 4000 }).then(() => check(true, "ten jumps: the top-up pop plays"), () => check(false, "jump pop"));
  await P.waitForFunction(() => /You jumped 10 times: \+10%/.test(document.getElementById("jumpMsg").textContent), null, { timeout: 6000 }).then(() => check(true, "and the phone says +10%"), async () => check(false, "jump result text: " + await P.textContent("#jumpMsg")));
  await P.waitForTimeout(2600);
  check(/Share the cheer with someone to unlock another jump/.test(await P.textContent("#jumpGo")) && await P.isDisabled("#jumpGo"), "then the button says: Share the cheer with someone to unlock another jump");
  check(await P.isDisabled("#spJump") && /unlock another jump/.test(await P.textContent("#spJump")), "the Jump button under the meter is locked too and says why");
  if (SHOTS) { await P.$eval("#jumpCard", (e) => e.scrollIntoView({ block: "start" })); await P.screenshot({ path: SHOTS + "/jump-390-locked.png" }); }
  /* 320px phone */
  const small = await phone({ viewport: { width: 320, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, permissions: ["accelerometer", "gyroscope"] });
  const fit = await small.evaluate(() => [...document.querySelectorAll("#jumpCard *, #shareCard *")].filter((e) => e.offsetParent && e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.id || e.className).slice(0, 5));
  check(fit.length === 0, "at 320px nothing in the jump or share card runs off the screen" + (fit.length ? ": " + fit.join(",") : ""));
  await small.click("#jumpGo"); await small.waitForTimeout(2800);
  check(/isn’t sending motion/.test(await small.textContent("#jumpMsg")) && await small.isHidden("#jumpCount"), "no motion sensor (laptop): it says so after 2.5 s and stops");
  if (SHOTS) { await small.$eval("#jumpCard", (e) => e.scrollIntoView({ block: "start" })); await small.screenshot({ path: SHOTS + "/jump-320.png" }); await small.click("#shareShow"); await small.waitForTimeout(1200); await small.$eval("#shareCard", (e) => e.scrollIntoView({ block: "start" })); await small.screenshot({ path: SHOTS + "/share-320-open.png" }); }
  /* iPhone: permission only from the tap */
  const ios = await br.newContext({ ...devices["iPhone 13"] });
  await ios.addInitScript(() => { window.__mAsk = 0; window.DeviceMotionEvent = window.DeviceMotionEvent || function () {}; window.DeviceMotionEvent.requestPermission = () => { window.__mAsk++; return Promise.resolve("denied"); }; });
  const ip = await ios.newPage(); ip.on("pageerror", (e) => errs.push(e.message));
  await ip.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await ip.waitForSelector("#welcome:not([hidden])"); await ip.click("#wOk"); await ip.goto(BASE + "/#play"); await ip.waitForTimeout(700);
  check((await ip.evaluate(() => window.__mAsk)) === 0, "iPhone: nothing asks for motion access on load");
  await ip.click("#jumpGo"); await ip.waitForTimeout(200);
  check((await ip.evaluate(() => window.__mAsk)) === 1 && /turned down/.test(await ip.textContent("#jumpMsg")), "iPhone: asked once from the tap; turned down is explained");
  /* low spirit: can't give, can still type a friend's code */
  await P.evaluate(() => window.__ckcSpirit(8));
  check(await P.isVisible("#shareLow") && /Your spirit is too low to give\. Top it up at a zone or with a jump first\./.test(await P.textContent("#shareLow")) && await P.isHidden("#shareShow") && await P.isVisible("#shareIn"), "under 15%: 'Your spirit is too low to give…', no Show my code, but typing a friend's code still works");
  if (SHOTS) { await P.$eval("#shareCard", (e) => e.scrollIntoView({ block: "start" })); await P.screenshot({ path: SHOTS + "/share-390-low.png" }); }
  /* host switch off: the card goes from every phone */
  await H("/api/host/acts", { jump: false }); await P.waitForTimeout(1200); await small.waitForTimeout(200);
  check(await P.isHidden("#jumpCard") && await small.isHidden("#jumpCard"), "host switches Jump to refill off: the card disappears from every phone");
  await H("/api/host/acts", { jump: true }); await P.waitForTimeout(1200);
  check(await P.isVisible("#jumpCard"), "and comes back when switched on");
  check(errs.length === 0, "no page errors" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));
  await br.close();
  console.log(fails ? fails + " failed" : "All jump checks passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
