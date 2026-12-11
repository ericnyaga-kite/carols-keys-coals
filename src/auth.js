/* Access, device identity and join tokens (Web Crypto only; shared by the Worker and the Node server).
 *
 *   ckg cookie   "<gid>.<sig>"  this phone's identity, made when it joins (QR or passcode)
 *   ckc cookie   gate pass for host devices (TV, host phone) that log in with the passcode
 *   /j/<ref>/<win>-<sig>        rotating join link; <ref> is the inviting phone's gid or "tv"
 *   /j/print/<sig>              the printed code; the room accepts new phones only while the host has it on
 *   /r/<gid>.<sig>              resume link used as the installed app's start_url (iOS keeps
 *                               home-screen apps in a separate cookie jar)
 */
const enc = new TextEncoder();
export const JOIN_WINDOW_MS = 45000;
export const PUBLIC_PATHS = new Set(["/gate", "/gate.html", "/gate.js", "/styles.css", "/robots.txt", "/api/login"]);
export function isPublicPath(p) { return PUBLIC_PATHS.has(p) || p.startsWith("/icons/") || p.startsWith("/art/") || p.startsWith("/j/") || p.startsWith("/r/"); }

async function hmac(key, msg) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(msg)));
  let s = ""; for (const b of sig) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
export function normalisePasscode(v) { return String(v || "").trim().toLowerCase().replace(/\s+/g, " "); }
export function secretOf(env) { return String(env.SECRET || "") + "|" + normalisePasscode(env.PASSCODE) + "|" + String(env.HOST_KEY || ""); }
export function cookie(header, name) {
  const m = (header || "").match(new RegExp("(?:^|;\\s*)" + name + "=([A-Za-z0-9_.-]+)"));
  return m ? m[1] : "";
}
function setCookie(name, value, secure, maxAge) {
  return name + "=" + value + "; Path=/; Max-Age=" + (maxAge || 259200) + "; HttpOnly; SameSite=Lax" + (secure ? "; Secure" : "");
}

/* gate pass for host devices */
export async function gateToken(secret) { return (await hmac(secret, "ckc-gate-v2")).slice(0, 32); }
export async function gateCookie(secret, secure) { return setCookie("ckc", await gateToken(secret), secure); }
export async function hasGate(cookieHeader, secret) { return safeEqual(cookie(cookieHeader, "ckc"), await gateToken(secret)); }

/* device identity */
export async function signGid(secret, gid) { return gid + "." + (await hmac(secret, "g:" + gid)).slice(0, 16); }
export async function verifyGid(secret, signed) {
  const m = /^([a-f0-9]{10})\.([A-Za-z0-9_-]{16})$/.exec(signed || "");
  if (!m) return "";
  return safeEqual(signed, await signGid(secret, m[1])) ? m[1] : "";
}
export async function gidCookie(secret, gid, secure) { return setCookie("ckg", await signGid(secret, gid), secure); }
export async function guestOf(cookieHeader, secret) { return verifyGid(secret, cookie(cookieHeader, "ckg")); }

/* The printed code: one fixed link that only works while the host has it switched on (see core.js). */
export async function printPath(secret) { return "/j/print/" + (await hmac(secret, "ckc-print")).slice(0, 16); }

/* rotating join tokens */
function win(now) { return Math.floor((now || Date.now()) / JOIN_WINDOW_MS); }
export async function joinPath(secret, ref, now) {
  const w = win(now);
  return { path: "/j/" + ref + "/" + w.toString(36) + "-" + (await hmac(secret, "j:" + ref + ":" + w)).slice(0, 12), expires: (w + 1) * JOIN_WINDOW_MS };
}
export async function checkJoin(secret, ref, tok, now) {
  const m = /^([a-z0-9]{1,12})-([A-Za-z0-9_-]{12})$/.exec(tok || "");
  if (!m || !/^([a-f0-9]{10}|tv)$/.test(ref)) return false;
  const w = parseInt(m[1], 36), cur = win(now);
  if (!(w <= cur && w >= cur - 2)) return false; // this window or the two before: about 90 to 135 seconds
  return safeEqual(m[2], (await hmac(secret, "j:" + ref + ":" + w)).slice(0, 12));
}
