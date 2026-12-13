/*
 * Shared live logic for Carols, Keys & Coals ("Light the Spark").
 * Pure JavaScript; used by src/room.js on Cloudflare and on the local Node server.
 *
 * Nobody types a name: each phone gets a festive nickname when it joins.
 * Nothing here scores the young performers: applause is one shared room total.
 */
export const PLAYERS = 7;          // keep in step with public/data.js
export const STAGES = PLAYERS + 2; // index PLAYERS = carol sing-along, PLAYERS + 1 = thank you
export const SPOTS = 60;           // bauble spots on the tree (positions live in public/tree.js)
const MAX_REQUESTS = 60;
const MAX_MESSAGES = 400;
const MAX_INVITE_BAUBLES = 12;
/* The afterglow (after the event day, until the end date): moments to pick a favourite from. Never a player:
 * nothing ranks the young performers. Names live in public/data.js (C.MOMENTS); keep the count in step. */
export const MOMENTS = 6;
const GLOW_CAP = 5;           // afterglow baubles one phone can earn in a day
const MAX_LIKED = 3000;       // photos with hearts the room keeps track of
export const ZONES = ["piano", "garden", "coals"];
const ZONE_CODES = { PIANO: "piano", STAR: "garden", COALS: "coals" }; // typed fallback when a tablet can't read a sticker
const MAX_CARDS = 12;    // cards and stickers one phone can follow (the whole family)
const LABELS = ["me", "spouse", "child", "niece", "guest"]; // optional tap labels; no names are collected

export const TEAMS = [
  { emoji: "🔔", name: "Bells" }, { emoji: "🎄", name: "Trees" }, { emoji: "⛄", name: "Snowmen" }, { emoji: "🦌", name: "Reindeer" },
];
const GAME_ACT = { tune: "tune", charades: "charades", quest: "quest" };
export const GAMES = { tune: "Name That Tune", charades: "Christmas Charades", quest: "Garden Carol Quest", poll: "Quick question" };

const ADJ = ["Jingle", "Frosty", "Twinkly", "Merry", "Cosy", "Snowy", "Sparkly", "Jolly", "Toasty", "Glittery", "Starry", "Fuzzy", "Minty", "Gingery", "Cheery", "Sleepy", "Bouncy", "Golden"];
const NOUN = ["Otter", "Fox", "Robin", "Penguin", "Reindeer", "Owl", "Hedgehog", "Badger", "Pudding", "Snowflake", "Mitten", "Cracker", "Bauble", "Candle", "Pinecone", "Squirrel", "Lantern", "Elf", "Bell", "Cocoa"];

export function dayKey(tz, date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz || "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).format(date || new Date());
}
/* "YYYY-MM-DD" plus n days */
export function addDays(d, n) { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
export function msToMidnight(tz) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: tz || "UTC", hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23" }).formatToParts(new Date());
  const g = (t) => +parts.find((p) => p.type === t).value;
  return (86400 - (g("hour") * 3600 + g("minute") * 60 + g("second"))) * 1000 + 5000;
}
function text(v, max) {
  if (typeof v !== "string") return "";
  return v.normalize("NFC").replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
}
function rnd(n) { const b = new Uint32Array(1); crypto.getRandomValues(b); return b[0] % n; }
export function newId() {
  const b = new Uint8Array(5); crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

/* Host switches for the sticker and card activities. "stickers" is the master: off = no screen asks for a sticker,
 * and every activity runs on its on-screen buttons and typed numbers. All on by default, every new day. */
export const ACTS = ["stickers", "quest", "tune", "charades", "cheer", "zones", "spirit", "share", "jump"];
export function allOn() { const a = {}; ACTS.forEach((k) => { a[k] = true; }); return a; }
export function actsOf(s) { return Object.assign(allOn(), s.acts || {}); }

/* Christmas spirit: each phone's own meter runs down from full to empty in SPIRIT_MS, and a visit to a zone
 * (sticker, card or typed code) fills it again. Only the phone sees its own level: no one is ranked by it.
 * A refill needs a different zone from the last one, or the same zone after SPIRIT_SAME_MS, so people move around. */
export const SPIRIT_MS = 75 * 60 * 1000, SPIRIT_SAME_MS = 10 * 60 * 1000;
/* Where a new phone's meter starts: 40, so a new guest can give the cheer straight away (SHARE_MIN to give). */
export const SPIRIT_START = 40;
/* After the event day (the afterglow week) the meter holds where it is: no running down to empty. */
let SPIRIT_HOLD = false;
function spiritNow(g, now) { const sp = g.sp || { v: SPIRIT_START, t: g.at || now }; return Math.max(0, Math.min(100, sp.v - (SPIRIT_HOLD ? 0 : ((now - sp.t) / SPIRIT_MS) * 100))); }
/* The spirit meter runs when it can be refilled: at the zones, or by sharing the cheer. */
export function spiritLive(s) { const a = actsOf(s); return a.spirit && (a.zones || a.share); }
function refill(s, g, zone, now) {
  if (!g || !actsOf(s).spirit || !actsOf(s).zones) return null;
  const sp = g.sp || { v: SPIRIT_START, t: g.at || now, z: "", zt: 0 };
  const before = spiritNow(g, now);
  if (sp.z === zone && now - (sp.zt || 0) < SPIRIT_SAME_MS) return { refilled: false, level: Math.round(before), same: true };
  g.sp = { v: 100, t: now, z: zone, zt: now };
  return { refilled: true, level: 100, was: Math.round(before) };
}

/* Share the cheer: a guest shows their Pass it on code (QR or a 4-character typed code) and another guest scans or
 * types it. Both get a partial top-up: giving is worth more than receiving (the one who shows SHARE_GIVE, the one who
 * scans SHARE_TAKE), and the room gets two cheers. Not a zone visit. Only a phone with at least SHARE_MIN spirit can
 * give (while the meter is on); a low phone can still receive. Not farmable: no sharing with yourself, the same two
 * people only once a day, the scanner waits SHARE_COOL_MS between shares, and nobody takes part in more than
 * SHARE_CAP shares a day. */
export const SHARE_COOL_MS = 3 * 60 * 1000, SHARE_CAP = 8, SHARE_CODE_MS = 3 * 60 * 1000;
export const SHARE_GIVE = 25, SHARE_TAKE = 20, SHARE_MIN = 15;
const LOW_GIVE = "Your spirit is too low to give. Top it up at a zone or with a jump first.";
/* Jump to refill: the phone counts JUMP_N jumps with its motion sensor and asks for JUMP_ADD. The server cannot see
 * sensors, so it caps hard: one per JUMP_GAP_MS, JUMP_CAP a day, and after each jump the next one stays locked
 * until this phone has shared the cheer with someone (either way round). */
export const JUMP_N = 10, JUMP_ADD = 10, JUMP_GAP_MS = 10 * 60 * 1000, JUMP_CAP = 3;
function jumpState(s, g, now) {
  const j = g.jp || { n: 0, at: 0, lock: false }, live = actsOf(s).jump && spiritLive(s);
  const wait = Math.max(0, JUMP_GAP_MS - (now - j.at));
  return { on: !!live, n: j.n, left: Math.max(0, JUMP_CAP - j.n), lock: !!j.lock, wait, need: JUMP_N, add: JUMP_ADD };
}
function jump(s, g, now) {
  const st = jumpState(s, g, now);
  if (!st.on) return { status: 409, msg: "Jump to refill is switched off for now." };
  if (st.left <= 0) return { status: 409, msg: "That’s all " + JUMP_CAP + " jump refills for today. Share the cheer or visit a zone." };
  if (st.lock) return { status: 409, msg: "Share the cheer with someone to unlock another jump." };
  if (st.wait > 0) return { status: 429, msg: "Catch your breath: you can jump again in " + Math.ceil(st.wait / 60000) + " min." };
  g.jp = { n: st.n + 1, at: now, lock: true };
  return { status: 200, spirit: topUp(s, g, JUMP_ADD, now) };
}
const CODE_A = "ABCDEFGHJKLMNPQRSTUVWXYZ", CODE_D = "23456789";
function topUp(s, g, add, now) {
  if (!g || !actsOf(s).spirit) return null;
  const before = spiritNow(g, now), sp = g.sp || { v: SPIRIT_START, t: g.at || now, z: "", zt: 0 };
  const v = Math.min(100, before + add);
  g.sp = { v, t: now, z: sp.z || "", zt: sp.zt || 0 }; // keeps the zone rule as it was: a share is not a zone visit
  return { was: Math.round(before), level: Math.round(v) };
}
function shareCode(s, gid, now) {
  s.shareCodes = s.shareCodes || {};
  for (const c in s.shareCodes) if (s.shareCodes[c].exp < now) delete s.shareCodes[c];
  const mine = Object.keys(s.shareCodes).find((c) => s.shareCodes[c].gid === gid && s.shareCodes[c].exp - now > 60000);
  if (mine) return { code: mine, expires: s.shareCodes[mine].exp };
  let c = "";
  do { c = CODE_A[rnd(CODE_A.length)] + CODE_A[rnd(CODE_A.length)] + CODE_D[rnd(CODE_D.length)] + CODE_D[rnd(CODE_D.length)]; } while (s.shareCodes[c]);
  s.shareCodes[c] = { gid, exp: now + SHARE_CODE_MS };
  return { code: c, expires: now + SHARE_CODE_MS };
}
function share(s, gid, otherGid, now) {
  const a = actsOf(s);
  if (!a.share) return { status: 409, msg: "Share the cheer is switched off for now." };
  const me = s.guests[gid], them = s.guests[otherGid];
  if (!me || !them) return { status: 404, msg: "That code has run out. Ask them to show it again." };
  if (gid === otherGid) return { status: 409, msg: "That’s your own code! Scan a friend’s." };
  const sh = (g) => g.sh || (g.sh = { n: 0, last: "", at: 0, pairs: {} });
  const A = sh(me), B = sh(them), pair = [gid, otherGid].sort().join(":");
  if (A.pairs[pair] || B.pairs[pair]) return { status: 409, msg: "You two have already shared. Try someone new." };
  if (now - A.at < SHARE_COOL_MS) return { status: 429, msg: "Catch your breath: you can share again in " + Math.ceil((SHARE_COOL_MS - (now - A.at)) / 60000) + " min." };
  if (A.n >= SHARE_CAP) return { status: 409, msg: "You’ve shared the cheer " + SHARE_CAP + " times today. That’s the most: thank you!" };
  if (B.n >= SHARE_CAP) return { status: 409, msg: them.nick + " has shared the cheer " + SHARE_CAP + " times today. Try someone else." };
  if (spiritLive(s) && spiritNow(them, now) < SHARE_MIN) return { status: 409, msg: them.nick + "’s spirit is too low to give right now. Scan someone else, or show them your code." };
  if (me.jp) me.jp.lock = false;
  if (them.jp) them.jp.lock = false; // sharing either way round unlocks the next jump
  A.n++; B.n++; A.last = otherGid; B.last = gid; A.at = now; A.pairs[pair] = B.pairs[pair] = now;
  const spirit = spiritLive(s) ? { mine: topUp(s, me, SHARE_TAKE, now), theirs: topUp(s, them, SHARE_GIVE, now) } : null;
  s.cheers += 2;
  s.shares = s.shares || [];
  s.shares.unshift({ a: me.nick, b: them.nick, at: now });
  s.shares.length = Math.min(s.shares.length, 20);
  return { status: 200, with: them.nick, spirit, left: SHARE_CAP - A.n };
}

/* The star on the tree: somebody EARNS the right to hang it, then picks a child to do it.
 * Tickets: 1 per phone, 1 per bauble, +1 for each different person they shared the cheer with (up to STAR_MINGLE_CAP),
 * +1 for visiting all three zones. Phones are the grown-ups' (children have cards, not phones), so every phone is in.
 * The winner's phone offers the cards they marked Child, or "Another child at the party". Nothing about the child is
 * stored or shown: only that a child was chosen. No answer in STAR_WAIT_MS: the host can draw again. */
export const STAR_MINGLE_CAP = 5, STAR_WAIT_MS = 3 * 60 * 1000, STAR_ZONES = ["piano", "garden", "coals"];
export function starTickets(s, gid) {
  const g = s.guests[gid]; if (!g) return null;
  const partners = g.sh && g.sh.pairs ? Object.keys(g.sh.pairs).length : 0, seen = {};
  (g.sticker ? [g.sticker] : []).concat(g.cards || []).concat(["g:" + gid]).forEach((k) => (s.visits[k] || []).forEach((v) => { seen[v.zone] = 1; }));
  const mingle = Math.min(STAR_MINGLE_CAP, partners), zones = STAR_ZONES.every((z) => seen[z]) ? 1 : 0;
  return { baubles: g.baubles, mingle, zones, total: 1 + g.baubles + mingle + zones };
}
function starDraw(s) {
  const skip = s.starSkip || [], ids = Object.keys(s.guests).filter((id) => !skip.includes(id));
  if (!ids.length) return { status: 409, msg: Object.keys(s.guests).length ? "Everyone has had a turn. Clear the draw and start again." : "Nobody has joined yet" };
  const t = ids.map((id) => starTickets(s, id).total), total = t.reduce((a, b) => a + b, 0);
  const r = new Uint32Array(1); crypto.getRandomValues(r);
  let k = r[0] % total, wi = 0;
  for (let i = 0; i < ids.length; i++) { k -= t[i]; if (k < 0) { wi = i; break; } }
  const win = s.guests[ids[wi]];
  s.starGid = ids[wi]; // private: never in the shared state
  s.star = { nick: win.nick, team: win.team, at: Date.now(), tickets: t[wi], pool: total, chose: false, choseAt: 0 };
  return { status: 200 };
}

export function emptyState(day) {
  return {
    day, now: -1, rev: 0,
    cheers: 0,                  // one shared applause total for the whole room
    door: 0,                    // the printed code lets new phones in until this time; 0 = off
    requests: [], messages: [], notesOpen: false,
    teams: { names: TEAMS.map((t) => t.name), emoji: TEAMS.map((t) => t.emoji), score: [0, 0, 0, 0], n: 4 },
    moment: null, answers: {}, quest: null,
    guests: {},                 // gid -> {nick, team, by, at, baubles, hung, invites}
    nicks: {},                  // nick -> gid
    tree: {},                   // spot -> {nick, team, at, colour?, glow?}
    spark: { joins: 0, stations: 0, answers: 0 },
    chain: [],                  // newest first: {from, to, at}
    stickers: {},               // phone sticker number 1..99 -> gid
    cards: {},                  // kids' card number 101..199 -> gid of the phone that paired it
    tags: {},                   // sticker-roll map shared by the tablets: EPC -> number
    visits: {},                 // number (or "g:"+gid when typed without a sticker) -> [{zone, k, at}]
    acts: allOn(),              // host switches (kept through Wipe everything, back to all on at midnight)
    star: null,                 // the lucky-draw winner who puts the star on the tree: {nick, team, at, tickets, pool}
  };
}

/* An afterglow bauble (gold ribbon once hung): at most GLOW_CAP a day per phone. */
function glowEarn(g, today) {
  if (g.gd !== today) { g.gd = today; g.gn = 0; }
  if (g.gn >= GLOW_CAP) return false;
  g.gn++; g.baubles++;
  return true;
}
function likeCounts(s) { const o = {}; for (const [id, who] of Object.entries(s.likes || {})) { const n = Object.keys(who).length; if (n) o[id] = n; } return o; }
/* What everyone may see of the afterglow: the favourite-moment tally and how many reviews (never the words or hearts). */
export function glowState(s) {
  const fav = new Array(MOMENTS).fill(0);
  for (const k of Object.values(s.fav || {})) if (k >= 0 && k < MOMENTS) fav[k]++;
  return { fav, reviews: Object.keys(s.reviews || {}).length, likes: likeCounts(s) };
}
/* The host's keepsake of the whole week, nicknames only: no phone ids, no sticker numbers, no IP addresses.
 * Player names are added by the host's phone from the programme. */
export function archive(s) {
  const gs = Object.values(s.guests);
  return {
    made: new Date().toISOString(), lockedOn: s.lockedOn || null, afterEnd: s.afterEnd || null,
    counts: { guests: gs.length, baubles: Object.keys(s.tree).length, notes: s.messages.length, reviews: Object.keys(s.reviews || {}).length, cheers: s.cheers, requests: s.requests.length, likes: Object.values(likeCounts(s)).reduce((a, b) => a + b, 0) },
    tree: Object.entries(s.tree).map(([spot, b]) => ({ spot: +spot, nick: b.nick, team: s.teams.names[b.team] || "", colour: b.colour || "", glow: !!b.glow, at: b.at })),
    notes: s.messages.map((m) => ({ to: m.to, by: m.by, text: m.text, at: m.at })),
    reviews: Object.values(s.reviews || {}).map((r) => ({ by: r.by, hearts: r.hearts, text: r.text, at: r.at })),
    favourite: glowState(s).fav, requests: s.requests.map((r) => ({ title: r.title, votes: r.votes, sung: r.sung })),
    star: s.star ? { nick: s.star.nick } : null, teams: s.teams.names.slice(0, s.teams.n).map((n, i) => ({ name: n, score: s.teams.score[i] })),
  };
}

function leaders(s) {
  return Object.values(s.guests).filter((g) => g.baubles > 0)
    .sort((a, b) => b.baubles - a.baubles || a.at - b.at).slice(0, 6)
    .map((g) => ({ nick: g.nick, team: g.team, baubles: g.baubles, invites: g.invites }));
}
/* Everyone's nickname and who lit them (nicknames only), in the order they joined: the TV's spark family. */
function family(s) {
  return Object.values(s.guests).sort((a, b) => a.at - b.at).slice(0, 150).map((g) => [g.nick, g.by && g.by !== "the TV" ? g.by : ""]);
}
function publicMoment(s) {
  const m = s.moment;
  if (!m) return null;
  const out = { id: m.id, game: m.game, title: m.title, prompt: m.prompt, options: m.options, open: m.open, answered: m.answered, at: m.at };
  if (!m.open && m.reveal != null) { out.reveal = m.reveal; out.tally = m.tally; out.teamCorrect = m.teamCorrect; out.teamAnswers = m.teamAnswers; }
  return out;
}
/* TV sound, set by the hosts: master volume 0-100, mute, and the quiet background carols */
export function soundOf(s) { const d = s.sound || {}; return { vol: d.vol == null ? 50 : d.vol, mute: !!d.mute, music: d.music !== false, listen: !!d.listen, mic: d.mic || "", at: d.at || 0 }; }
export function gameState(s) {
  return {
    teams: s.teams, moment: publicMoment(s), quest: s.quest, tree: s.tree, spark: s.spark, chain: s.chain.slice(0, 8), shares: (s.shares || []).slice(0, 8),
    leaders: leaders(s), guests: Object.keys(s.guests).length, star: s.star || null, family: family(s), notice: s.notice || null,
    acts: actsOf(s), sound: soundOf(s),
  };
}
/* Notes to players stay sealed: guests get counts only until the host opens them. The host reads them
 * through GET /api/host/notes (needs the host key), so the shared stream never carries sealed words. */
export function notesPayload(s) {
  const counts = new Array(PLAYERS).fill(0);
  for (const m of s.messages) if (m.to >= 0 && m.to < PLAYERS) counts[m.to]++;
  return { messages: s.notesOpen ? s.messages : [], notes: { open: !!s.notesOpen, count: s.messages.length, counts } };
}
/* the colours a guest can pick for a bauble (public/tree.js draws them; keep the two lists in step) */
export const COLOURS = ["red", "gold", "blue", "silver", "green", "purple", "white", "pink"];
export function publicState(s) {
  return Object.assign({ rev: s.rev, srv: Date.now(), afterEnd: s.afterEnd || null, afterKeep: s.afterKeep !== false, glow: glowState(s), now: s.now, nowAt: s.nowAt || 0, sing: s.sing || null, cheers: s.cheers, requests: s.requests }, notesPayload(s), gameState(s));
}
export function me(s, gid) {
  const g = s.guests[gid];
  if (!g) return null;
  const visits = {}, keys = (g.sticker ? [g.sticker] : []).concat(g.cards || []);
  for (const n of keys) if (s.visits[n]) visits[n] = s.visits[n];
  if (s.visits["g:" + gid]) visits.me = s.visits["g:" + gid];
  return { nick: g.nick, team: g.team, baubles: g.baubles, unhung: g.baubles - g.hung, invites: g.invites, by: g.by,
    sticker: g.sticker || null, cards: g.cards || [], labels: g.labels || {}, visits,
    spirit: g.sp ? { v: g.sp.v, t: g.sp.t, z: g.sp.z || "" } : { v: SPIRIT_START, t: g.at || Date.now(), z: "" }, spiritMs: SPIRIT_HOLD ? 0 : SPIRIT_MS, srv: Date.now(),
    jump: jumpState(s, g, Date.now()), giveMin: SHARE_MIN,
    fav: s.fav && s.fav[gid] != null ? s.fav[gid] : null, review: s.reviews && s.reviews[gid] ? { hearts: s.reviews[gid].hearts, text: s.reviews[gid].text } : null,
    star: s.star && s.starGid === gid ? { won: true, chose: !!s.star.chose, at: s.star.at, tickets: s.star.tickets, pool: s.star.pool, kids: (g.cards || []).filter((n) => (g.labels || {})[n] === "child") } : null };
}

export function makeLimiter() {
  // Generous: a whole family on the home wifi shares one IP.
  const buckets = new Map();
  return function allow(ip, cost, perMin, kind) {
    const key = (kind || "") + "|" + ip, t = Date.now();
    if (buckets.size > 5000) for (const [k, b] of buckets) if (t - b.t > 60000) buckets.delete(k);
    let b = buckets.get(key);
    if (!b || t - b.t > 60000) { b = { t, used: 0 }; buckets.set(key, b); }
    if (b.used + cost > perMin) return false;
    b.used += cost;
    return true;
  };
}

function nickname(s) {
  for (let i = 0; i < 40; i++) {
    const n = ADJ[rnd(ADJ.length)] + " " + NOUN[rnd(NOUN.length)];
    if (!s.nicks[n]) return n;
  }
  let n; do { n = ADJ[rnd(ADJ.length)] + " " + NOUN[rnd(NOUN.length)] + " " + (2 + rnd(98)); } while (s.nicks[n]);
  return n;
}
function smallestTeam(s) {
  const c = Array(s.teams.n).fill(0);
  for (const g of Object.values(s.guests)) if (g.team < s.teams.n) c[g.team]++;
  let best = 0; for (let i = 1; i < c.length; i++) if (c[i] < c[best]) best = i;
  return best;
}

function credit(s, parent, nick) {
  parent.invites++;
  if (parent.invites <= MAX_INVITE_BAUBLES) parent.baubles++;
  s.chain.unshift({ from: parent.nick, to: nick, at: Date.now() });
  s.chain.length = Math.min(s.chain.length, 40);
}
/* Is `who` the guest `g` or someone above `g` in the chain? Stops two people crediting each other. */
function upline(s, g, who) {
  for (let i = 0; g && i < 500; i++) {
    if (g === who) return true;
    g = s.guests[s.nicks[g.by]];
  }
  return false;
}

/*
 * Handle one API call against state s.
 * Returns { status, body, event?: [type, data], cheer?: true, wipe?: true }.
 * ctx = { ip, host, gid, internal, allow }  (gid and internal are set by src/edge.js only)
 */
/* A scan (or typed code) in a zone. key is a sticker/card number, or "g:"+gid. First visit per zone lights the tree and helps the owner's team. */
function visit(s, key, zone, ownerGid) {
  const list = s.visits[key] || (s.visits[key] = []);
  if (list.length >= 200) list.shift();
  const k = list.filter((v) => v.zone === zone).length + 1;
  list.push({ zone, k, at: Date.now() });
  const owner = ownerGid ? s.guests[ownerGid] : null;
  const sp = refill(s, owner, zone, Date.now());
  if (k === 1) {
    s.spark.stations++;
    if (owner && owner.team < s.teams.n) s.teams.score[owner.team]++;
  }
  return { k, nick: owner ? owner.nick : null, team: owner ? owner.team : null, spirit: sp };
}
function ownerOf(s, n) { return s.cards[n] || s.stickers[n]; }
/* Zones typed before this phone had a sticker count for the sticker once it is paired: a zone visited by typed code
 * and then by sticker (or the other way round) is one visit, so nothing counts twice when the reader comes or goes. */
function mergeTyped(s, gid, n) {
  const t = s.visits["g:" + gid];
  if (!t || !n) return;
  const list = s.visits[n] || (s.visits[n] = []);
  for (const v of t) if (!list.some((x) => x.zone === v.zone)) list.push(v);
  list.sort((a, b) => a.at - b.at);
  delete s.visits["g:" + gid];
}

/* A phone retrying after a lost reply sends the same cid: answer "ok" and do nothing twice. */
function seenCid(s, cid) {
  if (typeof cid !== "string" || !/^[a-f0-9]{8,32}$/.test(cid)) return false;
  const seen = s.cids || (s.cids = []);
  if (seen.includes(cid)) return true;
  seen.push(cid); if (seen.length > 3000) seen.splice(0, 1000);
  return false;
}
const MAX_REQ_PER_GUEST = 3, MAX_NOTES_PER_GUEST = 5;

export function handle(s, method, path, body, ctx) {
  SPIRIT_HOLD = !!(ctx.today && ctx.eventDay && ctx.today > ctx.eventDay);
  const glow = SPIRIT_HOLD; // after the event day: the afterglow (the room locks when it ends, so no guest call gets here then)
  // state saved before stickers existed
  if (!s.stickers) { s.stickers = {}; s.cards = {}; s.tags = {}; s.visits = {}; }
  const ok = (b, extra) => Object.assign({ status: 200, body: b }, extra || {});
  const err = (status, msg) => ({ status, body: { error: msg } });
  const changed = (type, payload, b) => { s.rev++; return ok(b || { ok: true }, { event: [type, Object.assign({ rev: s.rev }, payload)] }); };
  const game = (b) => changed("game", gameState(s), b);
  const guest = ctx.gid ? s.guests[ctx.gid] : null;

  if (method === "GET" && path === "/api/state") return ok(publicState(s));
  if (method === "GET" && path === "/api/host/notes") return ctx.host ? ok(Object.assign(notesPayload(s), { messages: s.messages })) : err(403, "host key");
  if (method === "GET" && path === "/api/likes") return ok({ likes: likeCounts(s), mine: ctx.gid ? Object.keys(s.likes || {}).filter((id) => s.likes[id][ctx.gid]) : [] });
  if (method === "GET" && path === "/api/host/reviews") return ctx.host ? ok({ reviews: Object.values(s.reviews || {}).sort((a, b) => b.at - a.at) }) : err(403, "host key");
  if (method === "GET" && path === "/api/host/archive") return ctx.host ? ok(archive(s)) : err(403, "host key");
  if (method === "GET" && path === "/api/host/guests") { // nicknames and bauble counts, for the host's Give baubles picker
    if (!ctx.host) return err(403, "host key");
    return ok({ joinGift: s.joinGift | 0, guests: Object.values(s.guests).map((g) => ({ nick: g.nick, baubles: g.baubles, unhung: g.baubles - g.hung })).sort((a, b) => a.nick.localeCompare(b.nick)) });
  }
  if (method === "GET" && path === "/api/me") {
    // perf: who is on right now, on the event day only, so the gallery can tag a new photo with the performance
    if (guest) return ok(Object.assign(me(s, ctx.gid), { perf: ctx.today === ctx.eventDay && s.now >= 0 && s.now <= PLAYERS ? s.now : -1 }));
    // A phone that joined before a wipe or before midnight still holds a signed guest id: give it a fresh nickname.
    if (!ctx.gid || !/^[A-Za-z0-9_-]{6,40}$/.test(ctx.gid) || !ctx.allow(ctx.ip, 1, 1200, "join")) return err(404, "not joined");
    const nick = nickname(s);
    s.guests[ctx.gid] = { nick, team: smallestTeam(s), by: "", at: Date.now(), baubles: s.joinGift | 0, hung: 0, invites: 0 };
    s.nicks[nick] = ctx.gid; s.spark.joins++; s.rev++;
    return ok(Object.assign(me(s, ctx.gid), { fresh: true }), { event: ["game", Object.assign({ rev: s.rev }, gameState(s))] });
  }
  if (method !== "POST") return err(405, "method");
  if (!body || typeof body !== "object") return err(400, "bad json");

  /* ---- joining (called by the edge after it checked the QR token or passcode) ---- */
  if (path === "/api/join") {
    if (!ctx.internal) return err(403, "internal");
    const known = body.gid && s.guests[body.gid];
    if (known) {                                                                        // one count per device
      // Came in by the printed code or passcode, now scanning a friend: they join that friend's chain.
      const friend = s.guests[body.ref];
      if (!friend || known.by || upline(s, friend, known)) return ok({ gid: body.gid, existing: true });
      known.by = friend.nick;
      credit(s, friend, known.nick);
      return game({ gid: body.gid, existing: true });
    }
    if (body.ref === "print" && !(s.door > Date.now())) return err(403, "closed");
    if (!ctx.allow(ctx.ip, 1, 1200, "join")) return err(429, "slow down");
    const gid = newId(), nick = nickname(s), ref = typeof body.ref === "string" ? body.ref : "";
    const parent = s.guests[ref];
    s.guests[gid] = { nick, team: smallestTeam(s), by: parent ? parent.nick : (ref === "tv" ? "the TV" : ""), at: Date.now(), baubles: s.joinGift | 0, hung: 0, invites: 0 };
    s.nicks[nick] = gid;
    s.spark.joins++;
    if (parent) credit(s, parent, nick);
    return game({ gid, nick, existing: false });
  }

  if (path === "/api/host/check") return ctx.host ? ok({ ok: true }) : err(403, "host key");

  /* ---- guests ---- */
  if (path === "/api/cheer" || path === "/api/clap") {
    const n = Math.max(1, Math.min(30, body.n | 0));
    if (!ctx.allow(ctx.ip, n, 6000, "cheer")) return err(429, "slow down");
    s.cheers += n; s.rev++;
    return ok({ ok: true }, { cheer: true });
  }
  if (path === "/api/me/team") {
    if (!guest) return err(401, "join first");
    const t = body.team | 0;
    if (t < 0 || t >= s.teams.n) return err(400, "team");
    guest.team = t;
    return game({ ok: true, me: me(s, ctx.gid) });
  }
  if (path === "/api/me/sticker") { // "I have sticker N": re-pairing moves the number to this phone
    if (!guest) return err(401, "join first");
    const n = body.n | 0;
    if (!ctx.allow(ctx.ip, 1, 120, "pair")) return err(429, "slow down");
    if (body.remove) { if (s.stickers[guest.sticker] === ctx.gid) delete s.stickers[guest.sticker]; guest.sticker = null; return ok({ ok: true, me: me(s, ctx.gid) }); }
    if (n < 1 || n > 99) return err(400, "Phone stickers are numbered 1 to 99");
    const prev = s.guests[s.stickers[n]];
    if (prev && prev !== guest) prev.sticker = null;
    const prevC = s.guests[s.cards[n]];
    if (prevC) { prevC.cards = (prevC.cards || []).filter((c) => c !== n); delete s.cards[n]; }
    if (guest.sticker && s.stickers[guest.sticker] === ctx.gid) delete s.stickers[guest.sticker];
    s.stickers[n] = ctx.gid; guest.sticker = n; mergeTyped(s, ctx.gid, n);
    return ok({ ok: true, me: me(s, ctx.gid) });
  }
  if (path === "/api/me/card") { // any family member's card or sticker (1-199); this phone shows their surprises
    if (!guest) return err(401, "join first");
    const n = body.n | 0;
    if (n < 1 || n > 199) return err(400, "Cards and stickers are numbered 1 to 199");
    if (!ctx.allow(ctx.ip, 1, 120, "pair")) return err(429, "slow down");
    const cards = guest.cards || (guest.cards = []), labels = guest.labels || (guest.labels = {});
    if (body.remove) {
      guest.cards = cards.filter((c) => c !== n); delete labels[n];
      if (s.cards[n] === ctx.gid) delete s.cards[n];
      if (guest.sticker === n) { guest.sticker = null; if (s.stickers[n] === ctx.gid) delete s.stickers[n]; }
      return ok({ ok: true, me: me(s, ctx.gid) });
    }
    if (body.label !== undefined) { if (LABELS.includes(body.label)) labels[n] = body.label; else delete labels[n]; }
    if (labels[n] === "me" && !guest.sticker) mergeTyped(s, ctx.gid, n);
    if (guest.sticker === n) return ok({ ok: true, me: me(s, ctx.gid) }); // already this phone's sticker
    if (!cards.includes(n)) {
      if (cards.length >= MAX_CARDS) return err(409, "That’s " + MAX_CARDS + " on this phone. Remove one to add another.");
      const prev = s.guests[s.cards[n]];
      if (prev && prev !== guest) { prev.cards = (prev.cards || []).filter((c) => c !== n); if (prev.labels) delete prev.labels[n]; }
      const prevS = s.guests[s.stickers[n]]; // an old-style sticker pairing moves too
      if (prevS && prevS.sticker === n) prevS.sticker = null;
      delete s.stickers[n];
      cards.push(n); s.cards[n] = ctx.gid;
    }
    return ok({ ok: true, me: me(s, ctx.gid) });
  }
  if (path === "/api/me/zone") { // typed code when there is no tablet or the sticker won't read
    if (!guest) return err(401, "join first");
    const zone = ZONE_CODES[String(body.code || "").trim().toUpperCase()];
    if (!ctx.allow(ctx.ip, 1, 60, "code")) return err(429, "Too many tries. Wait a minute.");
    if (!zone) return err(404, "That code isn’t one of ours. Check the sign.");
    if (!actsOf(s).zones) return err(409, "The zones are closed for now.");
    const mine = (guest.cards || []).find((c) => guest.labels && guest.labels[c] === "me");
    const n = guest.sticker || mine || null, key = n || "g:" + ctx.gid;
    const v = visit(s, key, zone, ctx.gid);
    s.rev++;
    // the reveal comes back in the response; the room only hears about lights and team points
    return ok({ ok: true, zone, n, k: v.k, spirit: v.spirit, me: me(s, ctx.gid) }, { event: ["game", Object.assign({ rev: s.rev }, gameState(s))] });
  }
  /* ---- Share the cheer ---- */
  if (path === "/api/share/code") { // this phone's typed code, shown under its QR
    if (!guest) return err(401, "join first");
    if (!actsOf(s).share) return err(409, "Share the cheer is switched off for now.");
    if (spiritLive(s) && spiritNow(guest, Date.now()) < SHARE_MIN) return err(409, LOW_GIVE);
    return ok(Object.assign({ ok: true }, shareCode(s, ctx.gid, Date.now())));
  }
  if (path === "/api/jump") { // {count}: the phone counted JUMP_N jumps; a small, hard-capped top-up
    if (!guest) return err(401, "join first");
    if (!ctx.allow(ctx.ip, 1, 120, "jump")) return err(429, "Too many tries. Wait a minute.");
    if ((body.count | 0) < JUMP_N) return err(400, "Do all " + JUMP_N + " jumps first.");
    const r = jump(s, guest, Date.now());
    if (r.status !== 200) return err(r.status, r.msg);
    s.rev++;
    return ok({ ok: true, spirit: r.spirit, me: me(s, ctx.gid) });
  }
  if (path === "/api/share") { // {code} typed on the phone, or {ref} from a scanned QR (the edge checked its token)
    if (!guest) return err(401, "join first");
    if (!actsOf(s).share) return err(409, "Share the cheer is switched off for now.");
    if (!ctx.allow(ctx.ip, 1, 240, "share")) return err(429, "Too many tries. Wait a minute."); // per IP: the whole party on the venue wifi is one IP
    let other = "";
    if (body.ref && ctx.internal) other = String(body.ref);
    else {
      const c = String(body.code || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
      const hit = s.shareCodes && s.shareCodes[c];
      if (!hit || hit.exp < Date.now()) return err(404, "That code isn’t right, or it has run out. Ask them to show it again.");
      other = hit.gid;
    }
    const r = share(s, ctx.gid, other, Date.now());
    if (r.status !== 200) { guest.shr = { ok: false, msg: r.msg, at: Date.now() }; return err(r.status, r.msg); }
    guest.shr = { ok: true, with: r.with, spirit: r.spirit, left: r.left, at: Date.now() };
    s.rev++;
    return ok({ ok: true, with: r.with, spirit: r.spirit, left: r.left, me: me(s, ctx.gid) },
      { event: ["share", { rev: s.rev, a: guest.nick, b: r.with, cheers: s.cheers, shares: s.shares.slice(0, 8), spirit: r.spirit && r.spirit.theirs ? { b: r.spirit.theirs.level, bw: r.spirit.theirs.was } : null }] });
  }
  if (method === "POST" && path === "/api/share/last") { // what happened to this phone's last scan (after a QR scan lands on /#shared)
    if (!guest) return err(401, "join first");
    return ok({ last: guest.shr || null, me: me(s, ctx.gid) });
  }
  if (path === "/api/star/pick") { // the winner picks a child: {card: n} (one of their own cards marked Child) or {card: "other"}
    if (!guest) return err(401, "join first");
    if (!s.star || s.starGid !== ctx.gid) return err(409, "The star draw has moved on.");
    if (s.star.chose) return ok({ ok: true, me: me(s, ctx.gid) });
    const n = body.card === "other" ? "other" : body.card | 0;
    if (n !== "other" && !((guest.cards || []).includes(n) && (guest.labels || {})[n] === "child")) return err(400, "Pick one of your children’s cards, or Another child at the party.");
    s.star.chose = true; s.star.choseAt = Date.now(); // which child is not kept
    return game({ ok: true, me: me(s, ctx.gid) });
  }
  if (path === "/api/hang") {
    if (!guest) return err(401, "join first");
    const colour = body.colour == null || body.colour === "" ? "" : String(body.colour);
    if (colour && !COLOURS.includes(colour)) return err(400, "Pick one of the bauble colours.");
    if (guest.baubles - guest.hung <= 0) return err(409, "No bauble to hang yet");
    const spot = body.spot | 0;
    if (spot < 0 || spot >= SPOTS) return err(400, "spot");
    if (s.tree[spot]) return err(409, "Someone just hung one there. Pick another spot.");
    guest.hung++;
    s.tree[spot] = { nick: guest.nick, team: guest.team, at: Date.now() };
    if (colour) s.tree[spot].colour = colour; // the guest's pick; baubles from before v57 have none and keep their team colour
    if (glow) s.tree[spot].glow = 1;
    return changed("hang", Object.assign({ spot, bauble: s.tree[spot] }, gameState(s)), { ok: true, me: me(s, ctx.gid) });
  }

  if (path === "/api/request") {
    const title = text(body.title, 60), by = guest ? guest.nick : "";
    if (!title) return err(400, "Pick a carol");
    if (seenCid(s, body.cid)) return ok({ ok: true, repeat: true });
    if (guest && !ctx.host && (guest.reqs || 0) >= MAX_REQ_PER_GUEST) return err(409, "You’ve added " + MAX_REQ_PER_GUEST + " requests. Vote for others on the wall!");
    if (!ctx.allow(ctx.ip, 1, 120, "req")) return err(429, "Too many requests. Try again in a minute.");
    const same = s.requests.find((r) => !r.sung && r.title.toLowerCase() === title.toLowerCase());
    if (guest) guest.reqs = (guest.reqs || 0) + 1;
    const vb = s.voters || (s.voters = {});   // request id -> {gid: 1}; kept off the public state
    if (same) {
      if (ctx.gid && (vb[same.id] || {})[ctx.gid]) return ok({ ok: true, id: same.id, merged: true });
      same.votes++; if (ctx.gid) (vb[same.id] || (vb[same.id] = {}))[ctx.gid] = 1;
      return changed("requests", { requests: s.requests }, { ok: true, id: same.id, merged: true }); }
    if (s.requests.length >= MAX_REQUESTS) return err(409, "The wall is full");
    const r = { id: newId(), title, by, votes: 1, sung: false, at: Date.now() };
    s.requests.push(r); if (ctx.gid) vb[r.id] = { [ctx.gid]: 1 };
    return changed("requests", { requests: s.requests }, { ok: true, id: r.id });
  }
  const m = path.match(/^\/api\/request\/([a-f0-9]{10})\/vote$/);
  if (m) {
    const r = s.requests.find((x) => x.id === m[1]);
    if (!r) return err(404, "gone");
    if (!ctx.allow(ctx.ip, 1, 300, "vote")) return err(429, "slow down");
    const vb = s.voters || (s.voters = {}), who = vb[r.id] || (vb[r.id] = {});
    if (ctx.gid) { if (who[ctx.gid]) return ok({ ok: true, already: true }); who[ctx.gid] = 1; }
    r.votes++;
    return changed("requests", { requests: s.requests });
  }
  if (path === "/api/message") {
    const to = body.to | 0, t = text(body.text, 280), by = guest ? guest.nick : "A guest";
    if (to < 0 || to >= PLAYERS) return err(400, "Pick a player");
    if (!t) return err(400, "Write a message");
    if (seenCid(s, body.cid)) return ok({ ok: true, repeat: true });
    if (guest && !ctx.host && (guest.notes || 0) >= MAX_NOTES_PER_GUEST) return err(409, "That’s " + MAX_NOTES_PER_GUEST + " notes from this phone. Thank you for all the kind words!");
    if (!ctx.allow(ctx.ip, 1, 120, "msg")) return err(429, "Too many messages. Try again in a minute.");
    if (s.messages.length >= MAX_MESSAGES) return err(409, "The book is full");
    if (guest) guest.notes = (guest.notes || 0) + 1;
    const msg = { id: newId(), to, by, text: t, at: Date.now() };
    s.messages.push(msg);
    if (ctx.gid) (s.owners || (s.owners = {}))[msg.id] = ctx.gid; // kept off the public state: for a later "remove mine"
    let earned = false;
    if (glow && guest && guest.gnote !== ctx.today) { guest.gnote = ctx.today; earned = glowEarn(guest, ctx.today); }
    return changed("messages", notesPayload(s), { ok: true, id: msg.id, earned, me: guest ? me(s, ctx.gid) : undefined });
  }
  /* ---- the afterglow: a favourite moment, a short review, hearts on photos ---- */
  if (path === "/api/fav") {
    if (!guest) return err(401, "join first");
    if (!glow) return err(409, "Picking a favourite moment opens after the day.");
    const k = body.moment | 0;
    if (k < 0 || k >= MOMENTS) return err(400, "Pick a moment");
    const fav = s.fav || (s.fav = {}), first = fav[ctx.gid] == null;
    fav[ctx.gid] = k;
    const earned = first && glowEarn(guest, ctx.today);
    return changed("glow", { glow: glowState(s) }, { ok: true, earned, me: me(s, ctx.gid) });
  }
  if (path === "/api/review") {
    if (!guest) return err(401, "join first");
    if (!glow) return err(409, "Reviews open after the day.");
    const t = text(body.text, 280), h = Math.max(0, Math.min(5, body.hearts | 0));
    if (!t && !h) return err(400, "Write a few words or pick some hearts");
    if (!ctx.allow(ctx.ip, 1, 60, "rev")) return err(429, "Too many. Try again in a minute.");
    const rv = s.reviews || (s.reviews = {}), old = rv[ctx.gid];
    rv[ctx.gid] = { id: old ? old.id : newId(), by: guest.nick, hearts: h, text: t, at: Date.now() };
    const earned = !old && glowEarn(guest, ctx.today);
    return changed("glow", { glow: glowState(s) }, { ok: true, earned, me: me(s, ctx.gid) });
  }
  if (path === "/api/like") { // {id, on}: one heart per phone on a gallery photo
    if (!guest) return err(401, "join first");
    const id = String(body.id || "");
    if (id.length > 40 || !/^[a-z0-9]+-[a-z0-9]+$/.test(id)) return err(400, "id");
    if (!ctx.allow(ctx.ip, 1, 300, "like")) return err(429, "slow down");
    const L = s.likes || (s.likes = {});
    if (body.on === false) { if (L[id]) { delete L[id][ctx.gid]; if (!Object.keys(L[id]).length) delete L[id]; } }
    else { if (!L[id] && Object.keys(L).length >= MAX_LIKED) return err(409, "full"); (L[id] || (L[id] = {}))[ctx.gid] = 1; }
    const c = likeCounts(s);
    return changed("likes", { likes: c }, { ok: true, n: c[id] || 0 });
  }
  if (path === "/api/glow/photo") { // from the edge after a guest's photo upload: one afterglow bauble a day for adding photos
    if (!ctx.internal) return err(403, "internal");
    if (!guest || !glow || guest.gphoto === ctx.today) return ok({ ok: true, earned: false });
    guest.gphoto = ctx.today;
    const earned = glowEarn(guest, ctx.today);
    return earned ? game({ ok: true, earned }) : ok({ ok: true, earned });
  }
  if (path === "/api/answer") {
    const mo = s.moment, key = ctx.gid || (typeof body.cid === "string" ? "c:" + body.cid.slice(0, 24) : "");
    if (!mo || mo.id !== body.moment) return err(409, "That question has closed.");
    if (!mo.open) return err(409, "Answers are closed for this one.");
    if (!/^[a-z0-9:]{8,26}$/.test(key)) return err(400, "join first");
    const choice = body.choice | 0;
    if (choice < 0 || choice >= mo.options.length) return err(400, "choice");
    if (!ctx.allow(ctx.ip, 1, 600, "ans")) return err(429, "slow down");
    const team = guest ? guest.team : (body.team == null ? -1 : body.team | 0);
    const book = s.answers[mo.id] || (s.answers[mo.id] = {});
    const first = !book[key];
    book[key] = { choice, team: team >= 0 && team < s.teams.n ? team : -1, gid: ctx.gid || null };
    if (first) { mo.answered++; return game({ ok: true }); }
    return ok({ ok: true });
  }

  /* ---- host (phone with the host link, tablets via public/live.js, the TV) ---- */
  if (path.startsWith("/api/host/")) {
    if (!ctx.host) { ctx.allow(ctx.ip, 10, 30, "host"); return err(403, "host key"); }
    if (path === "/api/host/now") {
      const v = Math.max(-1, Math.min(STAGES - 1, body.now | 0));
      // Before the programme's day, Start is a practice on the host's own phone: guests and the TV never see it.
      if (v >= 0 && ctx.today && ctx.eventDay && ctx.today < ctx.eventDay) return { status: 409, body: { error: "practice", practice: true, eventDay: ctx.eventDay } };
      s.now = v; s.nowAt = Date.now();
      return changed("now", { now: s.now, nowAt: s.nowAt, srv: s.nowAt }, { ok: true, now: s.now, nowAt: s.nowAt });
    }
    if (path === "/api/host/sing") { // the carol everyone is singing now: {k: carol key} or {k: null} to clear
      const k = typeof body.k === "string" && /^[a-z][a-z-]{0,23}$/.test(body.k) ? body.k : null;
      s.sing = k; s.singAt = Date.now();
      return changed("sing", { sing: s.sing, singAt: s.singAt }, { ok: true, sing: s.sing });
    }
    if (path === "/api/host/sound") { // {vol: 0-100, mute: bool, music: bool}; each optional
      const d = soundOf(s);
      if (body.vol != null) d.vol = Math.max(0, Math.min(100, Math.round(+body.vol || 0)));
      if (typeof body.mute === "boolean") d.mute = body.mute;
      if (typeof body.music === "boolean") d.music = body.music;
      if (typeof body.listen === "boolean") d.listen = body.listen; // "Listen for a cheer": the TV's microphone, loudness only
      if (["ok", "denied", "none", ""].includes(body.mic)) d.mic = body.mic; // what the TV found when it asked
      if (d.mic === "denied" || d.mic === "none") d.listen = false; // no microphone: the switch goes off for everyone
      d.at = (d.at || 0) + 1; // newest wins on phones, whichever way it arrives
      s.sound = d;
      return game({ ok: true, sound: d });
    }
    if (path === "/api/host/sleigh") return changed("sleigh", { big: body.big !== false, by: "host" }); // Santa's sleigh across the TV, now
    if (path === "/api/host/acts") { // switch activities on or off: {stickers|quest|tune|charades|cheer|zones: bool}
      const a = actsOf(s);
      ACTS.forEach((k) => { if (typeof body[k] === "boolean") a[k] = body[k]; });
      s.acts = a;
      // a question from a game that has just been switched off comes off the phones and the TV
      if (s.moment && GAME_ACT[s.moment.game] && !a[GAME_ACT[s.moment.game]]) { s.moment = null; s.answers = {}; }
      if (!a.quest) s.quest = null;
      return game({ ok: true, acts: a });
    }
    if (path === "/api/host/clap") { // sticker cheers from the tablet: same shared total
      if (!actsOf(s).cheer) return err(409, "Room Cheer is switched off.");
      s.cheers += Math.max(1, Math.min(50, body.n | 0)); s.rev++;
      return ok({ ok: true }, { cheer: true });
    }
    if (path === "/api/host/station") { // a sticker scanned at a station lights the tree and helps the team
      const t = body.team == null ? -1 : body.team | 0;
      s.spark.stations += Math.max(1, Math.min(5, body.n | 0 || 1));
      if (t >= 0 && t < s.teams.n) s.teams.score[t]++;
      return game();
    }
    if (path === "/api/host/bauble") { // give a guest a bauble by nickname (host's own judgement, e.g. photo hunt), or {all: true} one each
      if (body.all === true) { // {all: true, n: 1-10, newJoiners: bool}: n each for everyone now; newJoiners sets (or clears) n for later joins
        const n = Math.max(1, Math.min(10, body.n | 0 || 1)), all = Object.values(s.guests);
        all.forEach((x) => { x.baubles += n; });
        if (body.newJoiners !== undefined) s.joinGift = body.newJoiners ? n : 0;
        return game({ ok: true, given: all.length, n, joinGift: s.joinGift | 0 });
      }
      const want = String(body.nick || "").trim(), low = want.toLowerCase();
      const gid = s.nicks[want] || s.nicks[Object.keys(s.nicks).find((n) => n.toLowerCase() === low)];
      const g = s.guests[gid];
      if (!g) return err(404, "No one by that nickname");
      g.baubles++;
      return game({ ok: true, nick: g.nick, baubles: g.baubles });
    }
    if (path === "/api/host/tags") { // tablets share one sticker-roll map: {set: {EPC: n}}
      const set = body.set && typeof body.set === "object" ? body.set : {};
      for (const [epc, v] of Object.entries(set)) {
        const n = v | 0, e = String(epc).slice(0, 64);
        if (!/^[A-Fa-f0-9:-]{4,64}$/.test(e)) continue;
        if (n >= 1 && n <= 199) s.tags[e.toUpperCase()] = n; else delete s.tags[e.toUpperCase()];
      }
      if (Object.keys(s.tags).length > 2000) return err(409, "tag map full");
      return ok({ tags: s.tags });
    }
    if (path === "/api/host/zone") { // a tablet in a zone read sticker or card n
      const zone = String(body.zone || ""), n = body.n | 0;
      if (!ZONES.includes(zone)) return err(400, "zone");
      if (!actsOf(s).zones) return err(409, "The zones are switched off.");
      if (n < 1 || n > 199) return err(400, "number");
      const v = visit(s, n, zone, ownerOf(s, n));
      s.rev++;
      return ok(v, { event: ["zone", Object.assign({ rev: s.rev, n, zone, k: v.k, spirit: v.spirit }, gameState(s))] });
    }
    if (path === "/api/host/notice") { // a short host announcement on every phone and the TV
      if (body.clear) { s.notice = null; return game(); }
      const t = text(body.text, 160);
      if (!t) return err(400, "Write a short message");
      s.notice = { id: newId(), text: t, at: Date.now() };
      return game({ ok: true, notice: s.notice });
    }
    if (path === "/api/host/star") { // {} a fresh draw, {redraw:true} draw again without the last winner, {clear:true}
      if (body.clear) { s.star = null; s.starGid = null; s.starSkip = []; return game(); }
      if (!body.redraw) s.starSkip = [];
      else if (s.starGid && s.star && !s.star.chose) (s.starSkip = s.starSkip || []).push(s.starGid);
      const r = starDraw(s);
      if (r.status !== 200) return err(r.status, r.msg);
      return game({ ok: true, star: s.star });
    }
    if (path === "/api/host/sung") {
      const r = s.requests.find((x) => x.id === body.id);
      if (!r) return ok({ ok: true });
      r.sung = !r.sung;
      return changed("requests", { requests: s.requests });
    }
    if (path === "/api/host/notes") { s.notesOpen = !!body.open; return changed("messages", notesPayload(s), Object.assign({ ok: true }, notesPayload(s).notes)); }
    if (path === "/api/host/hide") {
      if (body.kind === "message") { s.messages = s.messages.filter((x) => x.id !== body.id); return changed("messages", notesPayload(s)); }
      if (body.kind === "bauble") { delete s.tree[body.spot | 0]; return game(); }
      if (body.kind === "review") { for (const [k, r] of Object.entries(s.reviews || {})) if (r.id === body.id) delete s.reviews[k]; return changed("glow", { glow: glowState(s) }); }
      s.requests = s.requests.filter((x) => x.id !== body.id);
      return changed("requests", { requests: s.requests });
    }
    if (path === "/api/host/door") { // switch the printed code on for a few minutes, or off; no minutes = just ask
      if (body.minutes !== undefined) s.door = (body.minutes | 0) > 0 ? Date.now() + Math.min(60, body.minutes | 0) * 60000 : 0;
      const b = { ok: true, left: Math.max(0, s.door - Date.now()) };
      return body.minutes !== undefined ? game(b) : ok(b);
    }
    if (path === "/api/host/wipe") return ok({ ok: true }, { wipe: true });
    if (path === "/api/host/archive/delete") return ok({ ok: true }, { wipe: true, all: true });
    if (path === "/api/host/afterglow") { // {end: true}: end the afterglow now (the room locks; the hosts keep the archive)
      if (body.end !== true) return err(400, "end: true");
      if (!(ctx.today > ctx.eventDay)) return err(409, "The Encore starts after the event day.");
      return ok({ ok: true }, { endAfterglow: true });
    }
    if (path === "/api/host/teams") {
      const t = s.teams;
      if (Array.isArray(body.names)) body.names.slice(0, 4).forEach((nm, i) => { const v = text(nm, 24); if (v) t.names[i] = v; });
      if (body.n != null) t.n = Math.max(2, Math.min(4, body.n | 0));
      if (Array.isArray(body.score)) body.score.slice(0, 4).forEach((v, i) => { t.score[i] = Math.max(0, Math.min(9999, v | 0)); });
      if (body.add && typeof body.add === "object") { const i = body.add.team | 0; if (i >= 0 && i < 4) t.score[i] = Math.max(0, Math.min(9999, t.score[i] + (body.add.points | 0))); }
      return game();
    }
    if (path === "/api/host/moment") {
      const g = GAMES[body.game] ? body.game : "poll";
      if (GAME_ACT[g] && !actsOf(s)[GAME_ACT[g]]) return err(409, GAMES[g] + " is switched off.");
      const options = Array.isArray(body.options) ? body.options.map((o) => text(o, 60)).filter(Boolean).slice(0, 6) : [];
      if (options.length < 2) return err(400, "Give at least two options");
      const answer = body.answer == null ? -1 : body.answer | 0;
      s.moment = {
        id: newId(), game: g, title: text(body.title, 60) || GAMES[g], prompt: text(body.prompt, 120) || "Which one is it?",
        options, answer: answer >= 0 && answer < options.length ? answer : -1, open: true, reveal: null, answered: 0, at: Date.now(),
      };
      s.answers = {};
      return game({ ok: true, id: s.moment.id });
    }
    if (path === "/api/host/moment/close") {
      const mo = s.moment;
      if (!mo) return ok({ ok: true });
      if (body.answer != null) { const a = body.answer | 0; if (a >= 0 && a < mo.options.length) mo.answer = a; }
      mo.open = false; mo.reveal = mo.answer;
      const book = s.answers[mo.id] || {}, tally = mo.options.map(() => 0), tc = [0, 0, 0, 0], ta = [0, 0, 0, 0];
      for (const k in book) {
        const a = book[k]; tally[a.choice]++;
        if (a.team >= 0) { ta[a.team]++; if (a.choice === mo.answer) tc[a.team]++; }
        if (a.choice === mo.answer && mo.answer >= 0) {
          s.spark.answers++;
          if (a.gid && s.guests[a.gid] && body.award !== false) s.guests[a.gid].baubles++; // a right answer earns a bauble
        }
      }
      mo.tally = tally; mo.teamCorrect = tc; mo.teamAnswers = ta;
      if (body.award !== false && mo.answer >= 0) for (let i = 0; i < s.teams.n; i++) if (ta[i] && tc[i] * 2 > ta[i]) s.teams.score[i]++;
      return game();
    }
    if (path === "/api/host/moment/clear") { s.moment = null; s.answers = {}; return game(); }
    if (path === "/api/host/quest") {
      if (body.clear || !actsOf(s).quest) s.quest = null;
      else s.quest = {
        found: Math.max(0, Math.min(20, body.found | 0)), total: Math.max(1, Math.min(20, body.total | 0)),
        lines: Array.isArray(body.lines) ? body.lines.map((l) => text(l, 120)).slice(0, 20) : [],
      };
      return game();
    }
  }
  return err(404, "not found");
}
