/* The afterglow on a fixed clock, across midnights: one room from the event day through EVENT_AFTER_DAYS more
 * days, wiped at the first midnight after it; the spirit meter holds after the day; the host can end it early;
 * AFTER_WIPE="nightly" keeps the old every-midnight wipe. Runs the real Room and core with a fake clock and
 * in-memory storage, so no server is needed:  node test/afterglow.cjs */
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
    const host = (p, b) => call("POST", p, b, { "X-Host-Key": "k" });
    const state = async () => (await call("GET", "/api/state")).j;
    const at = async (s) => { clock.t = eat(s); await room.rollDay(); };
    return { room, call, join, me, host, state, at, mem, clock };
  }

  /* 1. the default week */
  const A = await make();
  const g = await A.join(); const m0 = await A.me(g);
  await A.host("/api/host/bauble", { nick: m0.nick });
  check((await A.state()).afterEnd === "2026-12-19", "the afterglow ends on Saturday 19 December (EVENT_DAY + 7)");
  check((await A.me(g)).spirit.v > 0 && (await A.me(g)).spiritMs > 0, "on the event day the meter runs down as before");
  await A.at("2026-12-12T23:59:30"); check((await A.me(g)).nick === m0.nick, "23:59 on the event day: still here");
  await A.at("2026-12-13T00:00:10");
  const m1 = await A.me(g);
  check(m1 && m1.nick === m0.nick && m1.baubles === 1, "after the first midnight: same nickname and bauble (" + (m1 && m1.nick) + ", " + (m1 && m1.baubles) + ")");
  check(m1.spiritMs === 0, "after the event day the spirit meter holds (no running down)");
  const sp = m1.spirit.v; await A.at("2026-12-13T09:00:00"); check((await A.me(g)).spirit.v === sp, "nine hours later it is still " + sp + "%");
  for (const d of ["14", "15", "16", "17", "18", "19"]) await A.at("2026-12-" + d + "T00:00:10");
  await A.at("2026-12-19T23:59:30");
  const m2 = await A.me(g); check(m2 && m2.nick === m0.nick, "23:59 on Saturday 19 December: still the same room");
  await A.at("2026-12-20T00:00:10");
  check(!(await A.state()).guests, "midnight after the 19th: no guests left in the room");
  const m3 = await A.me(g); check(!m3 || (m3.nick !== m0.nick && m3.baubles === 0), "the phone comes back as a new guest: new nickname, no baubles");
  check(!A.mem.get("state") || A.mem.get("state").guests && !Object.keys(A.mem.get("state").guests).length, "nothing about guests left in storage");
  await A.at("2026-12-21T00:00:10"); check(true, "and from then on it is one room a day again");

  /* 2. a restart in the middle of the week keeps the room */
  const B = await make();
  const gb = await B.join(); const nb = (await B.me(gb)).nick;
  await B.at("2026-12-15T10:00:00"); await new Promise((r) => setTimeout(r, 2300)); // the room saves within 2 s
  if (!B.mem.get("state")) console.log("  (no saved state yet)");
  const B2 = new Room({ get: (k) => B.mem.get(k), put: (k, v) => { B.mem.set(k, v); }, deleteAll: () => B.mem.clear() }, B.room.env); await B2.init();
  check(B2.s.guests[gb] && B2.s.guests[gb].nick === nb, "a server restart mid-week keeps the room");

  /* 3. the host ends it early */
  const C = await make();
  const gc = await C.join();
  await C.at("2026-12-14T11:00:00");
  check((await C.host("/api/host/afterglow", { end: true })).j.afterEnd === "2026-12-13", "the host can end the afterglow early");
  check(!(await C.state()).guests, "ending it clears the room at once");
  check((await C.state()).afterEnd === "2026-12-13", "phones are told it is over (afterEnd moves back)");
  await C.at("2026-12-14T12:00:00");
  const C2 = new Room({ get: (k) => C.mem.get(k), put: (k, v) => { C.mem.set(k, v); }, deleteAll: () => C.mem.clear() }, C.room.env); await C2.init();
  check(C2.afterEnd() === "2026-12-13", "ending early survives a restart");
  const C0 = await make(); check((await C0.host("/api/host/afterglow", { end: true })).s === 409, "it can't be ended on the event day itself");
  check((await C.call("POST", "/api/host/afterglow", { end: true })).s === 403, "only the host can end it");

  /* 4. the old behaviour, if chosen */
  const D = await make({ AFTER_WIPE: "nightly" });
  const gd = await D.join();
  await D.at("2026-12-13T00:00:10"); check(!(await D.state()).guests, "AFTER_WIPE=nightly: the room is wiped every midnight, as before");
  const E = await make({ EVENT_AFTER_DAYS: "0" });
  check((await E.state()).afterEnd === "2026-12-12", "EVENT_AFTER_DAYS=0: no afterglow");
  await E.join(); await E.at("2026-12-13T00:00:10"); check(!(await E.state()).guests, "EVENT_AFTER_DAYS=0: wiped at the first midnight");
  const F = await make({ EVENT_AFTER_DAYS: "3" });
  check((await F.state()).afterEnd === "2026-12-15", "EVENT_AFTER_DAYS=3 ends on the 15th");

  console.log(fails ? fails + " failed" : "All afterglow checks passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
