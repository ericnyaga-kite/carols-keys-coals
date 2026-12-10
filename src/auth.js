/* Family passcode gate, shared by the Worker and the Node server (Web Crypto only). */
const enc = new TextEncoder();
const COOKIE = "ckc";
export const PUBLIC_PATHS = new Set(["/gate", "/gate.html", "/gate.js", "/styles.css", "/robots.txt", "/manifest.webmanifest", "/api/login"]);
export function isPublicPath(p) { return PUBLIC_PATHS.has(p) || p.startsWith("/icons/"); }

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
export function guestToken(passcode) { return hmac(passcode, "ckc-guest-v1"); }
export function readCookie(header) {
  const m = (header || "").match(/(?:^|;\s*)ckc=([A-Za-z0-9_-]+)/);
  return m ? m[1] : "";
}
export async function isGuest(cookieHeader, passcode) {
  if (!passcode) return true; // no passcode set: gate is off (local testing)
  return safeEqual(readCookie(cookieHeader), await guestToken(passcode));
}
export function normalisePasscode(v) { return String(v || "").trim().toLowerCase().replace(/\s+/g, " "); }
export async function loginCookie(passcode, secure) {
  // Lasts three days, enough for the event; the passcode can be changed to lock everyone out.
  return COOKIE + "=" + (await guestToken(passcode)) + "; Path=/; Max-Age=259200; HttpOnly; SameSite=Lax" + (secure ? "; Secure" : "");
}
