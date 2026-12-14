/*
 * A one-way copy of host-approved gallery photos to the event organiser's Google Drive folder, in a Workspace
 * shared drive. The app's own store (R2 / disk) stays the gallery: nothing is ever read back from Drive to show.
 *
 * Off unless the organiser sets both secrets on the Worker (never in the repo, never in [vars]):
 *   DRIVE_FOLDER  the id of the folder in the shared drive
 *   DRIVE_SA      the service account's JSON key; the service account is a Content manager of the shared drive
 * DRIVE_API (tests only) points the calls at a fake Drive.
 *
 * Kept in the photo store as drive.json:
 *   { sub: id of the "From the Carols app" folder, items: { <photo id>: { s, f, t, n, e, at } }, rm: [...], lease }
 *   s: "wait" (approved, to copy) | "ok" (copied; f = the Drive file id) | "fail" (e = why; tried again later) | "skip"
 * Idempotent: each Drive file carries appProperties.ckc = <photo id>; before uploading, the copier asks Drive for it,
 * so an upload whose answer was lost is found, never sent twice.
 * Never blocks a guest: uploads go to the store first; the copy happens later (a host's open page, or the cron).
 */
const enc = new TextEncoder();
const PER_RUN = 5, RUN_MS = 20000, LEASE_MS = 30000;
const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif", "image/gif": "gif" };

export function driveOn(env) { return !!(env && env.DRIVE_FOLDER && env.DRIVE_SA); }
const api = (env) => String(env.DRIVE_API || "https://www.googleapis.com").replace(/\/$/, "");

export async function driveState(store) {
  const o = await store.get("drive.json");
  let d = null; if (o) { try { d = JSON.parse(await new Response(o.body).text()); } catch (e) {} }
  d = d && typeof d === "object" ? d : {};
  d.items = d.items || {}; d.rm = d.rm || [];
  return d;
}
const saveState = (store, d) => store.put("drive.json", JSON.stringify(d), { type: "application/json", meta: {} });

/* may this photo go to Drive at all? a photo, not hidden or reported, and its guest didn't choose "here only" */
export function eligible(it, flags) {
  const id = it.key.slice(2);
  return it.meta.kind !== "video" && String(it.meta.drive || "") !== "0" && !(flags[id] && flags[id].hid);
}

/* the counts the hosts see */
export function driveSummary(env, d, items, flags, now) {
  const live = new Set(items.map((it) => it.key.slice(2)));
  const c = { on: driveOn(env), ok: 0, wait: 0, fail: 0, skip: 0, ready: 0, here: 0, last: d.last || 0, why: "", rm: d.rm.slice(-50).reverse() };
  for (const it of items) {
    const id = it.key.slice(2), st = d.items[id];
    if (!eligible(it, flags)) { if (it.meta.kind !== "video" && String(it.meta.drive || "") === "0") c.here++; continue; }
    if (!st) c.ready++; else if (st.s === "ok") c.ok++; else if (st.s === "wait") c.wait++; else if (st.s === "fail") { c.fail++; c.why = c.why || st.e || ""; } else if (st.s === "skip") c.skip++;
  }
  for (const id of Object.keys(d.items)) if (!live.has(id) && d.items[id].s !== "ok") delete d.items[id]; // forget photos that have gone
  c.nextTry = Object.values(d.items).filter((x) => x.s === "fail" || x.s === "wait").reduce((m, x) => Math.min(m, x.n || now), Infinity);
  if (c.nextTry === Infinity) c.nextTry = 0;
  return c;
}

/* ---- Google sign-in for the service account: a signed JWT exchanged for a one-hour token ---- */
let tokenCache = { k: "", v: "", exp: 0 };
const b64url = (buf) => { let s = ""; new Uint8Array(buf).forEach((b) => { s += String.fromCharCode(b); }); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
async function token(env) {
  const now = Date.now();
  if (tokenCache.k === env.DRIVE_SA && tokenCache.exp - 60000 > now) return tokenCache.v;
  let sa; try { sa = JSON.parse(env.DRIVE_SA); } catch (e) { throw Object.assign(new Error("The Drive key is not valid JSON."), { status: 401 }); }
  const pem = String(sa.private_key || "").replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const aud = sa.token_uri || "https://oauth2.googleapis.com/token", iat = Math.floor(now / 1000);
  const head = b64url(enc.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const body = b64url(enc.encode(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/drive", aud, iat, exp: iat + 3600 })));
  const sig = b64url(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, enc.encode(head + "." + body)));
  const r = await fetch(aud, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=" + encodeURIComponent("urn:ietf:params:oauth:grant-type:jwt-bearer") + "&assertion=" + head + "." + body + "." + sig });
  if (!r.ok) throw Object.assign(new Error("Google did not accept the Drive key."), { status: r.status === 400 ? 401 : r.status });
  const j = await r.json();
  tokenCache = { k: env.DRIVE_SA, v: j.access_token, exp: now + (j.expires_in || 3600) * 1000 };
  return j.access_token;
}

async function call(env, tok, method, path, body, headers) {
  const r = await fetch(api(env) + path, { method, headers: Object.assign({ Authorization: "Bearer " + tok }, headers || {}), body });
  if (!r.ok) {
    let reason = ""; try { const j = await r.json(); reason = (j.error && (j.error.errors && j.error.errors[0] && j.error.errors[0].reason || j.error.status || j.error.message)) || ""; } catch (e) {}
    throw Object.assign(new Error("drive " + r.status + " " + reason), { status: r.status, reason });
  }
  return r;
}
const ALL = "supportsAllDrives=true&includeItemsFromAllDrives=true&corpora=allDrives";
const q = (s) => encodeURIComponent(s);

/* the "From the Carols app" folder inside the organiser's folder, made once and found again by its mark */
async function subFolder(env, tok, d) {
  if (d.sub && d.subOf === env.DRIVE_FOLDER) return d.sub;
  const parent = String(env.DRIVE_FOLDER).replace(/'/g, "");
  const r = await call(env, tok, "GET", "/drive/v3/files?" + ALL + "&fields=files(id)&q=" + q("'" + parent + "' in parents and appProperties has { key='ckcfolder' and value='1' } and trashed=false"));
  const j = await r.json();
  let id = j.files && j.files[0] && j.files[0].id;
  if (!id) {
    const c = await call(env, tok, "POST", "/drive/v3/files?supportsAllDrives=true&fields=id", JSON.stringify({ name: "From the Carols app", mimeType: "application/vnd.google-apps.folder", parents: [parent], appProperties: { ckcfolder: "1" } }), { "Content-Type": "application/json" });
    id = (await c.json()).id;
  }
  d.sub = id; d.subOf = env.DRIVE_FOLDER;
  return id;
}

export function driveName(id, it, tz) {
  const at = new Date(+it.meta.at || Date.now());
  const md = new Intl.DateTimeFormat("en-GB", { timeZone: tz || "UTC", month: "2-digit", day: "2-digit" }).format(at).replace(/\D/g, "").replace(/^(\d\d)(\d\d)$/, "$2$1");
  return "ckc-" + md + "-" + id.split("-")[1].slice(0, 6) + "." + (EXT[it.type] || "jpg");
}

/* what a refusal means for the hosts, in plain words, and when to try again */
function explain(e, tries, env) {
  const s = e.status || 0, r = String(e.reason || ""), B = +(env && env.DRIVE_RETRY_MS) || 60000, RETRY_MAX = 15 * B; // DRIVE_RETRY_MS: tests only
  if (s === 429 || s >= 500 || /rateLimit|userRateLimit|backendError/i.test(r)) return { s: "wait", e: "Google asked us to slow down. Trying again shortly.", n: Math.min(RETRY_MAX, B * Math.pow(2, tries)) };
  if (/storageQuota|quotaExceeded/i.test(r)) return { s: "fail", e: "The Drive says it is full.", n: RETRY_MAX };
  if (s === 401 || s === 403) return { s: "fail", e: "The Drive refused the app (access removed or the key changed).", n: RETRY_MAX };
  if (s === 404) return { s: "fail", e: "The Drive folder was not found.", n: RETRY_MAX };
  return { s: "fail", e: "Couldn’t reach the Drive.", n: Math.min(RETRY_MAX, B * Math.pow(2, tries)) };
}

/* copy what is waiting, a few at a time; safe to call from several places at once (a lease, then idempotency) */
export async function drivePump(env, store, opts) {
  if (!driveOn(env) || !store) return { ran: 0 };
  const now = Date.now(), tz = env.EVENT_TZ || "UTC";
  const d = await driveState(store);
  if (d.lease && d.lease > now) return { ran: 0, busy: true };
  const due = Object.keys(d.items).filter((id) => (d.items[id].s === "wait" || d.items[id].s === "fail") && (d.items[id].n || 0) <= now);
  if (!due.length) return { ran: 0 };
  d.lease = now + LEASE_MS; await saveState(store, d);
  let ran = 0, tok = "";
  const started = Date.now(), per = (opts && opts.max) || PER_RUN;
  try {
    tok = await token(env);
    const sub = await subFolder(env, tok, d);
    for (const id of due) {
      if (ran >= per || Date.now() - started > RUN_MS) break;
      const st = d.items[id];
      const head = await store.get("p/" + id, true);
      if (!head) { delete d.items[id]; continue; }
      ran++;
      try {
        const name = driveName(id, Object.assign({ key: "p/" + id }, head), tz);
        /* already there? (an upload whose answer was lost) */
        const f = await call(env, tok, "GET", "/drive/v3/files?" + ALL + "&fields=files(id)&q=" + q("appProperties has { key='ckc' and value='" + id + "' } and trashed=false"));
        const found = ((await f.json()).files || [])[0];
        if (found) { d.items[id] = { s: "ok", f: found.id, at: Date.now(), name }; continue; }
        const o = await store.get("p/" + id);
        if (!o) { delete d.items[id]; continue; }
        const meta = { name, parents: [sub], appProperties: { ckc: id } };
        const s = await call(env, tok, "POST", "/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true", JSON.stringify(meta), { "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": head.type || "image/jpeg", "X-Upload-Content-Length": String(head.size || 0) });
        const loc = s.headers.get("Location");
        if (!loc) throw Object.assign(new Error("no upload address"), { status: 502 });
        const bytes = await new Response(o.body).arrayBuffer(); // photos are at most 16 MB; a fixed body is what Drive wants
        const u = await fetch(new URL(loc, api(env)).href, { method: "PUT", headers: { Authorization: "Bearer " + tok, "Content-Type": head.type || "image/jpeg" }, body: bytes });
        if (!u.ok) { let reason = ""; try { const j = await u.json(); reason = j.error && j.error.errors && j.error.errors[0] && j.error.errors[0].reason || ""; } catch (e) {} throw Object.assign(new Error("upload " + u.status), { status: u.status, reason }); }
        const j = await u.json();
        d.items[id] = { s: "ok", f: j.id, at: Date.now(), name };
        d.last = Date.now();
      } catch (e) {
        const t = (st.t || 0) + 1, x = explain(e, t, env);
        d.items[id] = { s: x.s, t, n: Date.now() + x.n, e: x.e };
        if (e.status === 401 || e.status === 403 || e.status === 404 || /storageQuota/i.test(e.reason || "")) { // the same answer for the rest: don't hammer
          for (const other of due) if (other !== id && d.items[other] && d.items[other].s !== "ok") d.items[other] = Object.assign({}, d.items[other], { s: "fail", n: Date.now() + x.n, e: x.e });
          break;
        }
      }
    }
  } catch (e) { // sign-in or folder failed: nothing was sent; say why on every waiting photo
    const x = explain(e, 1, env);
    for (const id of due) if (d.items[id] && d.items[id].s !== "ok") d.items[id] = Object.assign({}, d.items[id], { s: x.s === "wait" ? "wait" : "fail", n: now + x.n, e: x.e });
  }
  d.lease = 0;
  await saveState(store, d);
  return { ran };
}

/* a photo left the gallery (deleted) or was hidden: take our copy out of the Drive, and list it for the organiser */
export async function driveRemove(env, store, id, why) {
  const d = await driveState(store), st = d.items[id];
  if (!st) return;
  delete d.items[id];
  if (st.s === "ok" && st.f) {
    let gone = false;
    if (driveOn(env)) { try { const tok = await token(env); await call(env, tok, "DELETE", "/drive/v3/files/" + encodeURIComponent(st.f) + "?supportsAllDrives=true"); gone = true; } catch (e) { gone = e.status === 404; } }
    d.rm.push({ name: st.name || ("ckc-…-" + id.split("-")[1].slice(0, 6)), f: st.f, why, at: Date.now(), gone });
    if (d.rm.length > 500) d.rm = d.rm.slice(-500);
  }
  await saveState(store, d);
}

/* the hosts approve: every eligible photo not yet decided (or the ids given) waits to be copied */
export async function driveApprove(store, items, flags, ids, skip) {
  const d = await driveState(store), want = ids ? new Set(ids) : null; let n = 0;
  for (const it of items) {
    const id = it.key.slice(2);
    if (want && !want.has(id)) continue;
    if (skip) { if (!d.items[id] || d.items[id].s !== "ok") { d.items[id] = { s: "skip" }; n++; } continue; }
    if (!eligible(it, flags)) continue;
    if (d.items[id] && !want) continue; // "approve all" leaves every decided photo alone, kept-out ones included
    if (d.items[id] && d.items[id].s === "ok") continue;
    d.items[id] = { s: "wait", n: 0 }; n++;
  }
  await saveState(store, d);
  return n;
}
