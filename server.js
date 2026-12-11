#!/usr/bin/env node
/*
 * Local server for testing (or a home-network fallback on the day).
 * Same front door and room as the Cloudflare Worker, zero dependencies, Node 20+.
 * Everything is kept in memory only and wiped at midnight in EVENT_TZ or when the server stops.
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

const DIR = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(DIR, "public");
const PORT = parseInt(process.env.PORT || "8080", 10);
const env = {
  PASSCODE: process.env.PASSCODE || "",
  HOST_KEY: process.env.HOST_KEY || randomBytes(8).toString("hex"),
  SECRET: process.env.SECRET || randomBytes(16).toString("hex"),
  EVENT_TZ: process.env.EVENT_TZ || Intl.DateTimeFormat().resolvedOptions().timeZone,
};

const mem = new Map();
const room = new Room({ get: (k) => mem.get(k), put: (k, v) => { mem.set(k, v); }, deleteAll: () => mem.clear() }, env);
await room.init();
setInterval(() => room.rollDay(), 60000).unref();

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
    if (req.method !== "GET" && req.method !== "HEAD") {
      const chunks = []; let size = 0;
      for await (const c of req) { size += c.length; if (size > 8192) { res.writeHead(413).end(); return; } chunks.push(c); }
      body = Buffer.concat(chunks);
    }
    const request = new Request(url, { method: req.method, headers: req.headers, body });
    const response = await edge(request, env, { assets, room, ip: req.socket.remoteAddress || "?" });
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
