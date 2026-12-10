/*
 * Cloudflare Worker + one Durable Object for Carols, Keys & Coals.
 * All logic is shared with the Node server: src/edge.js (front door) and src/room.js (live room).
 * The room's state is saved in the Durable Object's storage, and an alarm wipes it at midnight (EVENT_TZ).
 */
import { DurableObject } from "cloudflare:workers";
import { edge } from "../src/edge.js";
import { Room } from "../src/room.js";
import { msToMidnight } from "../src/core.js";

export default {
  async fetch(request, env) {
    const stub = env.RECITAL.get(env.RECITAL.idFromName("recital-2026"));
    return edge(request, env, { assets: env.ASSETS, room: stub, ip: request.headers.get("CF-Connecting-IP") || "?" });
  },
};

export class Recital extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.room = new Room(ctx.storage, env);
    ctx.blockConcurrencyWhile(async () => { await this.room.init(); await this.arm(); });
  }
  async arm() { if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + msToMidnight(this.room.tz)); }
  async alarm() { await this.room.wipe(); }
  async fetch(request) { await this.arm(); return this.room.fetch(request); }
}
