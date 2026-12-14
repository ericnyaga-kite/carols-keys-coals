#!/usr/bin/env node
/*
 * Local server for testing (or a home-network fallback on the day).
 * Same front door and room as the Cloudflare Worker, zero dependencies, Node 20+.
 * The live room is kept in memory only and wiped at midnight in EVENT_TZ or when the server stops.
 * Gallery photos are kept on disk in PHOTO_DIR for PHOTO_DAYS days ("30"; "day" = until midnight; "0" = off).
 *
 *   PASSCODE="silent night" HOST_KEY=some-secret EVENT_TZ=Africa/Nairobi node server.js
 */
import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { edge } from "./src/edge.js";
import { Room } from "./src/room.js";
import { drivePump } from "./src/drive.js";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(DIR, "public");
const PORT = parseInt(process.env.PORT || "8080", 10);
const env = {
  PASSCODE: process.env.PASSCODE || "",
  HOST_KEY: process.env.HOST_KEY || randomBytes(8).toString("hex"),
  SECRET: process.env.SECRET || randomBytes(16).toString("hex"),
  EVENT_DAY: process.env.EVENT_DAY || "2026-12-12",
  EVENT_TZ: process.env.EVENT_TZ || Intl.DateTimeFormat().resolvedOptions().timeZone,
  PHOTO_DAYS: process.env.PHOTO_DAYS || "30",
  PHOTO_VIEW: process.env.PHOTO_VIEW || "guests",
  EVENT_AFTER_DAYS: process.env.EVENT_AFTER_DAYS || "7",
  AFTER_WIPE: process.env.AFTER_WIPE || "end",
  ARCHIVE_DAYS: process.env.ARCHIVE_DAYS || "30",
  TEST_DAY: process.env.TEST_DAY || "", // tests only: pretend the room's date is this day
  DRIVE_FOLDER: process.env.DRIVE_FOLDER || "", // the organiser's Drive folder (shared drive); with DRIVE_SA turns on the copy
  DRIVE_SA: process.env.DRIVE_SA || "",         // the service account's JSON key
  DRIVE_API: process.env.DRIVE_API || "",       // tests only: a fake Drive
  DRIVE_RETRY_MS: process.env.DRIVE_RETRY_MS || "", // tests only: a shorter wait before trying again
};

/* the photo gallery: files on disk (PHOTO_DIR, default ./.photos), kept across restarts and the midnight wipe */
const PHOTO_DIR = process.env.PHOTO_DIR || path.join(DIR, ".photos");
await fs.mkdir(PHOTO_DIR, { recursive: true });
const pfile = (key) => path.join(PHOTO_DIR, key.replace(/[^A-Za-z0-9._-]/g, "_"));
const photos = {
  async put(key, body, o) {
    const buf = body && typeof body.getReader === "function" ? Buffer.from(await new Response(body).arrayBuffer()) : Buffer.from(typeof body === "string" ? body : body || "");
    if (o.size && buf.length !== o.size) throw new Error("size");
    await fs.writeFile(pfile(key), buf);
    await fs.writeFile(pfile(key) + ".meta", JSON.stringify({ type: o.type, meta: o.meta || {}, size: buf.length }));
  },
  async get(key, headOnly, range) {
    try {
      const m = JSON.parse(await fs.readFile(pfile(key) + ".meta", "utf8"));
      return { body: headOnly ? null : Readable.toWeb((await import("node:fs")).createReadStream(pfile(key), range ? { start: range[0], end: range[1] } : undefined)), type: m.type, size: m.size, meta: m.meta };
    } catch (e) { return null; }
  },
  async list(prefix) {
    const p = pfile(prefix), out = [];
    for (const f of await fs.readdir(PHOTO_DIR)) {
      if (!f.endsWith(".meta") || !path.join(PHOTO_DIR, f).startsWith(p)) continue;
      try { const m = JSON.parse(await fs.readFile(path.join(PHOTO_DIR, f), "utf8")); out.push({ key: prefix + f.slice(path.basename(p).length, -5), size: m.size, type: m.type, meta: m.meta }); } catch (e) {}
    }
    return out;
  },
  async delete(key) { await fs.rm(pfile(key), { force: true }); await fs.rm(pfile(key) + ".meta", { force: true }); },
};

const mem = new Map();
const room = new Room({ get: (k) => mem.get(k), put: (k, v) => { mem.set(k, v); }, deleteAll: () => mem.clear() }, env);
await room.init();
setInterval(() => room.rollDay(), 60000).unref();
/* the copy to the organiser's Drive carries on with no host page open, like the Worker's cron */
setInterval(() => { drivePump(env, photos).catch((e) => console.error("drive", e.message)); }, parseInt(process.env.DRIVE_EVERY || "60000", 10)).unref();

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".txt": "text/plain; charset=utf-8",
};
const assets = {
  async fetch(req) {
    let rel = new URL(req.url).pathname;
    if (rel === "/") rel = "/index.html";
    const file = path.normalize(path.join(PUBLIC, rel));
    if (!file.startsWith(PUBLIC + path.sep)) return new Response("forbidden", { status: 403 });
    try {
      const buf = await fs.readFile(file);
      return new Response(req.method === "HEAD" ? null : buf, { headers: { "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream" } });
    } catch (e) { return new Response("not found", { status: 404, headers: { "Content-Type": "text/plain" } }); }
  },
};

const server = http.createServer(async (req, res) => {
  try {
    const proto = req.headers["x-forwarded-proto"] === "https" ? "https" : "http";
    const url = proto + "://" + (req.headers.host || "localhost") + req.url;
    let body;
    const upload = /^\/api\/photos(\/[a-z0-9-]+\/thumb)?(\?|$)/.test(req.url) && req.method === "POST";
    if (req.method !== "GET" && req.method !== "HEAD") {
      const chunks = []; let size = 0, cap = upload ? 96 * 1024 * 1024 : 8192;
      for await (const c of req) { size += c.length; if (size > cap) { res.writeHead(413).end(); return; } chunks.push(c); }
      body = Buffer.concat(chunks);
    }
    const request = new Request(url, { method: req.method, headers: req.headers, body });
    const response = await edge(request, env, { assets, room, photos, ip: req.socket.remoteAddress || "?" });
    const headers = {};
    response.headers.forEach((v, k) => { if (k !== "set-cookie") headers[k] = v; });
    const cookies = response.headers.getSetCookie ? response.headers.getSetCookie() : [];
    if (cookies.length) headers["set-cookie"] = cookies;
    res.writeHead(response.status, headers);
    if (!response.body) return res.end();
    const stream = Readable.fromWeb(response.body);
    req.on("close", () => stream.destroy());
    stream.on("error", () => res.end());
    stream.pipe(res);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.writeHead(400, { "Content-Type": "application/json" });
    res.end('{"error":"bad request"}');
  }
});
server.listen(PORT, () => {
  console.log("Carols, Keys & Coals is live on http://localhost:" + PORT + "  (time zone " + env.EVENT_TZ + ")");
  console.log("Passcode gate: " + (env.PASSCODE ? "on" : "OFF (set PASSCODE to turn it on)"));
  console.log("Host link (keep private): http://localhost:" + PORT + "/#host=" + env.HOST_KEY);
  console.log("TV (open in the TV browser): http://localhost:" + PORT + "/screen.html#code=" + encodeURIComponent(env.PASSCODE || "") + "&host=" + env.HOST_KEY);
});
