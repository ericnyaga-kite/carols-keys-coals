/* Share the cheer: show a code (the Pass it on QR, or a typed 4-character code), a friend scans or types it,
 * both get a spirit top-up and the room gets two cheers. Limits, the switch, stickers off, and what each side sees.
 *   node test/share.cjs http://127.0.0.1:8099 "silent night" testhostkey123
 * SHOTS=dir saves 360x560 screenshots. */
const { chromium } = require("playwright");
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
  const NICK = { a: "Jolly Otter", b: "Merry Fox", c: "Snowy Owl", d: "Cosy Elf", e: "Frosty Robin" };
  const join = (gid) => { s.guests[gid] = { nick: NICK[gid[0]], team: 0, by: "", at: Date.now() - 60000, baubles: 0, hung: 0, invites: 0 }; };
  ["aaaaaaaaaa", "bbbbbbbbbb", "cccccccccc", "dddddddddd", "eeeeeeeeee"].forEach(join);
  const [A, B, C, D] = ["aaaaaaaaaa", "bbbbbbbbbb", "cccccccccc", "dddddddddd"];
  const code = (g) => core.handle(s, "POST", "/api/share/code", {}, ctx(g)).body.code;
  const share = (g, c) => core.handle(s, "POST", "/api/share", { code: c }, ctx(g));
  const ca = code(A);
  check(/^[A-Z]{2}[2-9]{2}$/.test(ca) && code(A) === ca, "a phone gets one short typed code (" + ca + "), the same while it is fresh");
  check(share(A, ca).status === 409, "you can't share with your own code");
  const c0 = s.cheers, spB0 = Math.round(core.SPIRIT_START - 1 / 75 * 100);
  let r = share(B, ca.toLowerCase());
  check(r.status === 200 && r.body.with === "Jolly Otter" && s.cheers === c0 + 2, "B types A's code (any case): shared, and two cheers for the room");
  check(r.body.spirit && r.body.spirit.mine.level - r.body.spirit.mine.was === core.SHARE_TAKE && r.body.spirit.theirs.level - r.body.spirit.theirs.was === core.SHARE_GIVE, "B (the scanner) gets +" + core.SHARE_TAKE + "% spirit, A (who showed) gets +" + core.SHARE_GIVE + "%");
  check(core.SHARE_GIVE >= core.SHARE_TAKE && core.SHARE_GIVE < 100 && core.SHARE_TAKE < 100, "giving is worth at least as much as receiving, and neither is a full refill");
  check(core.SPIRIT_START >= core.SHARE_MIN && Math.abs(spB0 - 39) <= 1, "a new phone starts at " + core.SPIRIT_START + "%, enough to give straight away");
  check(r.event[1].spirit && r.event[1].spirit.b - r.event[1].spirit.bw === core.SHARE_GIVE, "the giver's phone is told what it gained (+" + core.SHARE_GIVE + ")");
  check(!s.guests[B].sp.z, "a share is not a zone visit: the zone refill rule is untouched");
  check(r.event && r.event[0] === "share" && r.event[1].a === "Merry Fox" && r.event[1].b === "Jolly Otter" && !JSON.stringify(r.event).includes(A), "the room hears nicknames only, never ids");
  check(/already shared/.test(share(B, code(A)).body.error || ""), "the same two can't share again: 'You two have already shared'");
  r = share(B, code(C));
  check(r.status === 429 && /again in/.test(r.body.error), "the scanner waits a few minutes between shares");
  s.guests[B].sh.at -= core.SHARE_COOL_MS;
  check(share(B, code(C)).status === 200, "after the cool-down, B shares with someone new");
  s.guests[B].sh.at -= core.SHARE_COOL_MS;
  s.guests[B].sh.at -= 10 * 3600000; s.guests[B].sh.pairs[[A, B].sort().join(":")] -= 10 * 3600000;
  check(/already shared/.test(share(B, code(A)).body.error || "") && /already shared/.test(share(A, code(B)).body.error || ""), "A and B shared once: still refused hours later, either way round");
  /* only a phone with enough spirit can give; a low phone can still receive */
  const E = "eeeeeeeeee", ec = code(E);
  s.guests[D].sp = { v: core.SHARE_MIN - 5, t: Date.now(), z: "", zt: 0 };
  let low = core.handle(s, "POST", "/api/share/code", {}, ctx(D));
  check(low.status === 409 && /too low to give/.test(low.body.error), "a phone under " + core.SHARE_MIN + "% gets no code: 'Your spirit is too low to give…'");
  r = share(D, ec);
  check(r.status === 200 && r.body.spirit.mine.level === core.SHARE_MIN - 5 + core.SHARE_TAKE, "the low phone can still receive (+" + core.SHARE_TAKE + ")");
  s.guests[E].sp = { v: 3, t: Date.now(), z: "", zt: 0 }; s.guests[C].sh.at = 0;
  r = share(C, ec);
  check(r.status === 409 && /too low to give/.test(r.body.error) && s.guests[C].sh.n === 1, "scanning a low phone's still-fresh code is refused and uses up nothing");
  /* old data from before v40: a meter saved at 0 stays 0 (no surprise jump to 40) */
  const O = "oooooooooo"; s.guests[O] = { nick: "Old Pudding", team: 0, by: "", at: Date.now() - 3600000, baubles: 0, hung: 0, invites: 0, sp: { v: 0, t: Date.now() - 3600000, z: "", zt: 0 }, sh: { n: 1, last: "", at: 0, pairs: {} } };
  const om = core.me(s, O);
  check(om.spirit.v === 0 && core.handle(s, "POST", "/api/share/code", {}, ctx(O)).status === 409 && om.giveMin === core.SHARE_MIN, "a guest saved at 0% before v40 stays at 0, can't give yet, and old share records still load");
  s.guests[D].sh = { n: core.SHARE_CAP, last: "", at: 0, pairs: {} };
  check(/most/.test(share(D, code(A)).body.error), "a daily cap of " + core.SHARE_CAP + " shares per person");
  check(share(C, "ZZ99").status === 404, "a wrong or stale code is refused kindly");
  s.acts = Object.assign(core.allOn(), { stickers: false, zones: false });
  s.guests[C].sh.at = 0;
  s.guests.ffffffffff = { nick: "Frosty Robin", team: 0, by: "", at: Date.now() - 60000, baubles: 0, hung: 0, invites: 0 };
  check(share(C, code("ffffffffff")).status === 200 && core.spiritLive(s), "with stickers and zones off, sharing still works and keeps the spirit meter going");
  s.acts.share = false;
  check(core.handle(s, "POST", "/api/share/code", {}, ctx(A)).status === 409 && share(A, "AB23").status === 409, "Share the cheer switched off: no codes, no shares");

  /* ---------- on phones, the TV and with the switch ---------- */
  const browser = await chromium.launch();
  const errs = [];
  const SM = { viewport: { width: 360, height: 560 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  const mk = async (o, tag) => { const c = await browser.newContext(o); const p = await c.newPage(); p.on("pageerror", (e) => errs.push(tag + ": " + e.message)); return p; };
  const shot = (p, n) => SHOTS ? p.screenshot({ path: SHOTS + "/" + n + ".png" }) : null;
  const tv = await mk({ viewport: { width: 1920, height: 1080 } }, "tv");
  await tv.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE) + "&host=" + KEY); await tv.waitForSelector("#tvGuests");
  const H = (p, b) => tv.evaluate(([p, b, k]) => fetch(p, { method: "POST", headers: { "X-Host-Key": k, "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json()), [p, b, KEY]);
  await H("/api/host/wipe", {}); await H("/api/host/acts", { stickers: true, zones: true, spirit: true, share: true });
  await tv.reload(); await tv.waitForSelector("#tvGuests");
  const guest = async (tag) => { const p = await mk(SM, tag); await p.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await p.waitForSelector("#welcome:not([hidden])"); await p.click("#wOk"); await p.waitForTimeout(400); return p; };
  const a = await guest("A"), b = await guest("B"), c = await guest("C");
  check(await a.isVisible("#nowShare"), "Now has a Share the cheer button");
  await a.click("#nowShare"); await a.waitForFunction(() => /^[A-Z]{2}\d{2}$/.test(document.getElementById("shareCode").textContent), null, { timeout: 8000 });
  check(await a.isVisible("#shareQr canvas, #shareQr svg, #shareQr img") || (await a.$eval("#shareQr", (e) => e.children.length)) > 0, "it opens Play with my QR and a typed code");
  await shot(a, "share-my-code");
  const typed = (await a.textContent("#shareCode")).trim();
  const cheers0 = (await (await tv.evaluate(() => fetch("/api/state").then((r) => r.json())))).cheers;
  await b.goto(BASE + "/#play"); await b.waitForTimeout(300);
  check(await b.isVisible("#shareShow") && await b.isVisible("#shareIn") && /Got a friend’s code\? Type it here/.test(await b.textContent("#shareType")), "Show my code first; a separate 'Got a friend's code? Type it here' block below");
  await b.click("#shareShow"); await b.waitForFunction(() => /\d/.test(document.getElementById("shareCode").textContent), null, { timeout: 8000 }).then(() => check(true, "my code shows in big letters right under the QR, no fold"), () => check(false, "own code under the QR"));
  const qb = await b.$eval("#shareQr", (e) => e.getBoundingClientRect().bottom), cb = await b.$eval("#shareCode", (e) => { const r = e.getBoundingClientRect(); return { t: r.top, fs: parseFloat(getComputedStyle(e).fontSize) }; });
  check(cb.t >= qb && cb.t - qb < 80 && cb.fs >= 40 && /Can’t scan\? Tell your friend this code/.test(await b.textContent("#shareBox")) && /changes every few minutes/.test(await b.textContent("#shareBox")), "the code sits directly under the QR at " + cb.fs + "px, with the Can't scan line");
  await shot(b, "share-code-open");
  await b.fill("#shareIn", typed.toLowerCase()); await b.click("#shareGo");
  await b.waitForSelector(".topup", { timeout: 4000 }).then(() => check(true, "the scanner sees the spirit top-up animation"), () => check(false, "scanner animation"));
  await a.waitForSelector(".topup", { timeout: 4000 }).then(() => check(true, "the friend sees their meter give"), () => check(false, "giver animation"));
  await tv.waitForSelector(".tvspark", { timeout: 4000 }).then(() => check(true, "a spark of light flies to the TV tree"), () => check(false, "TV spark"));
  await b.waitForSelector(".topup", { state: "detached", timeout: 4000 }).then(() => check(true, "the animation clears itself in under 3 s"), () => check(false, "animation clears"));
  await b.waitForFunction(() => /You shared the cheer with/.test(document.getElementById("shareWon").textContent), null, { timeout: 8000 }).then(() => check(true, "B types the code: B sees who they shared with"), () => check(false, "B result"));
  await shot(b, "share-scanner");
  await a.waitForFunction(() => /scanned your code/.test(document.getElementById("shareWon").textContent), null, { timeout: 8000 }).then(() => check(true, "A sees who scanned their code, live"), () => check(false, "A told"));
  await shot(a, "share-shower");
  await tv.waitForFunction(() => /shared the cheer with/.test(document.getElementById("tvChain").textContent), null, { timeout: 8000 }).then(() => check(true, "the TV shows the share, nicknames only"), () => check(false, "TV line"));
  check((await tv.evaluate(() => fetch("/api/state").then((r) => r.json()))).cheers === cheers0 + 2, "two cheers reach the room total");
  await tv.screenshot({ path: SHOTS ? SHOTS + "/share-tv.png" : "/dev/null" });
  check(/^(?!.*[a-f0-9]{10}).*$/s.test(await a.textContent("#shareWon")), "no ids on the phone, only festive nicknames");
  /* the QR path: C scans A's code with the phone camera (it opens A's join link in C's browser) */
  const url = await a.evaluate(() => fetch("/api/qr").then((r) => r.json()).then((j) => j.url));
  await c.goto(url); await c.waitForTimeout(1200);
  check(/#play/.test(c.url()) && await c.isVisible("#shareWon") && /You shared the cheer with/.test(await c.textContent("#shareWon")), "C scans A's QR: lands on Play with the result (" + c.url().replace(BASE, "") + ")");
  await shot(c, "share-qr-result");
  /* stickers off: still there */
  await H("/api/host/acts", { stickers: false }); await a.waitForTimeout(800);
  await a.goto(BASE + "/#play"); await a.waitForTimeout(500);
  check(await a.isVisible("#shareCard"), "with stickers off the Share the cheer card stays");
  await H("/api/host/acts", { zones: false }); await a.waitForTimeout(800);
  check(await a.isVisible("#shareCard") && /Share the cheer/.test(await a.textContent('.segs[data-for="play"] button[data-seg="zones"]')), "with zones off too, Play's first section becomes Share the cheer");
  await shot(a, "share-zones-off");
  await H("/api/host/acts", { share: false }); await a.waitForTimeout(800);
  check(await a.isHidden("#shareCard") && await a.isHidden("#nowShare"), "switched off: the card and the Now button go");
  await H("/api/host/acts", { stickers: true, zones: true, spirit: true, share: true });
  check(errs.length === 0, "no page errors" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));
  await browser.close();
  console.log(fails ? fails + " failed" : "All share checks passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
