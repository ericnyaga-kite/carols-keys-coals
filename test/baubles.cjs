/* Baubles made obvious: the Tree tab always shows the count, a guest with nothing to hang sees how to earn one,
 * and the host can give one by nickname or give everyone N (1-10, two taps), optionally new joiners too. */
const { chromium, devices } = require("playwright");
const [BASE = "http://127.0.0.1:8787", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
(async () => {
  const br = await chromium.launch(), errs = [];
  const H = (p, b) => fetch(BASE + p, { method: "POST", headers: { "X-Host-Key": KEY, "Content-Type": "application/json" }, body: JSON.stringify(b || {}) }).then(async (r) => ({ s: r.status, j: await r.json().catch(() => ({})) }));
  await H("/api/host/wipe", {}); await H("/api/host/now", { now: -1 });
  const join = async () => {
    const c = await br.newContext({ ...devices["iPhone 13"] });
    await c.addInitScript(() => { try { localStorage.setItem("ckc-tour", "1"); } catch (e) {} });
    const p = await c.newPage(); p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await p.waitForSelector("#welcome:not([hidden])"); await p.click("#wOk"); await p.waitForTimeout(700);
    return p;
  };
  const me = (p) => p.evaluate(() => fetch("/api/me", { credentials: "same-origin" }).then((r) => r.json()));

  /* a new guest: count and the earn card */
  const g = await join(); const gm = await me(g);
  await g.click('#tabs a[data-tab="tree"]'); await g.waitForTimeout(500);
  check(/Earn more/.test(await g.textContent("#hangMsg")) && await g.isHidden("#tray"), "with none to hang, the one line says Earn more: " + await g.textContent("#hangMsg"));
  await g.click("#hangMsg .treemore"); await g.waitForTimeout(200);
  check(await g.isVisible("#treeSheet") && /earned 0 baubles/.test(await g.textContent("#bCount")), "it opens the (i) sheet, which has the count at zero: " + await g.textContent("#bCount"));
  check(await g.isVisible("#earnCard") && /How to earn a bauble/.test(await g.textContent("#earnT")), "a guest with no baubles sees How to earn a bauble");
  const lines = await g.textContent("#earnCard");
  check(/game right/.test(lines) && /Name That Tune/.test(lines) && /up to 12/.test(lines) && /host/.test(lines), "the card names games, invites (up to 12) and the host");
  const bh = await g.$eval("#earnInvite", (b) => b.getBoundingClientRect().height); check(bh >= 44, "its buttons are big enough: " + Math.round(bh) + "px");
  if (SHOTS) await g.screenshot({ path: SHOTS + "/baubles-earn.png" });
  await g.click("#earnInvite"); await g.waitForTimeout(400);
  check(await g.isVisible("#passon"), "Invite someone opens the invite code");
  await g.click('#tabs a[data-tab="tree"]'); await g.click('.segs[data-for="tree"] button[data-seg="tree"]'); await g.waitForTimeout(300);
  await g.click("#treeInfo"); await g.waitForTimeout(200);
  await g.click("#earnGames"); await g.waitForTimeout(400);
  check(/#play/.test(g.url()) || await g.isVisible("#myTeam"), "How games work opens the Team section of Play");

  /* the server: host only, nickname matching, the 1-10 cap */
  const anon = await fetch(BASE + "/api/host/guests").then((r) => r.status);
  check(anon === 401 || anon === 403, "the guest list needs the host key (" + anon + ")");
  const asGuest = await g.evaluate(() => fetch("/api/host/bauble", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ all: true, n: 5 }), credentials: "same-origin" }).then((r) => r.status));
  check(asGuest === 403 || asGuest === 401, "a guest can't give baubles (" + asGuest + ")");
  const one = await H("/api/host/bauble", { nick: gm.nick.toUpperCase() });
  check(one.s === 200 && one.j.baubles === 1, "host gives one by nickname, any case: now " + one.j.baubles);
  await g.click('#tabs a[data-tab="tree"]');
  await g.waitForFunction(() => /earned 1 bauble/.test(document.getElementById("bCount").textContent), null, { timeout: 10000 }).catch(() => {});
  await g.waitForTimeout(300);
  const tv = [await g.isVisible("#tray"), await g.textContent("#hangMsg")];
  check(tv[0] && /^1 bauble to hang$/.test(tv[1].trim()) && /1 still to hang/.test(await g.textContent("#bCount")), "the guest's tray appears and the one line says 1 bauble to hang: " + tv[1]);
  const cap = await H("/api/host/bauble", { all: true, n: 50 });
  check(cap.s === 200 && cap.j.n === 10, "give everyone is capped at 10 a press: " + cap.j.n);
  check((await me(g)).baubles === 11, "the guest got the 10");

  /* the host tile: picker, give one, give everyone 5 with two taps, new joiners */
  const h = await join();
  await h.goto(BASE + "/?h#host=" + KEY); await h.waitForSelector("#host:not([hidden])", { state: "attached", timeout: 10000 });
  await h.click('#tabs a[data-tab="host"]'); await h.waitForTimeout(400);
  await h.click("#hbTile > summary"); await h.waitForSelector("#hbList li", { timeout: 8000 });
  const rows = await h.$$eval("#hbList li", (ls) => ls.length); check(rows >= 2, "the picker lists the guests: " + rows);
  await h.fill("#hbFind", gm.nick.slice(0, 6).toLowerCase()); await h.waitForTimeout(200);
  const found = await h.$$eval("#hbList .hbn", (ns) => ns.map((n) => n.textContent));
  check(found.indexOf(gm.nick) >= 0, "search finds the guest by part of the nickname");
  const row = h.locator("#hbList li", { hasText: gm.nick });
  await row.locator(".hbgive").click(); await h.waitForTimeout(800);
  check(/Gave .* a bauble\. They have 12 now\./.test(await h.textContent("#toast")), "Give 1 confirms with the new count: " + await h.textContent("#toast"));
  check(/5 baubles/.test(await h.textContent("#hbAll")), "Give everyone defaults to 5");
  await h.fill("#hbFind", "");
  if (SHOTS) { await h.locator("#hbTile").screenshot({ path: SHOTS + "/baubles-host.png" }).catch(() => {}); await h.screenshot({ path: SHOTS + "/baubles-host-full.png" }); }
  const before = (await me(g)).baubles;
  await h.click("#hbAll"); await h.waitForTimeout(300);
  check(/Tap again/.test(await h.textContent("#hbAll")) && (await me(g)).baubles === before, "the first tap only asks to confirm");
  const seen = h.evaluate(() => new Promise((res) => { const t = document.getElementById("toast"), o = new MutationObserver(() => { if (/^Gave \d+ bauble/.test(t.textContent)) { o.disconnect(); res(t.textContent); } }); o.observe(t, { childList: true, characterData: true, subtree: true }); setTimeout(() => res(t.textContent), 6000); }));
  await h.click("#hbAll"); const t = await seen;
  check(/Gave 5 baubles to \d+ guests\./.test(t), "the second tap gives and the toast counts guests: " + t);
  check((await me(g)).baubles === before + 5, "every guest got 5");
  const late0 = await join(); check((await me(late0)).baubles === 0, "with the box unticked, a new joiner starts with none");
  await h.click('input[name="hbN"][value="3"]'); await h.check("#hbNew"); await h.click("#hbAll"); await h.click("#hbAll"); await h.waitForTimeout(900);
  check(/New joiners get 3/.test(await h.textContent("#hbJoin")), "ticking new joiners says so: " + await h.textContent("#hbJoin"));
  const late = await join(); check((await me(late)).baubles === 3, "a phone that joins later starts with 3");
  await H("/api/host/bauble", { all: true, n: 1, newJoiners: false });
  const late2 = await join(); check((await me(late2)).baubles === 0, "unticked on the next press: new joiners start with none again");

  /* the tour's tree line */
  const src = require("fs").readFileSync(__dirname + "/../public/app.js", "utf8");
  check(/Get a game right or invite a friend to earn baubles/.test(src), "the tour's Tree step says how to earn them");
  check(!errs.length, "no page errors" + (errs.length ? ": " + errs.join(" | ") : ""));
  await H("/api/host/wipe", {});
  await br.close();
  console.log(fails ? fails + " failed" : "All bauble checks passed");
  process.exit(fails ? 1 : 0);
})();
