#!/usr/bin/env node
/*
 * Local server for testing (or a home-network fallback on the day).
 * Same API and passcode gate as the Cloudflare Worker, zero dependencies, Node 20+.
 * Everything is kept in memory only and wiped at midnight in EVENT_TZ or when the server stops.
 *
 *   PASSCODE="silent night" HOST_KEY=some-secret EVENT_TZ=Africa/Nairobi node server.js
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { handle, emptyState, publicState, dayKey, makeLimiter } from "./src/core.js";
import { isPublicPath, isGuest, loginCookie, normalisePasscode, safeEqual } from "./src/auth.js";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(DIR, "public");
const PORT = parseInt(process.env.PORT || "8080", 10);
const HOST_KEY = process.env.HOST_KEY || randomBytes(6).toString("hex");
const PASSCODE = process.env.PASSCODE ? normalisePasscode(process.env.PASSCODE) : "";
const TZ = process.env.EVENT_TZ || Intl.DateTimeFormat().resolvedOptions().timeZone;

let s = emptyState(dayKey(TZ));
const allow = makeLimiter();
const loginAllow = makeLimiter();
const clients = new Set();

function broadcast(type, data) {
  const msg = "event: " + type + "\ndata: " + JSON.stringify(data) + "\n\n";
  for (const res of clients) { try { res.write(msg); } catch (e) { clients.delete(res); } }
}
setInterval(() => { if (s.day !== dayKey(TZ)) { s = emptyState(dayKey(TZ)); broadcast("reset", publicState(s)); } }, 60000).unref();
setInterval(() => { for (const res of clients) { try { res.write(": ping\n\n"); } catch (e) { clients.delete(res); } } }, 20000).unref();
let clapDirty = false;
setInterval(() => { if (clapDirty) { clapDirty = false; broadcast("claps", { rev: s.rev, claps: s.claps }); } }, 250).unref();

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml",
  ".png": "image/png", ".txt": "text/plain; charset=utf-8",
};
const SECURITY = {
  "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Content-Security-Policy": "default-src 'self'; img-src 'self' data: blob:; style-src 'self'; script-src 'self'; connect-src 'self'; manifest-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
};
function send(res, code, body, headers) {
  res.writeHead(code, Object.assign({ "Content-Type": "application/json", "Cache-Control": "no-store" }, SECURITY, headers || {}));
  res.end(typeof body === "string" ? body : JSON.stringify(body));
}
function readJson(req) {
  return new Promise((resolve) => {
    let size = 0; const chunks = [];
    req.on("data", (c) => { size += c.length; if (size > 4096) { req.destroy(); resolve(null); } else chunks.push(c); });
    req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); } catch (e) { resolve(null); } });
    req.on("error", () => resolve(null));
  });
}
function ipOf(req) { return req.socket.remoteAddress || "?"; }
function serveFile(req, res, rel, extra) {
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, "forbidden", { "Content-Type": "text/plain" });
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, "not found", { "Content-Type": "text/plain" });
    res.writeHead(200, Object.assign({ "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-cache" }, SECURITY, extra || {}));
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

const server = http.createServer((req, res) => {
  route(req, res).catch((e) => { console.error(e); try { send(res, 500, { error: "server" }); } catch (_) {} });
});
async function route(req, res) {
  let url, p;
  try { url = new URL(req.url, "http://x"); p = decodeURIComponent(url.pathname); } catch (e) { return send(res, 400, { error: "url" }); }
  const ip = ipOf(req);

  if (p === "/api/login") {
    if (req.method !== "POST") return send(res, 405, { error: "method" });
    if (!loginAllow(ip, 1, 60)) return send(res, 429, { error: "slow down" });
    const body = await readJson(req);
    if (!PASSCODE || !safeEqual(normalisePasscode(body && body.passcode), PASSCODE)) return send(res, 403, { error: "passcode" });
    const secure = req.headers["x-forwarded-proto"] === "https";
    return send(res, 200, { ok: true }, { "Set-Cookie": await loginCookie(PASSCODE, secure) });
  }

  if (!(await isGuest(req.headers.cookie, PASSCODE)) && !isPublicPath(p)) {
    if (p.startsWith("/api/") || p === "/sw.js") return send(res, 401, { error: "passcode" });
    return serveFile(req, res, "/gate.html", { "Cache-Control": "no-store" });
  }

  if (p === "/api/events" && req.method === "GET") {
    res.writeHead(200, Object.assign({ "Content-Type": "text/event-stream", "Cache-Control": "no-store", "Connection": "keep-alive" }, SECURITY));
    res.write("retry: 3000\nevent: state\ndata: " + JSON.stringify(publicState(s)) + "\n\n");
    clients.add(res);
    req.on("close", () => clients.delete(res));
    return;
  }
  if (p.startsWith("/api/")) {
    const body = req.method === "POST" ? await readJson(req) : {};
    const k = req.headers["x-host-key"];
    const r = handle(s, req.method, p, body, { ip, host: typeof k === "string" && safeEqual(k, HOST_KEY), allow });
    if (r.wipe) { s = emptyState(dayKey(TZ)); broadcast("reset", publicState(s)); return send(res, 200, { ok: true }); }
    if (r.event) broadcast(r.event[0], r.event[1]);
    if (r.clap) clapDirty = true;
    return send(res, r.status, r.body);
  }
  if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, { error: "method" });
  serveFile(req, res, p === "/" ? "/index.html" : p, p === "/sw.js" ? { "Service-Worker-Allowed": "/" } : null);
}

server.listen(PORT, () => {
  console.log("Carols, Keys & Coals is live on http://localhost:" + PORT + "  (time zone " + TZ + ")");
  console.log("Passcode gate: " + (PASSCODE ? "on" : "OFF (set PASSCODE to turn it on)"));
  console.log("Host link (keep private): http://localhost:" + PORT + "/#host=" + HOST_KEY);
});
