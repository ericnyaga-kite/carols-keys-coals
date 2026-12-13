/* The afterglow on a fixed clock, across midnights: one room from the event day through EVENT_AFTER_DAYS more
 * days; at the first midnight after it the room LOCKS (guests get the thank-you only, the hosts keep a read-only
 * archive, nicknames only) until ARCHIVE_DAYS pass or the hosts delete it. The spirit meter holds after the day;
 * the host can end it early; AFTER_WIPE="nightly" keeps the old every-midnight wipe. Also the afterglow extras:
 * favourite moment, review, hearts on photos, and afterglow baubles (gold ribbon, capped per day).
 * Runs the real Room and core with a fake clock and in-memory storage, so no server is needed:
 *   node test/afterglow.cjs */
const path = require("path");
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
(async () => {
  const { Room } = await import(path.join(__dirname, "../src/room.js"));
  const eat = (s) => new Date(s + "+03:00");
  async function make(extra) {
    const mem = new Map(), clock = { t: eat("2026-12-12T15:00:00") };
    const env = Object.assign({ EVENT_DAY: "2026-12-12", EVENT_TZ: "Africa/Nairobi", HOST_KEY: "k", __clock: () => clock.t }, extra || {});
    const room = new Room({ get: (k) => mem.get(k), put: (k, v) => { mem.set(k, v); }, deleteAll: () => mem.clear() }, env);
    await room.init();
    const call = async (method, p, body, hdr) => {
      const r = await room.fetch(new Request("http://x" + p, { method, headers: Object.assign({ "Content-Type": "application/json" }, hdr || {}), body: method === "POST" ? JSON.stringify(body || {}) : undefined }));
      return { s: r.status, j: await r.json().catch(() => ({})) };
    };
    const join = async () => (await call("POST", "/api/join", { ref: "tv" }, { "X-Edge-Internal": "1", "X-Edge-IP": "ip" + Math.random() })).j.gid;
    const me = async (gid) => (await call("GET", "/api/me", null, { "X-Edge-Guest": gid })).j;
    const as = (gid, p, b) => call("POST", p, b, { "X-Edge-Guest": gid, "X-Edge-IP": "ip" + Math.random() });
    const host = (p, b) => call("POST", p, b, { "X-Host-Key": "k" });
    const hostGet = (p) => call("GET", p, null, { "X-Host-Key": "k" });
    const state = async () => (await call("GET", "/api/state")).j;
    const at = async (s) => { clock.t = eat(s); await room.rollDay(); };
    const reopen = async () => { const r = new Room({ get: (k) => mem.get(k), put: (k, v) => { mem.set(k, v); }, deleteAll: () => mem.clear() }, env); await r.init(); return r; };
    return { room, call, join, me, as, host, hostGet, state, at, mem, clock, reopen };
  }

  /* 1. the default week, then the lock */
  const A = await make();
  const g = await A.join(); const m0 = await A.me(g);
  await A.host("/api/host/bauble", { nick: m0.nick });
  check((await A.state()).afterEnd === "2026-12-19", "the afterglow ends on Saturday 19 December (EVENT_DAY + 7)");
  check((await A.me(g)).spirit.v > 0 && (await A.me(g)).spiritMs > 0, "on the event day the meter runs down as before");
  check((await A.me(g)).perf === -1, "before the recital starts a new photo has no performance tag");
  await A.host("/api/host/now", { now: 2 });
  check((await A.me(g)).perf === 2, "while player 3 is on, a new photo is tagged with player 3");
  await A.at("2026-12-12T23:59:30"); check((await A.me(g)).nick === m0.nick, "23:59 on the event day: still here");
  await A.at("2026-12-13T00:00:10");
  const m1 = await A.me(g);
  check(m1 && m1.nick === m0.nick && m1.baubles === 1, "after the first midnight: same nickname and bauble (" + (m1 && m1.nick) + ", " + (m1 && m1.baubles) + ")");
  check(m1.spiritMs === 0, "after the event day the spirit meter holds (no running down)");
  check(m1.perf === -1, "after the event day new photos are not tagged automatically");
  const sp = m1.spirit.v; await A.at("2026-12-13T09:00:00"); check((await A.me(g)).spirit.v === sp, "nine hours later it is still " + sp + "%");
  for (const d of ["14", "15", "16", "17", "18", "19"]) await A.at("2026-12-" + d + "T00:00:10");
  await A.at("2026-12-19T23:59:30");
  const m2 = await A.me(g); check(m2 && m2.nick === m0.nick, "23:59 on Saturday 19 December: still the same room");
  await A.at("2026-12-20T00:00:10");
  const ls = await A.state();
  check(ls.locked === true && !ls.guests && !ls.tree && !ls.messages, "midnight after the 19th: the room locks, and guests see only the thank-you (no tree, notes or names)");
  check((await A.call("GET", "/api/me", null, { "X-Edge-Guest": g })).s === 410, "a phone asking for its nickname is told the afterglow has ended (410)");
  check((await A.as(g, "/api/clap", {})).s === 410 && (await A.as(g, "/api/message", { to: 0, text: "hi" })).s === 410, "cheers and notes are closed once locked");
  check((await A.call("GET", "/api/host/archive")).s === 410, "the archive needs the host key");
  const arc = await A.hostGet("/api/host/archive");
  check(arc.s === 200 && arc.j.counts.guests === 1 && arc.j.lockedOn === "2026-12-20", "the hosts can read the archive after the lock");
  check(!JSON.stringify(arc.j).includes(g), "the archive holds no phone ids");
  check((await A.call("GET", "/api/lockst")).j.locked === true, "the gallery can ask whether the room is locked");
  const A2 = await A.reopen(); check(A2.s.locked === true && A2.s.guests[g], "the lock survives a restart");
  await A.at("2026-12-25T00:00:10"); check((await A.state()).locked === true, "five days later the archive is still kept");
  await A.at("2027-01-19T00:00:10"); check((await A.state()).locked === true, "30 days after the lock (19 Jan): still kept");
  await A.at("2027-01-20T00:00:10");
  check(!(await A.state()).locked && !(await A.state()).guests, "the day after that (20 Jan) the archive is cleared on its own");
  check(!A.mem.get("state") || !Object.keys(A.mem.get("state").guests || {}).length, "nothing about guests left in storage");

  /* 2. a restart in the middle of the week keeps the room */
  const B = await make();
  const gb = await B.join(); const nb = (await B.me(gb)).nick;
  await B.at("2026-12-15T10:00:00"); await new Promise((r) => setTimeout(r, 2300)); // the room saves within 2 s
  const B2 = await B.reopen();
  check(B2.s.guests[gb] && B2.s.guests[gb].nick === nb, "a server restart mid-week keeps the room");

  /* 3. the host ends it early: the room locks; the hosts delete the archive when they are ready */
  const C = await make();
  await C.join();
  await C.at("2026-12-14T11:00:00");
  check((await C.host("/api/host/afterglow", { end: true })).j.afterEnd === "2026-12-13", "the host can end the afterglow early");
  check((await C.state()).locked === true && (await C.state()).afterEnd === "2026-12-13", "ending it locks the room at once and phones are told it is over");
  await C.at("2026-12-14T12:00:00");
  const C2 = await C.reopen();
  check(C2.afterEnd() === "2026-12-13" && C2.s.locked, "ending early survives a restart");
  check((await C.call("POST", "/api/host/archive/delete", {})).s === 410, "only the host can delete the archive");
  check((await C.host("/api/host/archive/delete", {})).s === 200 && !(await C.state()).locked && !(await C.state()).guests, "the host deletes the archive: the room is empty and unlocked");
  const C0 = await make(); check((await C0.host("/api/host/afterglow", { end: true })).s === 409, "it can't be ended on the event day itself");
  const C3 = await make(); await C3.join(); await C3.at("2026-12-14T11:00:00");
  check((await C3.call("POST", "/api/host/afterglow", { end: true })).s === 403, "only the host can end it");

  /* 4. other settings */
  const D = await make({ AFTER_WIPE: "nightly" });
  await D.join();
  await D.at("2026-12-13T00:00:10"); check(!(await D.state()).guests && !(await D.state()).locked, "AFTER_WIPE=nightly: the room is wiped every midnight, as before");
  const E = await make({ EVENT_AFTER_DAYS: "0" });
  check((await E.state()).afterEnd === "2026-12-12", "EVENT_AFTER_DAYS=0: no afterglow");
  await E.join(); await E.at("2026-12-13T00:00:10"); check(!(await E.state()).guests && !(await E.state()).locked, "EVENT_AFTER_DAYS=0: wiped at the first midnight");
  const F = await make({ EVENT_AFTER_DAYS: "3" });
  check((await F.state()).afterEnd === "2026-12-15", "EVENT_AFTER_DAYS=3 ends on the 15th");
  const G = await make({ ARCHIVE_DAYS: "0" });
  await G.join(); await G.at("2026-12-20T00:00:10");
  check(!(await G.state()).locked && !(await G.state()).guests, "ARCHIVE_DAYS=0: cleared at the end, no archive");
  const H = await make();
  await H.at("2026-12-20T00:00:10"); check(!(await H.state()).locked, "nobody joined: nothing to keep, so no lock");

  /* 5. the afterglow extras */
  const K = await make();
  const k1 = await K.join(), k2 = await K.join();
  check((await K.as(k1, "/api/fav", { moment: 1 })).s === 409, "on the event day the favourite-moment vote is not open yet");
  await K.at("2026-12-13T10:00:00");
  let r = await K.as(k1, "/api/fav", { moment: 3 });
  check(r.s === 200 && r.j.earned === true && r.j.me.baubles === 1 && r.j.me.fav === 3, "picking a favourite moment earns an afterglow bauble");
  r = await K.as(k1, "/api/fav", { moment: 1 });
  check(r.j.earned === false && r.j.me.fav === 1, "changing your pick is allowed but earns nothing more");
  await K.as(k2, "/api/fav", { moment: 1 });
  check(JSON.stringify((await K.state()).glow.fav) === JSON.stringify([0, 2, 0, 0, 0, 0]), "the tally counts one pick per phone");
  check((await K.as(k1, "/api/fav", { moment: 6 })).s === 400, "only the listed moments can be picked");
  r = await K.as(k1, "/api/review", { hearts: 5, text: "The best afternoon" });
  check(r.j.earned === true && r.j.me.review.hearts === 5, "a review earns a bauble");
  r = await K.as(k1, "/api/review", { hearts: 4, text: "Lovely" });
  check(r.j.earned === false && (await K.state()).glow.reviews === 1, "editing your review replaces it");
  check(!JSON.stringify(await K.state()).includes("Lovely"), "review words are not in the shared state");
  check((await K.hostGet("/api/host/reviews")).j.reviews[0].text === "Lovely", "the host reads the reviews");
  r = await K.as(k1, "/api/message", { to: 0, text: "Beautiful playing" });
  check(r.j.earned === true, "the first note of the day in the afterglow earns a bauble");
  r = await K.as(k1, "/api/message", { to: 1, text: "So brave" });
  check(r.j.earned === false, "the second note that day does not");
  check(!JSON.stringify(await K.state()).includes(k1), "notes keep their owner off the shared state");
  r = await K.call("POST", "/api/glow/photo", {}, { "X-Edge-Guest": k1, "X-Edge-Internal": "1" });
  check(r.j.earned === true, "adding a photo earns a bauble (once a day)");
  check((await K.call("POST", "/api/glow/photo", {}, { "X-Edge-Guest": k1, "X-Edge-Internal": "1" })).j.earned === false, "a second photo that day does not");
  check((await K.call("POST", "/api/glow/photo", {}, { "X-Edge-Guest": k1 })).s === 403, "only the gallery can award the photo bauble");
  const kb = await K.me(k1);
  check(kb.baubles === 4, "four afterglow baubles so far (" + kb.baubles + ")");
  r = await K.as(k1, "/api/hang", { spot: 7 });
  check(r.s === 200 && (await K.state()).tree[7].glow === 1, "a bauble hung in the afterglow has the gold ribbon");
  r = await K.as(k1, "/api/like", { id: "abc123-def456" });
  check(r.j.n === 1 && (await K.state()).glow.likes["abc123-def456"] === 1, "a heart on a photo counts once");
  await K.as(k1, "/api/like", { id: "abc123-def456" });
  check((await K.state()).glow.likes["abc123-def456"] === 1, "a second heart from the same phone does not add one");
  await K.as(k2, "/api/like", { id: "abc123-def456" });
  check((await K.call("GET", "/api/likes", null, { "X-Edge-Guest": k2 })).j.mine[0] === "abc123-def456", "a phone knows which photos it hearted");
  await K.as(k1, "/api/like", { id: "abc123-def456", on: false });
  check((await K.state()).glow.likes["abc123-def456"] === 1, "taking a heart back");
  /* the daily cap: 5 afterglow baubles a day */
  await K.at("2026-12-14T10:00:00");
  const k3 = await K.join();
  await K.as(k3, "/api/fav", { moment: 0 }); await K.as(k3, "/api/review", { hearts: 3 }); await K.as(k3, "/api/message", { to: 2, text: "Yay" });
  await K.call("POST", "/api/glow/photo", {}, { "X-Edge-Guest": k3, "X-Edge-Internal": "1" });
  check((await K.me(k3)).baubles === 4, "a new guest can earn four in a day from the four kinds");
  const hid = (await K.hostGet("/api/host/reviews")).j.reviews.find((x) => x.by === (K.room.s.guests[k3] || {}).nick);
  await K.host("/api/host/hide", { kind: "review", id: hid && hid.id });
  check((await K.state()).glow.reviews === 1, "the host can hide a review");
  const ka = (await K.hostGet("/api/host/archive")).j;
  check(ka.tree.some((b) => b.glow) && ka.notes.length === 3 && ka.reviews.length === 1 && ka.favourite[1] === 2, "the archive has the tree, notes, reviews and the tally");

  console.log(fails ? fails + " failed" : "All afterglow checks passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
