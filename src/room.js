/*
 * The live room: one per event. Holds state, streams changes to every phone and the TV
 * (Server-Sent Events), and forgets everything at midnight in EVENT_TZ, except across the afterglow: from
 * EVENT_DAY through EVENT_AFTER_DAYS more days (7 by default) it is one room, wiped at the end of the last day.
 * AFTER_WIPE="nightly" keeps the old every-midnight wipe.
 * Runs inside a Cloudflare Durable Object (worker/index.js) or in memory (server.js).
 *
 * storage: { get(key), put(key, value), deleteAll() }  (all may be async)
 */
import { handle, emptyState, publicState, dayKey, addDays, makeLimiter } from "./core.js";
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
    this.clock = this.env.__clock || (() => new Date()); // tests pass a clock; real runs use the real one
    this.eventDay = String(this.env.EVENT_DAY || "2026-12-12");
    const n = parseInt(this.env.EVENT_AFTER_DAYS == null ? "7" : this.env.EVENT_AFTER_DAYS, 10);
    this.afterDays = Math.max(0, Math.min(30, isNaN(n) ? 7 : n));
    this.keepWeek = String(this.env.AFTER_WIPE || "end") !== "nightly";
    this.endedOn = null; // the host ended the afterglow early on this day
    this.s = this.fresh();
  }
  today() { return this.env.TEST_DAY || dayKey(this.tz, this.clock()); } // TEST_DAY: test servers only, never set live
  afterEnd() { const end = addDays(this.eventDay, this.afterDays); return this.endedOn && this.endedOn < end ? addDays(this.endedOn, -1) : end; }
  /* one key per room lifetime: the whole afterglow shares one, every other day has its own */
  period(d) { return this.keepWeek && d >= this.eventDay && d <= this.afterEnd() ? "glow:" + this.eventDay : d; }
  fresh() { const s = emptyState(this.today()); s.afterEnd = this.afterEnd(); s.afterKeep = this.keepWeek; return s; }
  async init() {
    this.endedOn = (await this.storage.get("ended")) || null;
    const saved = await this.storage.get("state");
    const today = this.today();
    if (saved && this.period(saved.day) === this.period(today)) { this.s = Object.assign(this.fresh(), saved); this.s.afterEnd = this.afterEnd(); this.s.afterKeep = this.keepWeek; }
    else if (saved) { await this.storage.deleteAll(); if (this.endedOn) await this.storage.put("ended", this.endedOn); }
  }
  /* keep: the host switches survive Wipe everything (a host setting, not guest data); midnight starts all on */
  async wipe(keep) {
    const acts = keep ? this.s.acts : null;
    await this.storage.deleteAll();
    if (this.endedOn) await this.storage.put("ended", this.endedOn);
    this.s = this.fresh();
    if (acts) { this.s.acts = acts; await this.storage.put("state", this.s); }
    this.send("reset", publicState(this.s));
  }
  async rollDay() { if (this.period(this.s.day) !== this.period(this.today())) await this.wipe(); }
  /* the host ends the afterglow now: everything is cleared and phones show the thank-you */
  async endAfterglow() { this.endedOn = this.today(); await this.wipe(); }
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
      today: this.today(), eventDay: this.eventDay, afterEnd: this.afterEnd(),
    };
    const r = handle(this.s, request.method, url.pathname, body, ctx);
    if (r.wipe) { await this.wipe(true); return json(200, { ok: true }); }
    if (r.endAfterglow) { await this.endAfterglow(); return json(200, { ok: true, afterEnd: this.afterEnd() }); }
    if (r.event) { this.send(r.event[0], r.event[1]); this.save(true); }
    if (r.cheer) {
      this.save(false);
      if (!this.cheerTimer) this.cheerTimer = setTimeout(() => { this.cheerTimer = null; this.send("cheers", { rev: this.s.rev, cheers: this.s.cheers }); }, 250);
    }
    return json(r.status, r.body);
  }
}
