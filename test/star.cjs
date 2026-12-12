/* The star on the tree: earned by tickets (phone, baubles, mingling, all three zones), then the winner picks a child.
 * Ticket maths, the pick, no child details stored or shown, draw again after no answer, clear.
 *   node test/star.cjs http://127.0.0.1:8099 "silent night" testhostkey123
 * SHOTS=dir saves screenshots. */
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
  const ctx = (gid, host) => ({ gid, ip: gid || "h", host: !!host, allow: () => true });
  const ids = ["aaaaaaaaaa", "bbbbbbbbbb", "cccccccccc", "dddddddddd", "eeeeeeeeee", "ffffffffff", "gggggggggg", "hhhhhhhhhh"];
  ids.forEach((g, i) => { s.guests[g] = { nick: "Guest " + i, team: i % 4, by: "", at: Date.now() - 60000, baubles: 0, hung: 0, invites: 0 }; });
  const [A, B] = ids;
  check(core.starTickets(s, A).total === 1, "a phone with nothing else: 1 ticket");
  s.guests[A].baubles = 3;
  check(core.starTickets(s, A).total === 4, "plus one per bauble: 3 baubles → 4");
  const share = (g, other) => core.handle(s, "POST", "/api/share", { code: core.handle(s, "POST", "/api/share/code", {}, ctx(other)).body.code }, ctx(g));
  for (let i = 1; i < ids.length; i++) { s.guests[A].sh && (s.guests[A].sh.at = 0); share(A, ids[i]); }
  const t = core.starTickets(s, A);
  check(Object.keys(s.guests[A].sh.pairs).length === 7 && t.mingle === core.STAR_MINGLE_CAP && t.total === 4 + 5, "7 different people shared with: mingling counts each once, capped at 5 → " + t.total);
  check(core.starTickets(s, B).mingle === 1, "the other side of a share gets its mingling ticket too");
  ["piano", "garden"].forEach((z) => (s.visits["g:" + A] = s.visits["g:" + A] || []).push({ zone: z, k: 1, at: Date.now() }));
  check(core.starTickets(s, A).zones === 0, "two zones: no zone ticket yet");
  s.guests[A].cards = [142]; s.visits[142] = [{ zone: "coals", k: 1, at: Date.now() }];
  check(core.starTickets(s, A).zones === 1 && core.starTickets(s, A).total === 10, "all three zones (typed or with a family card): +1 → 10");
  /* the draw */
  const H = (p, b) => core.handle(s, "POST", p, b || {}, ctx("", true));
  let r = H("/api/host/star");
  const pool = ids.reduce((n, g) => n + core.starTickets(s, g).total, 0);
  check(r.status === 200 && s.star.pool === pool && s.star.tickets === core.starTickets(s, s.starGid).total, "the draw weighs everyone's tickets: pool " + pool);
  check(!JSON.stringify(core.publicState(s)).includes(s.starGid) && !("gid" in s.star), "the winner's id never goes into the shared state");
  const W = s.starGid, L = ids.find((g) => g !== W);
  check(core.me(s, W).star && core.me(s, W).star.won && !core.me(s, L).star, "only the winner's phone is told it won");
  check(core.handle(s, "POST", "/api/star/pick", { card: "other" }, ctx(L)).status === 409, "someone else can't pick for the winner");
  s.guests[W].cards = [150, 151]; s.guests[W].labels = { 150: "child", 151: "spouse" };
  check(core.me(s, W).star.kids.join() === "150", "the winner is offered only the cards they marked Child");
  check(core.handle(s, "POST", "/api/star/pick", { card: 151 }, ctx(W)).status === 400, "a card not marked Child is refused");
  /* no answer: draw again without them */
  r = H("/api/host/star", { redraw: true });
  check(r.status === 200 && s.starGid !== W && (s.starSkip || []).includes(W), "Draw again: the one who didn't answer is left out");
  check(core.handle(s, "POST", "/api/star/pick", { card: "other" }, ctx(W)).status === 409, "the earlier winner can no longer pick");
  const W2 = s.starGid;
  r = core.handle(s, "POST", "/api/star/pick", { card: "other" }, ctx(W2));
  check(r.status === 200 && s.star.chose && r.event && r.event[0] === "game", "the new winner picks Another child at the party: the TV hears it");
  const st = JSON.stringify(core.publicState(s)) + JSON.stringify(s.star);
  check(!/150|151|other|child/i.test(JSON.stringify(s.star)) && !/"label"/.test(st), "nothing about the child is stored: only that one was chosen");
  s.guests[W2].cards = [160]; s.guests[W2].labels = { 160: "child" };
  check(H("/api/host/star", { redraw: true }).status === 200 && !s.starSkip.includes(W2), "after a pick, Draw again doesn't penalise the winner");
  check(H("/api/host/star", { clear: true }).status === 200 && s.star === null && !s.starGid, "Clear takes the star off");

  /* ---------- phones, the host and the TV ---------- */
  const br = await chromium.launch(), errs = [];
  const HH = (p, b) => fetch(BASE + p, { method: "POST", headers: { "X-Host-Key": KEY, "Content-Type": "application/json" }, body: JSON.stringify(b || {}) }).then((x) => x.json());
  await HH("/api/host/wipe"); await HH("/api/host/acts", { stickers: true, zones: true, spirit: true, share: true, jump: true });
  const phone = async () => { const c = await br.newContext({ ...devices["Pixel 7"] }); const p = await c.newPage(); p.on("pageerror", (e) => errs.push(e.message)); await p.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await p.waitForSelector("#welcome:not([hidden])"); await p.click("#wOk"); await p.waitForTimeout(500); return p; };
  const g1 = await phone();
  await g1.evaluate(() => fetch("/api/me/card", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ n: 142, label: "child" }) }));
  const tv = await (await br.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); tv.on("pageerror", (e) => errs.push("tv: " + e.message));
  await tv.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE) + "&host=" + KEY); await tv.waitForSelector("#tvGuests"); await tv.waitForTimeout(1500);
  const host = await (await br.newContext({ ...devices["Pixel 7"] })).newPage(); host.on("pageerror", (e) => errs.push("host: " + e.message));
  await host.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await host.waitForSelector("#welcome:not([hidden])"); await host.click("#wOk");
  await host.goto(BASE + "/?h#host=" + KEY); await host.waitForSelector("#host:not([hidden])", { state: "attached", timeout: 10000 }); await host.waitForTimeout(800);
  await g1.reload(); await g1.waitForTimeout(800);
  await HH("/api/host/star");
  // the host's phone is a guest too: draw again (leaving it out) until the guest phone is the winner
  for (let i = 0; i < 3 && !(await g1.evaluate(() => fetch("/api/me").then((x) => x.json()).then((m) => !!m.star))); i++) await HH("/api/host/star", { redraw: true });
  await g1.waitForSelector("#starWin:not([hidden])", { timeout: 8000 }).then(() => check(true, "the only phone wins: a full-screen card"), () => check(false, "winner card"));
  check(/You earned the star!/.test(await g1.textContent("#swTitle")) && /Choose a child to hang it/.test(await g1.textContent("#swBody")) && /card 142/.test(await g1.textContent("#swKids")) && await g1.isVisible("#swOther"), "'You earned the star! Choose a child to hang it.' with their Child card and 'Another child at the party'");
  check(/1 ticket/.test(await g1.textContent("#swNote")), "the winner sees their tickets as a count: " + await g1.textContent("#swNote"));
  if (SHOTS) await g1.screenshot({ path: SHOTS + "/star-winner.png" });
  await host.waitForFunction(() => /Waiting for them to choose a child/.test(document.getElementById("starNote").textContent), null, { timeout: 8000 }).then(() => check(true, "the host card says who was drawn, tickets as a count, and that they're choosing"), () => check(false, "host waiting"));
  check(await host.isHidden("#starAgain"), "no Draw again before 3 minutes");
  await host.clock.install({ time: Date.now() }); await host.clock.fastForward(4 * 60 * 1000); await host.waitForTimeout(300);
  await HH("/api/host/notice", { clear: true }); // any update re-checks the wait (the 15 s timer does too)
  await host.waitForFunction(() => !document.getElementById("starAgain").hidden, null, { timeout: 20000 }).then(() => check(true, "after 3 minutes with no answer the host gets Draw again"), () => check(false, "draw again shown"));
  if (SHOTS) await host.screenshot({ path: SHOTS + "/star-host-late.png" });
  await tv.waitForSelector("#draw", { state: "hidden", timeout: 25000 }).catch(() => {});
  await g1.click('#swKids button');
  await g1.waitForFunction(() => /Find your child and bring them to the tree/.test(document.getElementById("swTitle").textContent), null, { timeout: 8000 }).then(() => check(true, "after the pick: 'Find your child and bring them to the tree'"), () => check(false, "find text"));
  if (SHOTS) await g1.screenshot({ path: SHOTS + "/star-find.png" });
  await tv.waitForFunction(() => /earned the star and chose a child to hang it/.test(document.getElementById("drawFoot").textContent) && !document.getElementById("draw").hidden, null, { timeout: 8000 }).then(() => check(true, "the TV: '[nickname] earned the star and chose a child to hang it'"), () => check(false, "TV chose line"));
  if (SHOTS) await tv.screenshot({ path: SHOTS + "/star-tv.png" });
  const pub = await tv.evaluate(() => fetch("/api/state").then((x) => x.text()));
  check(!/142|"child"|other/.test(JSON.stringify(JSON.parse(pub).star)), "the shared state carries no card number or child detail");
  await g1.click("#swOk"); check(await g1.isHidden("#starWin"), "OK closes the card");
  await HH("/api/host/star", { clear: true });
  check(errs.length === 0, "no page errors" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));
  await br.close();
  console.log(fails ? fails + " failed" : "All star checks passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
