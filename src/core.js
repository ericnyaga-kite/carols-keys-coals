/*
 * Shared live logic for Carols, Keys & Coals.
 * Used by the Cloudflare Durable Object (worker/index.js) and the local Node server (server.js).
 * Pure JavaScript, no platform APIs except crypto.getRandomValues.
 */
export const PLAYERS = 7;          // keep in step with public/data.js
export const STAGES = PLAYERS + 1; // index PLAYERS = carol sing-along
const MAX_REQUESTS = 60;
const MAX_MESSAGES = 400;

export function dayKey(tz, date) {
  // YYYY-MM-DD in the event's time zone
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz || "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).format(date || new Date());
}

/* Milliseconds until the next midnight in tz (approximate to the minute, good enough for a wipe). */
export function msToMidnight(tz) {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: tz || "UTC", hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23" }).formatToParts(now);
  const g = (t) => +parts.find((p) => p.type === t).value;
  const secs = g("hour") * 3600 + g("minute") * 60 + g("second");
  return (86400 - secs) * 1000 + 5000;
}

export function firstName(v) {
  if (typeof v !== "string") return "";
  const w = v.normalize("NFC").trim().split(/\s+/)[0] || "";
  const clean = w.replace(/[^\p{L}\p{M}'’-]/gu, "").slice(0, 20);
  return clean ? clean.charAt(0).toLocaleUpperCase() + clean.slice(1) : "";
}
function text(v, max) {
  if (typeof v !== "string") return "";
  return v.normalize("NFC").replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
}
function newId() {
  const b = new Uint8Array(5); crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

export function emptyState(day) {
  return { day, now: -1, claps: Array(PLAYERS).fill(0), requests: [], messages: [], rev: 0 };
}
export function publicState(s) {
  return { rev: s.rev, now: s.now, claps: s.claps, requests: s.requests, messages: s.messages };
}

/* Per-IP limiter kept in memory. Limits are generous because a whole family on the home wifi shares one IP. */
export function makeLimiter() {
  const buckets = new Map();
  return function allow(ip, cost, perMin, kind) {
    ip = (kind || "") + "|" + ip;
    const t = Date.now();
    if (buckets.size > 5000) for (const [k, b] of buckets) if (t - b.t > 60000) buckets.delete(k);
    let b = buckets.get(ip);
    if (!b || t - b.t > 60000) { b = { t, used: 0 }; buckets.set(ip, b); }
    if (b.used + cost > perMin) return false;
    b.used += cost;
    return true;
  };
}

/*
 * Handle one API call against state s.
 * Returns { status, body, event?: [type, data], clap?: true, wipe?: true }.
 * ctx = { ip, host: boolean, allow }
 */
export function handle(s, method, path, body, ctx) {
  const ok = (b, extra) => Object.assign({ status: 200, body: b }, extra || {});
  const err = (status, msg) => ({ status, body: { error: msg } });
  const changed = (type, payload, b) => { s.rev++; return ok(b || { ok: true }, { event: [type, Object.assign({ rev: s.rev }, payload)] }); };

  if (method === "GET" && path === "/api/state") return ok(publicState(s));
  if (method !== "POST") return err(405, "method");
  if (!body || typeof body !== "object") return err(400, "bad json");

  if (path === "/api/host/check") return ctx.host ? ok({ ok: true }) : err(403, "host key");

  if (path === "/api/clap") {
    const pl = body.player | 0, n = Math.max(1, Math.min(30, body.n | 0));
    if (pl < 0 || pl >= PLAYERS) return err(400, "player");
    if (!ctx.allow(ctx.ip, n, 6000, "clap")) return err(429, "slow down");
    s.claps[pl] += n; s.rev++;
    return ok({ ok: true }, { clap: true });
  }

  if (path === "/api/request") {
    const title = text(body.title, 60), by = firstName(body.by);
    if (!title) return err(400, "Pick a carol");
    if (!ctx.allow(ctx.ip, 1, 120, "req")) return err(429, "Too many requests. Try again in a minute.");
    const same = s.requests.find((r) => !r.sung && r.title.toLowerCase() === title.toLowerCase());
    if (same) { same.votes++; return changed("requests", { requests: s.requests }, { ok: true, id: same.id, merged: true }); }
    if (s.requests.length >= MAX_REQUESTS) return err(409, "The wall is full");
    const r = { id: newId(), title, by, votes: 1, sung: false, at: Date.now() };
    s.requests.push(r);
    return changed("requests", { requests: s.requests }, { ok: true, id: r.id });
  }

  const m = path.match(/^\/api\/request\/([a-f0-9]{10})\/vote$/);
  if (m) {
    const r = s.requests.find((x) => x.id === m[1]);
    if (!r) return err(404, "gone");
    if (!ctx.allow(ctx.ip, 1, 300, "vote")) return err(429, "slow down");
    r.votes++;
    return changed("requests", { requests: s.requests });
  }

  if (path === "/api/message") {
    const to = body.to | 0, by = firstName(body.by), t = text(body.text, 280);
    if (to < 0 || to >= PLAYERS) return err(400, "Pick a player");
    if (!by) return err(400, "Add your first name");
    if (!t) return err(400, "Write a message");
    if (!ctx.allow(ctx.ip, 1, 120, "msg")) return err(429, "Too many messages. Try again in a minute.");
    if (s.messages.length >= MAX_MESSAGES) return err(409, "The book is full");
    const msg = { id: newId(), to, by, text: t, at: Date.now() };
    s.messages.push(msg);
    return changed("messages", { messages: s.messages }, { ok: true, id: msg.id });
  }

  if (path.startsWith("/api/host/")) {
    if (!ctx.host) { ctx.allow(ctx.ip, 10, 30, "host"); return err(403, "host key"); }
    if (path === "/api/host/now") {
      s.now = Math.max(-1, Math.min(STAGES - 1, body.now | 0));
      return changed("now", { now: s.now }, { ok: true, now: s.now });
    }
    if (path === "/api/host/sung") {
      const r = s.requests.find((x) => x.id === body.id);
      if (!r) return ok({ ok: true });
      r.sung = !r.sung;
      return changed("requests", { requests: s.requests });
    }
    if (path === "/api/host/hide") {
      if (body.kind === "message") { s.messages = s.messages.filter((x) => x.id !== body.id); return changed("messages", { messages: s.messages }); }
      s.requests = s.requests.filter((x) => x.id !== body.id);
      return changed("requests", { requests: s.requests });
    }
    if (path === "/api/host/wipe") return ok({ ok: true }, { wipe: true });
  }
  return err(404, "not found");
}
