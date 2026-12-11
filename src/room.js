/*
 * The live room: one per event. Holds state, streams changes to every phone and the TV
 * (Server-Sent Events), and forgets everything at midnight in EVENT_TZ.
 * Runs inside a Cloudflare Durable Object (worker/index.js) or in memory (server.js).
 *
 * storage: { get(key), put(key, value), deleteAll() }  (all may be async)
 */
import { handle, emptyState, publicState, dayKey, makeLimiter } from "./core.js";
import { safeEqual } from "./auth.js";

const SEC = {
  "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow, noarchive",
};
const te = new TextEncoder();
function json(status, body) {
  return new Response(JSON.stringify(body), { status, headers: Object.assign({ "Content-Type": "application/json", "Cache-Control": "no-store" }, SEC) });
}

export class Room {
  constructor(storage, env) {
    this.storage = storage;
    this.env = env || {};
    this.tz = this.env.EVENT_TZ || "UTC";
    this.allow = makeLimiter();
    this.clients = new Set();
    this.cheerTimer = null;
    this.saveTimer = null;
    this.pingTimer = null;
    this.s = emptyState(dayKey(this.tz));
  }
  async init() {
    const saved = await this.storage.get("state");
    const today = dayKey(this.tz);
    if (saved && saved.day === today) this.s = Object.assign(emptyState(today), saved);
    else if (saved) await this.storage.deleteAll();
  }
  /* keep: the host switches survive Wipe everything (a host setting, not guest data); midnight starts all on */
  async wipe(keep) {
    const acts = keep ? this.s.acts : null;
    await this.storage.deleteAll();
    this.s = emptyState(dayKey(this.tz));
    if (acts) { this.s.acts = acts; await this.storage.put("state", this.s); }
    this.send("reset", publicState(this.s));
  }
  async rollDay() { if (this.s.day !== dayKey(this.tz)) await this.wipe(); }
  save(soon) {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => { this.saveTimer = null; Promise.resolve(this.storage.put("state", this.s)).catch(() => {}); }, soon ? 0 : 2000);
  }
  send(type, data) {
    const chunk = te.encode("event: " + type + "\ndata: " + JSON.stringify(data) + "\n\n");
    for (const w of this.clients) w.write(chunk).catch(() => this.clients.delete(w));
  }
  stream() {
    const { readable, writable } = new TransformStream();
    const w = writable.getWriter();
    this.clients.add(w);
    w.write(te.encode("retry: 3000\nevent: state\ndata: " + JSON.stringify(publicState(this.s)) + "\n\n")).catch(() => this.clients.delete(w));
    if (!this.pingTimer) {
      this.pingTimer = setInterval(() => {
        const ping = te.encode(": ping\n\n");
        for (const c of this.clients) c.write(ping).catch(() => this.clients.delete(c));
        if (!this.clients.size) { clearInterval(this.pingTimer); this.pingTimer = null; }
      }, 20000);
    }
    return new Response(readable, { headers: Object.assign({ "Content-Type": "text/event-stream", "Cache-Control": "no-store", "X-Accel-Buffering": "no" }, SEC) });
  }

  /* Requests come only from src/edge.js, which sets X-Edge-* headers after checking cookies. */
  async fetch(request) {
    await this.rollDay();
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/api/events") return this.stream();
    let body = {};
    if (request.method === "POST") {
      const raw = await request.text();
      if (raw.length > 4096) return json(413, { error: "too big" });
      try { body = JSON.parse(raw || "{}"); } catch (e) { body = null; }
    }
    const key = request.headers.get("X-Host-Key") || "";
    const ctx = {
      ip: request.headers.get("X-Edge-IP") || "?",
      gid: request.headers.get("X-Edge-Guest") || "",
      internal: request.headers.get("X-Edge-Internal") === "1",
      host: !!this.env.HOST_KEY && safeEqual(key, String(this.env.HOST_KEY)),
      allow: this.allow,
      today: dayKey(this.tz), eventDay: String(this.env.EVENT_DAY || "2026-12-12"),
    };
    const r = handle(this.s, request.method, url.pathname, body, ctx);
    if (r.wipe) { await this.wipe(true); return json(200, { ok: true }); }
    if (r.event) { this.send(r.event[0], r.event[1]); this.save(true); }
    if (r.cheer) {
      this.save(false);
      if (!this.cheerTimer) this.cheerTimer = setTimeout(() => { this.cheerTimer = null; this.send("cheers", { rev: this.s.rev, cheers: this.s.cheers }); }, 250);
    }
    return json(r.status, r.body);
  }
}
