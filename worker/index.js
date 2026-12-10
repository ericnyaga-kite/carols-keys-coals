/*
 * Cloudflare Worker + one Durable Object for Carols, Keys & Coals.
 * - Every request goes through the Worker first, so the family passcode guards the page and the API.
 * - Live data lives in one Durable Object. It is written to the object's own storage so a restart
 *   does not lose the afternoon, and an alarm deletes all of it at midnight (EVENT_TZ) after the day.
 */
import { DurableObject } from "cloudflare:workers";
import { handle, emptyState, publicState, dayKey, msToMidnight, makeLimiter } from "../src/core.js";
import { isPublicPath, isGuest, loginCookie, normalisePasscode, safeEqual } from "../src/auth.js";

const SECURITY = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Content-Security-Policy": "default-src 'self'; img-src 'self' data: blob:; style-src 'self'; script-src 'self'; connect-src 'self'; manifest-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
};
function withHeaders(res, extra) {
  const r = new Response(res.body, res);
  for (const [k, v] of Object.entries(Object.assign({}, SECURITY, extra || {}))) r.headers.set(k, v);
  return r;
}
function json(status, body, extra) {
  return new Response(JSON.stringify(body), { status, headers: Object.assign({ "Content-Type": "application/json", "Cache-Control": "no-store" }, SECURITY, extra || {}) });
}

const loginLimiter = makeLimiter();

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const p = url.pathname;
    const ip = request.headers.get("CF-Connecting-IP") || "?";

    if (p === "/api/login") {
      if (request.method !== "POST") return json(405, { error: "method" });
      if (!loginLimiter(ip, 1, 60)) return json(429, { error: "slow down" });
      let body = null; try { body = await request.json(); } catch (e) {}
      const given = normalisePasscode(body && body.passcode);
      if (!env.PASSCODE || !safeEqual(given, normalisePasscode(env.PASSCODE))) return json(403, { error: "passcode" });
      return json(200, { ok: true }, { "Set-Cookie": await loginCookie(normalisePasscode(env.PASSCODE), true) });
    }

    const guest = await isGuest(request.headers.get("Cookie"), env.PASSCODE ? normalisePasscode(env.PASSCODE) : "");
    if (!guest && !isPublicPath(p)) {
      if (p.startsWith("/api/") || p === "/sw.js") return json(401, { error: "passcode" });
      const gate = await env.ASSETS.fetch(new Request(new URL("/gate", url), request));
      return withHeaders(gate, { "Cache-Control": "no-store" });
    }

    if (p.startsWith("/api/")) {
      const stub = env.RECITAL.get(env.RECITAL.idFromName("recital-2026"));
      const h = new Headers(request.headers);
      h.set("X-Client-IP", ip);
      return stub.fetch(new Request(request, { headers: h }));
    }

    const res = await env.ASSETS.fetch(request);
    const extra = { "Cache-Control": "no-cache" };
    if (p === "/sw.js") extra["Service-Worker-Allowed"] = "/";
    return withHeaders(res, extra);
  },
};

export class Recital extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.env = env;
    this.tz = env.EVENT_TZ || "UTC";
    this.allow = makeLimiter();
    this.clients = new Set();
    this.clapTimer = null;
    this.saveTimer = null;
    this.pingTimer = null;
    ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get("state");
      const today = dayKey(this.tz);
      this.s = saved && saved.day === today ? saved : emptyState(today);
      if (saved && saved.day !== today) await ctx.storage.deleteAll();
      await this.armAlarm();
    });
  }

  async armAlarm() {
    const cur = await this.ctx.storage.getAlarm();
    if (!cur) await this.ctx.storage.setAlarm(Date.now() + msToMidnight(this.tz));
  }

  // Midnight: forget everything.
  async alarm() {
    await this.ctx.storage.deleteAll();
    this.s = emptyState(dayKey(this.tz));
    this.send("reset", publicState(this.s));
  }

  save(soon) {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => { this.saveTimer = null; this.ctx.storage.put("state", this.s); }, soon ? 0 : 2000);
  }

  send(type, data) {
    const chunk = new TextEncoder().encode("event: " + type + "\ndata: " + JSON.stringify(data) + "\n\n");
    for (const w of this.clients) w.write(chunk).catch(() => this.clients.delete(w));
  }

  async rollDay() {
    const today = dayKey(this.tz);
    if (this.s.day !== today) {
      await this.ctx.storage.deleteAll();
      this.s = emptyState(today);
      this.send("reset", publicState(this.s));
    }
  }

  stream() {
    const { readable, writable } = new TransformStream();
    const w = writable.getWriter();
    this.clients.add(w);
    w.write(new TextEncoder().encode("retry: 3000\nevent: state\ndata: " + JSON.stringify(publicState(this.s)) + "\n\n")).catch(() => this.clients.delete(w));
    if (!this.pingTimer) {
      this.pingTimer = setInterval(() => {
        const ping = new TextEncoder().encode(": ping\n\n");
        for (const c of this.clients) c.write(ping).catch(() => this.clients.delete(c));
        if (!this.clients.size) { clearInterval(this.pingTimer); this.pingTimer = null; }
      }, 20000);
    }
    return new Response(readable, { headers: Object.assign({ "Content-Type": "text/event-stream", "Cache-Control": "no-store", "X-Accel-Buffering": "no" }, SECURITY) });
  }

  async fetch(request) {
    await this.rollDay();
    await this.armAlarm();
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/api/events") return this.stream();

    let body = {};
    if (request.method === "POST") {
      const raw = await request.text();
      if (raw.length > 4096) return json(413, { error: "too big" });
      try { body = JSON.parse(raw || "{}"); } catch (e) { body = null; }
    }
    const key = request.headers.get("X-Host-Key") || "";
    const host = !!this.env.HOST_KEY && safeEqual(key, this.env.HOST_KEY);
    const r = handle(this.s, request.method, url.pathname, body, { ip: request.headers.get("X-Client-IP") || "?", host, allow: this.allow });

    if (r.wipe) { await this.alarm(); return json(200, { ok: true }); }
    if (r.event) { this.send(r.event[0], r.event[1]); this.save(true); }
    if (r.clap) {
      this.save(false);
      if (!this.clapTimer) this.clapTimer = setTimeout(() => { this.clapTimer = null; this.send("claps", { rev: this.s.rev, claps: this.s.claps }); }, 250);
    }
    return json(r.status, r.body);
  }
}
