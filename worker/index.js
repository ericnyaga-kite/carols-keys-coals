/*
 * Cloudflare Worker + one Durable Object for Carols, Keys & Coals.
 * All logic is shared with the Node server: src/edge.js (front door) and src/room.js (live room).
 * The room's state is saved in the Durable Object's storage; an alarm at midnight (EVENT_TZ) wipes it when the day
 * starts a new room (every night, except through the afterglow week).
 */
import { DurableObject } from "cloudflare:workers";
import { edge } from "../src/edge.js";
import { Room } from "../src/room.js";
import { msToMidnight } from "../src/core.js";
import { drivePump, driveOn } from "../src/drive.js";

export default {
  async fetch(request, env) {
    const stub = env.RECITAL.get(env.RECITAL.idFromName("recital-2026"));
    return edge(request, env, { assets: env.ASSETS, room: stub, photos: r2(env.PHOTOS), ip: request.headers.get("CF-Connecting-IP") || "?" });
  },
  /* every 10 minutes (wrangler.toml [triggers]): carry on copying approved photos to the organiser's Drive */
  async scheduled(event, env, ctx) {
    if (driveOn(env)) ctx.waitUntil(drivePump(env, r2(env.PHOTOS)).catch(() => {}));
  },
};

/* the photo gallery's private storage: an R2 bucket bound as PHOTOS (see DEPLOY.md); missing binding = photos off */
function r2(b) {
  if (!b) return null;
  const meta = (o) => Object.assign({}, o.customMetadata || {});
  return {
    async put(key, body, o) {
      if (body && typeof body.pipeTo === "function" && o.size && typeof FixedLengthStream !== "undefined") { const f = new FixedLengthStream(o.size); body.pipeTo(f.writable).catch(() => {}); body = f.readable; }
      await b.put(key, body, { httpMetadata: { contentType: o.type }, customMetadata: o.meta || {} });
    },
    async get(key, headOnly, range) {
      const o = headOnly ? await b.head(key) : await b.get(key, range ? { range: { offset: range[0], length: range[1] - range[0] + 1 } } : undefined);
      return o ? { body: headOnly ? null : o.body, type: o.httpMetadata && o.httpMetadata.contentType, size: o.size, meta: meta(o) } : null;
    },
    async list(prefix) {
      const out = []; let cursor;
      do { const r = await b.list({ prefix, cursor, include: ["customMetadata", "httpMetadata"] }); r.objects.forEach((o) => out.push({ key: o.key, size: o.size, type: o.httpMetadata && o.httpMetadata.contentType, meta: meta(o) })); cursor = r.truncated ? r.cursor : null; } while (cursor);
      return out;
    },
    delete(key) { return b.delete(key); },
  };
}

export class Recital extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.room = new Room(ctx.storage, env);
    ctx.blockConcurrencyWhile(async () => { await this.room.init(); await this.arm(); });
  }
  async arm() { if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + msToMidnight(this.room.tz)); }
  async alarm() { await this.room.rollDay(); } // midnight: a new day wipes, except inside the afterglow week
  async fetch(request) { await this.arm(); return this.room.fetch(request); }
}
