/* Afterglow mode on phones, against a server whose own day is inside the week (TEST_DAY=2026-12-15):
 * the one-time retention banner, Relive Saturday (programme recap, favourite moment, most-loved photos), the Tree
 * tab's counts, ticker and gold-ribbon bauble, the review, photo hearts and "photos by performance", the host's
 * afterglow panel (no recital controls, reviews, tag by time), then End now: the app locks for guests, the host
 * downloads the archive and deletes it.
 *   node test/glowmode.cjs http://127.0.0.1:8098 "silent night" testhostkey123
 * This test ends the afterglow on that server: restart it (scripts/servers.sh) before running it again. */
const { chromium, devices } = require("playwright");
const fs = require("fs");
const [BASE = "http://127.0.0.1:8098", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
const shift = (iso) => `(() => { const D = Date, OFF = ${Date.parse(iso)} - D.now(); function F(...a) { if (!new.target) return new D(D.now() + OFF).toString(); return a.length ? new D(...a) : new D(D.now() + OFF); }
  F.prototype = D.prototype; F.now = () => D.now() + OFF; F.UTC = D.UTC; F.parse = D.parse; Object.setPrototypeOf(F, D); window.Date = F; })();`;
const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: SHOTS + "/" + n + ".png" }); };
(async () => {
  const br = await chromium.launch(), errs = [];
  const H = (p, b) => fetch(BASE + p, { method: "POST", headers: { "X-Host-Key": KEY, "Content-Type": "application/json" }, body: JSON.stringify(b || {}) }).then((r) => r.json().catch(() => ({})));
  const phone = async (iso) => {
    const c = await br.newContext({ ...devices["iPhone 13"], acceptDownloads: true });
    await c.addInitScript(() => { try { localStorage.setItem("ckc-tour", "1"); } catch (e) {} });
    await c.addInitScript(shift(iso));
    const p = await c.newPage(); p.on("pageerror", (e) => errs.push(e.message));
    p.on("console", (m) => { if (m.type() === "error" && !/40[13459]|410|429|ERR_|Failed to fetch|EventSource|vibrate/.test(m.text())) errs.push(m.text()); });
    return p;
  };
  const toastSeen = (p, re) => p.waitForFunction((src) => { const t = document.getElementById("toast"); return t && !t.hidden && new RegExp(src).test(t.textContent); }, re.source, { timeout: 6000 }).then(() => true, () => false);

  /* a guest on Tuesday 15 December */
  const p = await phone("2026-12-15T11:00:00+03:00");
  await p.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await p.waitForSelector("#welcome:not([hidden])");
  check(/then locked and held by the hosts/.test(await p.textContent("#wKeep")), "the welcome says it is kept until the 19th, then locked and kept by the hosts");
  await p.click("#wOk"); await p.waitForTimeout(900);
  check(await p.isVisible("#keepNote") && /until the end of Saturday 19 December/.test(await p.textContent("#keepNote")), "a one-time banner says the same to everyone, joined before or now");
  await p.click("#keepNoteOk"); await p.reload(); await p.waitForTimeout(900);
  check(await p.isHidden("#keepNote"), "after OK it does not come back");
  check(await p.isVisible("#relive") && (await p.$$("#rvProg li")).length === 7, "Relive Saturday: the seven players and their pieces");
  check((await p.$$("#favs .fav")).length === 6 && !/[0-9]/.test(await p.textContent("#favs")), "six favourite moments, no counts until you pick");
  check(!/Isla|Zara|player/i.test(await p.textContent("#favs")), "the favourite moments are never players");
  if (await p.isVisible("#installX")) await p.click("#installX"); // v61: the install steps float over the page until dismissed
  await p.click("#favs .fav:nth-child(4)");
  check(await toastSeen(p, /gold-ribbon bauble/), "picking one earns a gold-ribbon bauble");
  await p.waitForTimeout(500);
  check((await p.getAttribute("#favs .fav:nth-child(4)", "aria-pressed")) === "true" && /1/.test(await p.textContent("#favs .fav:nth-child(4)")), "your pick is marked, and now the counts show");
  await shot(p, "glowmode-now");

  /* the tree */
  await p.click('#tabs a[data-tab="tree"]'); await p.waitForTimeout(500);
  await p.click("#treeInfo"); await p.waitForTimeout(200);
  check(await p.isVisible("#glowStats") && /1 guest/.test(await p.textContent("#gsNums")), "Tree tab (i) sheet: baubles, guests and photos counted");
  await p.click("#treeSheetX");
  check(await p.evaluate(() => [...document.querySelectorAll(".earnglow")].every((li) => !li.hidden) && document.getElementById("earnGame").hidden), "the afterglow ways to earn a bauble, not live games");
  const hang = await p.evaluate(() => fetch("/api/hang", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ spot: 12 }) }).then((r) => r.status));
  await p.waitForTimeout(900);
  check(hang === 200 && (await p.$$("#pTree .ribbon")).length >= 1, "a bauble hung this week shows the gold ribbon");
  check(/hung a gold-ribbon bauble/.test(await p.textContent("#ticker")), "the ticker says who hung it");
  await shot(p, "glowmode-tree");

  /* the review */
  await p.goto(BASE + "/#notes"); await p.waitForTimeout(500);
  check(await p.isVisible("#reviewForm"), "More: What did you like most?");
  const tall = await p.evaluate(() => innerHeight > 700); // v59: on phones 700 px tall or less the label goes (the Now button already says it), so the form fits
  check(/Encore: send a message to the performers/.test(await p.textContent("#noteHead")) && (await p.isVisible("#noteHead")) === tall, "the note form says Encore: send a message to the performers" + (tall ? "" : " (hidden on this short phone)"));
  check(/Encore until Tue 15 Dec|Encore until Sat 19 Dec/.test(await p.textContent("#nowText")), "the banner on every tab says Encore until Sat 19 Dec: " + await p.textContent("#nowText"));
  await p.click("#rvHearts .heart:nth-child(5)"); await p.fill("#rvText", "The sing-along, all of us together");
  await p.click("#rvSend");
  check(await toastSeen(p, /gold-ribbon bauble/), "a review earns a bauble too");
  await p.reload(); await p.waitForTimeout(1200);
  check((await p.inputValue("#rvText")) === "The sing-along, all of us together" && /Update/.test(await p.textContent("#rvSend")), "your review comes back to edit");
  await shot(p, "glowmode-review");

  /* photos: hearts and photos by performance */
  const jpg = fs.readFileSync(require("path").join(__dirname, "../public/art/piano-grill-t.png"));
  const id = await p.evaluate(async (b64) => { const b = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); const r = await fetch("/api/photos?kind=photo", { method: "POST", headers: { "Content-Type": "image/png" }, body: b }); return (await r.json()).id; }, jpg.toString("base64"));
  check(!!id, "a photo goes up");
  const tg = await H("/api/host/photos/tag", { ids: [id], perf: 2 });
  check(tg.tagged === 1, "the host tags it with the third player");
  await p.goto(BASE + "/#photos"); await p.waitForTimeout(1500);
  check(await p.isVisible("#phFilter") && (await p.$$("#phFilter button")).length === 2, "the gallery offers photos by performance");
  await p.click("#phFilter button:nth-child(2)"); await p.waitForTimeout(300);
  check((await p.$$("#phGrid li")).length === 1, "filtered to that player's performance");
  await p.click("#phGrid .ph"); await p.waitForSelector("#phView:not([hidden])");
  check(await p.isVisible("#phViewLike") && /·/.test(await p.textContent("#phViewN")), "the viewer has a heart and says which performance");
  await p.click("#phViewLike"); await p.waitForTimeout(800);
  check(/1/.test(await p.textContent("#phViewLike")) && (await p.getAttribute("#phViewLike", "aria-pressed")) === "true", "one heart");
  await shot(p, "glowmode-viewer");
  await p.click("#phViewX");
  await p.goto(BASE + "/#now"); await p.waitForTimeout(1500);
  check(await p.isVisible("#rvHi") && /♥ 1/.test(await p.textContent("#rvHiList")) && await p.evaluate(() => document.querySelector("#relive .cardh").nextElementSibling.id === "rvHi"), "Relive Saturday opens with the photo strip, most-loved first"); // v58: no separate label over the strip
  const tvState = await (await fetch(BASE + "/api/state", { headers: { "X-Host-Key": KEY } })).json();
  check(tvState.glow && tvState.glow.reviews === 1 && !JSON.stringify(tvState).includes("all of us together"), "the shared state counts reviews but never carries their words");

  /* the host */
  const h = await phone("2026-12-15T12:00:00+03:00");
  await h.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await h.waitForSelector("#welcome:not([hidden])"); await h.click("#wOk");
  await h.goto(BASE + "/?h#host=" + KEY); await h.waitForSelector("#host:not([hidden])", { state: "attached", timeout: 10000 });
  await h.click('#tabs a[data-tab="host"]'); await h.waitForTimeout(500);
  check(await h.isHidden(".runshow"), "Host tab: no Start recital or Previous player in the afterglow");
  check(/Encore until Saturday 19 December/.test(await h.textContent("#agSum")), "Encore until Saturday 19 December");
  await h.click("#agTile > summary"); await h.waitForTimeout(300);
  check(await h.isVisible("#agEnd") && await h.isVisible("#agDl") && await h.isHidden("#agDel"), "end early and download the archive; no delete while it is live");
  await h.click("#agRevBox > summary"); await h.waitForTimeout(800);
  check(/all of us together/.test(await h.textContent("#agRev")) && /♥♥♥♥♥/.test(await h.textContent("#agRev")), "the host reads the reviews");
  await shot(h, "glowmode-host");
  await h.click("#agTile .sheetx").catch(() => {});
  await h.click("#hpTile > summary"); await h.waitForTimeout(800);
  await h.click("#hpTagBox > summary"); await h.waitForTimeout(200);
  await h.selectOption("#hpTagPerf", "4"); await h.fill("#hpTagFrom", "00:00"); await h.fill("#hpTagTo", "23:59");
  await h.click("#hpTagGo"); await h.waitForTimeout(800);
  check(/^0 photos tagged/.test(await h.textContent("#hpTagMsg")), "tag by time: Saturday's photos between two times (none from Saturday here)");
  await h.click("#hpTile .sheetx").catch(() => {});

  /* End now: the app locks for guests */
  await h.click("#agTile > summary"); await h.waitForTimeout(300);
  await h.click("#agEnd"); await h.click("#agEnd");
  check(await toastSeen(h, /you keep the archive/), "the host ends the afterglow");
  await p.reload(); await p.waitForTimeout(1500);
  check((await p.getAttribute("body", "data-stage")) === "after" && /hosts keep a copy/.test(await p.textContent("#nowCard")), "the guest sees the thank-you: the hosts keep a copy, nicknames only");
  check(await p.isHidden("#cheerBtn") && await p.isHidden("#relive"), "no cheer, no afterglow cards");
  check(!(await p.evaluate(() => localStorage.getItem("ckc-cid"))), "the phone's own things are cleared");
  await p.waitForTimeout(20500); // the gallery checks the lock at most every 20 seconds
  check((await p.evaluate(() => fetch("/api/photos").then((r) => r.status))) === 410, "the gallery is closed to guests");
  await shot(p, "glowmode-locked");
  await h.reload(); await h.waitForTimeout(1200); await h.click('#tabs a[data-tab="host"]'); await h.waitForTimeout(400);
  check(/The Encore is over/.test(await h.textContent("#agSum")), "the host sees the Encore is over");
  await h.click("#agTile > summary"); await h.waitForTimeout(300);
  const [dl] = await Promise.all([h.waitForEvent("download", { timeout: 8000 }).catch(() => null), h.click("#agDl")]);
  let arc = null; if (dl) { try { arc = JSON.parse(fs.readFileSync(await dl.path(), "utf8")); } catch (e) {} }
  check(arc && arc.counts.guests === 2 && arc.reviews.length === 1 && arc.favourite[3].votes === 1 && arc.favourite[3].moment === "The carol sing-along", "the archive downloads with counts, reviews and the tally by name");
  check(arc && !/"gid"|ckc-cid/.test(JSON.stringify(arc)), "nicknames only in the archive");
  check((await (await fetch(BASE + "/api/photos", { headers: { "X-Host-Key": KEY } })).json()).items.length === 1, "the host still sees the photos");
  await shot(h, "glowmode-host-locked");
  await h.click("#agDel"); await h.click("#agDel");
  await h.waitForTimeout(1500);
  check(/Deleted/.test(await h.textContent("#agMsg")), "the host deletes the archive and every photo (two taps)");
  const after = await (await fetch(BASE + "/api/state")).json();
  check(!after.locked && !after.guests, "nothing is left");
  check((await (await fetch(BASE + "/api/photos", { headers: { "X-Host-Key": KEY } })).json()).items.length === 0, "and no photos");

  check(!errs.length, "no page errors" + (errs.length ? ": " + errs.slice(0, 4).join(" | ") : ""));
  await br.close();
  console.log(fails ? fails + " failed" : "All afterglow mode checks passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
