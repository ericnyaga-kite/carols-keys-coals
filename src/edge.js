/*
 * Front door, shared by the Cloudflare Worker and the Node server.
 * Checks who is asking, handles joining, then passes the request to the room (API) or the static files.
 *
 *   edge(request, env, { assets, room, ip })
 *     assets.fetch(Request) -> Response   static files from public/
 *     room.fetch(Request)   -> Response   the live room (src/room.js)
 */
import { photos } from "./photos.js";

/* Is the room locked (the afterglow is over)? Asked before guest gallery calls; remembered for 20 seconds. */
let lockSeen = { at: 0, v: false };
async function roomLocked(io, url) {
  if (Date.now() - lockSeen.at < 20000) return lockSeen.v;
  try { const r = await io.room.fetch(new Request(new URL("/api/lockst", url))); lockSeen = { at: Date.now(), v: r.ok && !!(await r.json()).locked }; } catch (e) { return false; }
  return lockSeen.v;
}
import { isPublicPath, normalisePasscode, safeEqual, secretOf, guestOf, gidCookie, gateCookie, hasGate, joinPath, checkJoin, printPath, verifyGid, signGid } from "./auth.js";

const SECURITY = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy": "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self'; script-src 'self'; connect-src 'self'; manifest-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
};
function withHeaders(res, extra) {
  const r = new Response(res.body, res);
  for (const [k, v] of Object.entries(Object.assign({}, SECURITY, extra || {}))) r.headers.set(k, v);
  return r;
}
function json(status, body, extra) {
  return new Response(JSON.stringify(body), { status, headers: Object.assign({ "Content-Type": "application/json", "Cache-Control": "no-store" }, SECURITY, extra || {}) });
}
function redirect(to, cookies) {
  const h = new Headers(Object.assign({ Location: to, "Cache-Control": "no-store" }, SECURITY));
  (cookies || []).forEach((c) => h.append("Set-Cookie", c));
  return new Response(null, { status: 302, headers: h });
}
/* Only failures are counted, so a whole family arriving on one home wifi is never slowed down:
   30 wrong passcodes or 20 wrong host keys a minute from one address, then a minute's pause. */
const fails = new Map();
function failCount(kind, ip) { const b = fails.get(kind + ip); return b && Date.now() - b.t < 60000 ? b.n : 0; }
function noteFail(kind, ip) {
  const t = Date.now(), k = kind + ip, b = fails.get(k);
  if (fails.size > 5000) fails.clear();
  if (!b || t - b.t > 60000) fails.set(k, { t, n: 1 }); else b.n++;
}

function manifest(startUrl) {
  return {
    name: "Carols, Keys & Coals", short_name: "Carols & Keys",
    description: "Programme, sing-along words and Light the Spark for the Christmas piano recital, 12 December 2026.",
    id: "/", start_url: startUrl, scope: "/", display: "standalone", orientation: "portrait",
    background_color: "#F6F5F1", theme_color: "#25583C",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
      { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}

export async function edge(request, env, io) {
  const url = new URL(request.url);
  const p = url.pathname;
  const secret = secretOf(env);
  const secure = url.protocol === "https:";
  const cookieHeader = request.headers.get("Cookie");
  const gid = await guestOf(cookieHeader, secret);
  const hostKey = request.headers.get("X-Host-Key") || "";
  const isHostReq = !!env.HOST_KEY && safeEqual(hostKey, String(env.HOST_KEY));

  async function join(ref) {
    const h = new Headers({ "Content-Type": "application/json", "X-Edge-Internal": "1", "X-Edge-IP": io.ip || "?" });
    const r = await io.room.fetch(new Request(new URL("/api/join", url), { method: "POST", headers: h, body: JSON.stringify({ ref, gid }) }));
    if (r.status === 403) return { closed: true };
    return r.ok ? r.json() : null;
  }

  /* scan to join: /j/<ref>/<token> */
  let m = p.match(/^\/j\/([a-z0-9]{2,10})\/([A-Za-z0-9_-]{3,30})$/);
  if (m) {
    const valid = m[1] === "print" ? safeEqual(p, await printPath(secret)) : await checkJoin(secret, m[1], m[2]);
    if (!valid) return redirect("/gate.html#expired");
    const j = await join(m[1]);
    if (!j) return redirect("/gate.html#busy");
    if (j.closed) return redirect("/gate.html#closed");
    // Already a guest and scanning a friend's code: that is Share the cheer. The phone reads the result on /#shared.
    if (j.existing && gid && m[1] !== "print" && m[1] !== "tv") {
      const h = new Headers({ "Content-Type": "application/json", "X-Edge-Internal": "1", "X-Edge-IP": io.ip || "?", "X-Edge-Guest": gid });
      try { await io.room.fetch(new Request(new URL("/api/share", url), { method: "POST", headers: h, body: JSON.stringify({ ref: m[1] }) })); } catch (e) {}
      return redirect("/#shared", [await gidCookie(secret, j.gid, secure)]);
    }
    return redirect(j.existing ? "/#now" : "/#welcome", [await gidCookie(secret, j.gid, secure)]);
  }
  /* installed app start: /r/<gid>.<sig> */
  m = p.match(/^\/r\/([A-Za-z0-9_.-]{20,40})$/);
  if (m) {
    const g = await verifyGid(secret, m[1]);
    return g ? redirect("/#now", [await gidCookie(secret, g, secure)]) : redirect("/gate.html");
  }

  if (p === "/api/login") {
    if (request.method !== "POST") return json(405, { error: "method" });
    if (failCount("pass", io.ip || "?") >= 30) return json(429, { error: "slow down" });
    let body = null; try { body = await request.json(); } catch (e) {}
    const given = normalisePasscode(body && body.passcode);
    if (!env.PASSCODE || !safeEqual(given, normalisePasscode(env.PASSCODE))) { noteFail("pass", io.ip || "?"); return json(403, { error: "passcode" }); }
    // "Host sign in" on the gate: a wrong host key is an error, never a quiet guest join.
    if (body && body.as === "host") {
      if (!env.HOST_KEY || !safeEqual(String(body.host || ""), String(env.HOST_KEY))) {
        if (failCount("host", io.ip || "?") >= 20) return json(429, { error: "slow down" });
        noteFail("host", io.ip || "?"); return json(403, { error: "host key" });
      }
    }
    // Host devices (the TV, the host's phone) get a gate pass but are not counted as guests.
    if (body && body.host && !(env.HOST_KEY && safeEqual(String(body.host), String(env.HOST_KEY)))) noteFail("host", io.ip || "?");
    if (body && body.host && env.HOST_KEY && safeEqual(String(body.host), String(env.HOST_KEY))) {
      return json(200, { ok: true, host: true }, { "Set-Cookie": await gateCookie(secret, secure) });
    }
    const j = await join("link");
    if (!j) return json(429, { error: "slow down" });
    return json(200, { ok: true }, { "Set-Cookie": await gidCookie(secret, j.gid, secure) });
  }

  if (hostKey && !isHostReq) { // a wrong host key: count it, and pause guessing
    if (failCount("host", io.ip || "?") >= 20) return json(429, { error: "slow down" });
    noteFail("host", io.ip || "?");
  }
  const allowed = !!gid || isHostReq || (await hasGate(cookieHeader, secret)) || !env.PASSCODE;
  if (!allowed && !isPublicPath(p)) {
    if (p.startsWith("/api/") || p === "/sw.js") return json(401, { error: "passcode" });
    const gate = await io.assets.fetch(new Request(new URL("/gate.html", url), { method: "GET" }));
    return withHeaders(gate, { "Cache-Control": "no-store" });
  }

  if (p === "/manifest.webmanifest") {
    const start = gid ? "/r/" + (await signGid(secret, gid)) : "/";
    return new Response(JSON.stringify(manifest(start)), { headers: Object.assign({ "Content-Type": "application/manifest+json", "Cache-Control": "no-store" }, SECURITY) });
  }
  if (p === "/api/printlink") {
    if (!isHostReq) return json(403, { error: "host key" });
    return json(200, { url: url.origin + (await printPath(secret)) });
  }
  if (p === "/api/qr") {
    // this phone's own rotating join link; a host device that has not joined gets one that credits nobody
    const ref = gid || (isHostReq ? "tv" : "");
    if (!ref) return json(403, { error: "join first" });
    const j = await joinPath(secret, ref);
    return json(200, { url: url.origin + j.path, expires: j.expires, now: Date.now() });
  }
  if (p === "/api/photos" || p === "/api/photos.zip" || p.startsWith("/api/photos/") || p.startsWith("/api/host/photos/")) {
    let nick = "", perf = -1;
    // Once the afterglow has ended the room is locked: the gallery is for the hosts only (their archive).
    if (!isHostReq && p !== "/api/photos.zip" && (await roomLocked(io, url))) return json(410, { error: "The afterglow has ended. Thank you for coming!", locked: true });
    const upload = gid && request.method === "POST" && p === "/api/photos";
    if (upload) { // the uploader's festive nickname, and who was on when it was taken (event day only), from the room
      try {
        const r = await io.room.fetch(new Request(new URL("/api/me", url), { headers: { "X-Edge-Guest": gid, "X-Edge-IP": io.ip || "?" } }));
        if (r.ok) { const j = await r.json(); nick = (j.me || j).nick || ""; perf = typeof j.perf === "number" ? j.perf : -1; }
      } catch (e) {}
    }
    const r = await photos(request, env, io, { gid, host: isHostReq, hostDevice: !gid && (await hasGate(cookieHeader, secret)), secret, nick, perf });
    if (upload && r.status === 200) { // adding a photo in the afterglow earns a bauble, once a day
      try { await io.room.fetch(new Request(new URL("/api/glow/photo", url), { method: "POST", body: "{}", headers: { "Content-Type": "application/json", "X-Edge-Guest": gid, "X-Edge-IP": io.ip || "?", "X-Edge-Internal": "1" } })); } catch (e) {}
    }
    return withHeaders(r);
  }
  if (p.startsWith("/api/")) {
    const h = new Headers(request.headers);
    h.delete("X-Edge-Internal"); h.set("X-Edge-IP", io.ip || "?"); h.set("X-Edge-Guest", gid || "");
    return io.room.fetch(new Request(request, { headers: h }));
  }

  const res = await io.assets.fetch(request);
  const extra = { "Cache-Control": "no-cache" };
  if (p === "/sw.js") extra["Service-Worker-Allowed"] = "/";
  return withHeaders(res, extra);
}
