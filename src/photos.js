/*
 * Photos and videos: the family gallery, kept in the app's own private storage (Cloudflare R2 on the Worker,
 * a folder on disk for the Node server). Not part of the live room, so the midnight wipe and "Wipe everything"
 * leave it alone. Photos are deleted after PHOTO_DAYS days ("30" by default; "day" = at midnight like everything
 * else; "0" = no uploads, the camera saves to the guest's own phone only).
 *
 *   store = { put(key, body, {type, size, meta}), get(key, headOnly) -> {body, type, size, meta} | null,
 *             list(prefix) -> [{key, size, type, meta}], delete(key) }
 *
 * Routes (the edge has already checked the passcode / guest cookie):
 *   GET    /api/photos                 gallery list (everyone signed in, or only your own when hosts-only)
 *   GET    /api/photos/<id>[/thumb]    the file
 *   POST   /api/photos?kind=photo|video   raw body upload -> {id}
 *   POST   /api/photos/<id>/thumb      small preview from the uploader's phone
 *   DELETE /api/photos/<id>            the uploader, or a host
 *   POST   /api/host/photos/cfg {view: "guests"|"hosts"}
 *   POST   /api/host/photos/link       -> {url} a 10-minute link to download everything as one zip
 *   GET    /api/photos.zip?t=...       the zip (streamed, stored without compression)
 *   POST   /api/host/photos/tag {perf, ids?: [...], from?, to?}   tag photos with a performance (-1 clears);
 *                                     by id, or every photo taken between from and to (ms). Kept in tags.json.
 *   POST   /api/host/photos/deleteall  delete every photo and video now (the hosts' "Delete archive")
 *   POST   /api/photos/links {url, note}   "Add from a link": a link card (https only), shown once a host approves it.
 *                                     Nothing is fetched from the link, ever: the card shows the site name and the note.
 *   DELETE /api/photos/links/<id>      the person who added it, or a host
 *   POST   /api/host/photos/links {id, ok}   approve (ok: true) or remove (ok: false) a link card
 *   POST   /api/photos/<id>/report     anyone signed in: "this shouldn't be here". It is hidden from other guests at once
 *                                     and waits for the hosts (kept in flags.json).
 *   POST   /api/host/photos/hide {id, hide}   the hosts hide a photo from guests, or show it again (clears reports)
 *   POST   /api/photos/mylink          -> {url} a 10-minute link to download your own photos and videos as one zip
 *   GET    /api/host/photos/drive      the copy to the organiser's Drive: counts, why it failed, the removal list
 *   POST   /api/host/photos/drive {ids?, skip?}   approve photos for the Drive (every one waiting, or these), or keep them out
 *   POST   /api/host/photos/drive/run  copy a few now (the hosts' open page calls this while photos wait); see src/drive.js
 * An upload may send X-Drive: "1" (copy to the organiser's Drive once a host approves) or "0" (here only).
 * An upload may send X-Upload-Id (the phone's own id for that file): a retry after a lost answer gets the same
 * photo back instead of a second copy.
 * Each photo keeps its owner ("g:"+guest id) so a later "remove mine" can find it; the gallery shows nicknames only.
 */
import { zipStream } from "./zip.js";
import { driveOn, driveState, driveSummary, drivePump, driveRemove, driveApprove } from "./drive.js";

/* VIDEO_MAX stays under the Worker's 100 MB request limit (Free and Pro plans) */
const IMAGE_MAX = 16 * 1024 * 1024, VIDEO_MAX = 95 * 1024 * 1024, THUMB_MAX = 400 * 1024, PER_GUEST_DAY = 80, LINKS_PER_DAY = 20;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "image/gif"];
const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm", "video/3gpp", "video/x-m4v"];
const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif", "image/gif": "gif", "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm", "video/3gpp": "3gp", "video/x-m4v": "m4v" };
const enc = new TextEncoder();
let flagCache = { store: null, at: 0, v: "{}" };
const PERF_MAX = 7; // performance tags 0..PERF_MAX (the players, then the carol sing-along); keep in step with PLAYERS

async function hmac(key, msg) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(msg)))].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}
function newId() {
  const r = crypto.getRandomValues(new Uint8Array(6));
  return Date.now().toString(36) + "-" + [...r].map((b) => b.toString(36).padStart(2, "0")).join("").slice(0, 10);
}
/* "2026-12-12" in the event's time zone, for "day" retention */
function dayKey(tz, t) {
  const o = {};
  new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(t)).forEach((p) => { o[p.type] = p.value; });
  return o.year + "-" + o.month + "-" + o.day;
}
export function photoPolicy(env) {
  const raw = String(env.PHOTO_DAYS == null ? "30" : env.PHOTO_DAYS).trim().toLowerCase();
  if (raw === "day") return { mode: "day", days: 0, uploads: true };
  const d = Math.max(0, Math.min(365, parseInt(raw, 10) || 0));
  return { mode: d ? "days" : "off", days: d, uploads: d > 0 };
}
function expired(item, pol, tz, now) {
  const at = +item.meta.at || 0;
  if (pol.mode === "days") return now - at > pol.days * 86400000;
  if (pol.mode === "day") return dayKey(tz, at) !== dayKey(tz, now);
  return false;
}

export async function photos(request, env, io, who) {
  const url = new URL(request.url), p = url.pathname, method = request.method;
  const H = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: Object.assign({ "Content-Type": "application/json", "Cache-Control": "no-store" }, H) });
  const store = io.photos;
  if (!store) return json(503, { error: "Photos are not set up on this server." });
  const pol = photoPolicy(env), tz = env.EVENT_TZ || "UTC", now = Date.now();
  async function cfg0() { const c = await store.get("cfg.json"); if (!c) return { view: env.PHOTO_VIEW === "hosts" ? "hosts" : "guests" }; try { return JSON.parse(await new Response(c.body).text()); } catch (e) { return { view: "guests" }; } }
  async function items0() {
    const all = await store.list("p/"), live = [];
    for (const it of all) {
      if (expired(it, pol, tz, now)) { await store.delete(it.key); await store.delete("t/" + it.key.slice(2)); continue; }
      live.push(it);
    }
    return live.sort((a, b) => (+b.meta.at || 0) - (+a.meta.at || 0));
  }
  async function links0() {
    const all = await store.list("l/"), live = [];
    for (const it of all) { if (expired(it, pol, tz, now)) { await store.delete(it.key); continue; } live.push(it); }
    return live.sort((a, b) => (+a.meta.at || 0) - (+b.meta.at || 0));
  }
  if (p === "/api/photos.zip") {
    const [exp, sig] = String(url.searchParams.get("t") || "").split("."), mineOnly = url.searchParams.get("me") === "1";
    const owner = mineOnly ? (who.gid ? "g:" + who.gid : "") : "";
    if (!exp || +exp < now || (mineOnly && !owner) || sig !== (await hmac(who.secret, mineOnly ? "zipme:" + exp + ":" + owner : "zip:" + exp))) return json(403, { error: "This download link has expired. Ask for a new one." });
    const list = (await items0()).filter((it) => !mineOnly || it.meta.owner === owner);
    const files = list.map((it, i) => ({
      name: String(i + 1).padStart(3, "0") + "-" + String(it.meta.nick || "guest").replace(/[^A-Za-z0-9 _-]/g, "").replace(/\s+/g, "-") + "." + (EXT[it.type] || "bin"),
      date: new Date(+it.meta.at || now),
      open: async () => { const o = await store.get(it.key); return o ? o.body : null; },
    }));
    const ok = (await links0()).filter((l) => mineOnly ? l.meta.owner === owner : l.meta.ok === "1");
    if (ok.length) { // the approved links, as a list (the files they point to are not ours to copy)
      const txt = ok.map((l) => (l.meta.nick || "A guest") + ": " + l.meta.url + (l.meta.note ? "  (" + l.meta.note + ")" : "")).join("\r\n") + "\r\n";
      files.push({ name: "links.txt", date: new Date(now), open: async () => new Response(txt).body });
    }
    return new Response(zipStream(files), { headers: Object.assign({ "Content-Type": "application/zip", "Content-Disposition": 'attachment; filename="' + (mineOnly ? "my-carols-photos.zip" : "carols-keys-coals-photos.zip") + '"', "Cache-Control": "no-store" }, H) });
  }

  const me = who.gid ? "g:" + who.gid : who.host ? "host" : who.hostDevice ? "hostdevice" : "";
  if (!me) return json(403, { error: "join first" });

  const cfg = cfg0, items = items0;
  async function tags0() { const t = await store.get("tags.json"); if (!t) return {}; try { return JSON.parse(await new Response(t.body).text()) || {}; } catch (e) { return {}; } }
  const perfOf = (it, tags) => { const v = tags[it.key.slice(2)]; return v != null ? v : it.meta.perf != null && it.meta.perf !== "" ? +it.meta.perf : -1; };
  async function flags0() { // read once per few seconds per server, not once per thumbnail
    if (flagCache.store === store && now - flagCache.at < 5000) return JSON.parse(flagCache.v);
    const t = await store.get("flags.json"); let v = "{}";
    if (t) { try { v = JSON.stringify(JSON.parse(await new Response(t.body).text()) || {}); } catch (e) {} }
    flagCache = { store, at: now, v }; return JSON.parse(v);
  }
  const saveFlags = (f) => { flagCache = { store, at: now, v: JSON.stringify(f) }; return store.put("flags.json", JSON.stringify(f), { type: "application/json", meta: {} }); };
  /* hidden (reported, or hidden by a host): only the hosts and the person who added it still see it */
  const canSee = (it, c, f) => who.host || who.hostDevice || it.meta.owner === me || (c.view !== "hosts" && !(f && f[it.key.slice(2)] && f[it.key.slice(2)].hid));

  /* ---- host: who can see, and download everything ---- */
  if (p === "/api/host/photos/cfg") {
    if (!who.host) return json(403, { error: "host key" });
    let b = {}; try { b = await request.json(); } catch (e) {}
    const view = b.view === "hosts" ? "hosts" : "guests";
    await store.put("cfg.json", JSON.stringify({ view }), { type: "application/json", meta: {} });
    return json(200, { view });
  }
  if (p === "/api/host/photos/link") {
    if (!who.host) return json(403, { error: "host key" });
    const exp = now + 10 * 60000;
    return json(200, { url: "/api/photos.zip?t=" + exp + "." + (await hmac(who.secret, "zip:" + exp)) });
  }
  if (p === "/api/host/photos/tag") {
    if (!who.host) return json(403, { error: "host key" });
    let b = {}; try { b = await request.json(); } catch (e) {}
    const perf = Math.max(-1, Math.min(PERF_MAX, parseInt(b.perf, 10)));
    if (isNaN(perf)) return json(400, { error: "perf" });
    const list = await items(), tags = await tags0();
    const ids = Array.isArray(b.ids) ? new Set(b.ids.map(String)) : null, from = +b.from || 0, to = +b.to || 0;
    if (!ids && !(from && to && to >= from)) return json(400, { error: "Pick photos or a time range" });
    let n = 0;
    for (const it of list) {
      const id = it.key.slice(2), at = +it.meta.at || 0;
      if (ids ? !ids.has(id) : at < from || at > to) continue;
      if (perf < 0) tags[id] = -1; else tags[id] = perf;
      n++;
    }
    for (const id of Object.keys(tags)) if (!list.some((it) => it.key === "p/" + id)) delete tags[id]; // forget deleted photos
    await store.put("tags.json", JSON.stringify(tags), { type: "application/json", meta: {} });
    return json(200, { ok: true, tagged: n });
  }
  if (p === "/api/host/photos/hide") {
    if (!who.host) return json(403, { error: "host key" });
    let b = {}; try { b = await request.json(); } catch (e) {}
    const id = String(b.id || ""), o = /^[a-z0-9]+-[a-z0-9]+$/.test(id) ? await store.get("p/" + id, true) : null;
    if (!o) return json(404, { error: "This photo has gone." });
    const f = await flags0();
    if (b.hide) f[id] = Object.assign(f[id] || { rep: [] }, { hid: 1, host: 1, at: now }); else delete f[id]; // showing it again clears its reports
    await saveFlags(f);
    if (b.hide) await driveRemove(env, store, id, "hidden by a host");
    return json(200, { ok: true, hidden: !!b.hide });
  }
  /* ---- host: the one-way copy to the organiser's Drive (src/drive.js) ---- */
  if (p === "/api/host/photos/drive" || p === "/api/host/photos/drive/run") {
    if (!who.host) return json(403, { error: "host key" });
    if (method === "POST" && p === "/api/host/photos/drive") {
      if (!driveOn(env)) return json(409, { error: "The Drive copy is not set up." });
      let b = {}; try { b = await request.json(); } catch (e) {}
      const ids = Array.isArray(b.ids) ? b.ids.map(String).slice(0, 2000) : null;
      const n = await driveApprove(store, await items(), await flags0(), ids, !!b.skip);
      return json(200, Object.assign({ ok: true, changed: n }, driveSummary(env, await driveState(store), await items(), await flags0(), now)));
    }
    if (method === "POST") await drivePump(env, store);
    return json(200, driveSummary(env, await driveState(store), await items(), await flags0(), Date.now()));
  }
  if (p === "/api/photos/mylink" && method === "POST") {
    if (!who.gid) return json(403, { error: "join first" });
    const exp = now + 10 * 60000;
    return json(200, { url: "/api/photos.zip?me=1&t=" + exp + "." + (await hmac(who.secret, "zipme:" + exp + ":g:" + who.gid)) });
  }
  let rp = p.match(/^\/api\/photos\/([a-z0-9]+-[a-z0-9]+)\/report$/);
  if (rp && method === "POST") {
    if (!who.gid && !who.host) return json(403, { error: "join first" });
    const o = await store.get("p/" + rp[1], true); if (o) o.key = "p/" + rp[1];
    if (!o || !canSee(o, await cfg(), await flags0())) return json(404, { error: "This photo has gone." });
    if (o.meta.owner === me) return json(400, { error: "It’s yours: you can delete it instead." });
    const f = await flags0(), e = f[rp[1]] || { rep: [] };
    const today = Object.values(f).filter((x) => (x.rep || []).some((r) => r.by === me && now - r.at < 86400000)).length;
    if (!who.host && today >= 20 && !(e.rep || []).some((r) => r.by === me)) return json(429, { error: "Thank you. Please tell the hosts about the rest." });
    if (!(e.rep || []).some((r) => r.by === me)) (e.rep = e.rep || []).push({ by: me, at: now });
    e.hid = 1; f[rp[1]] = e; await saveFlags(f);
    await driveRemove(env, store, rp[1], "reported by a guest");
    return json(200, { ok: true, hidden: true });
  }
  if (p === "/api/host/photos/deleteall") {
    if (!who.host) return json(403, { error: "host key" });
    const all = (await store.list("p/")).concat(await store.list("t/"));
    for (const it of all) await store.delete(it.key);
    for (const l of await store.list("l/")) await store.delete(l.key);
    await store.delete("tags.json"); await store.delete("flags.json"); flagCache = { store: null, at: 0, v: "{}" };
    return json(200, { ok: true, deleted: all.filter((it) => it.key.startsWith("p/")).length });
  }
  if (p === "/api/host/photos/links") {
    if (!who.host) return json(403, { error: "host key" });
    let b = {}; try { b = await request.json(); } catch (e) {}
    const id = String(b.id || ""), o = /^[a-z0-9]+-[a-z0-9]+$/.test(id) ? await store.get("l/" + id, true) : null;
    if (!o) return json(404, { error: "That link has gone." });
    if (b.ok === false) { await store.delete("l/" + id); return json(200, { ok: true, removed: true }); }
    await store.put("l/" + id, "{}", { type: "application/json", meta: Object.assign({}, o.meta, { ok: "1" }) });
    return json(200, { ok: true });
  }
  if (p === "/api/photos/links" && method === "POST") {
    if (me === "hostdevice") return json(403, { error: "join first" });
    if (!pol.uploads) return json(403, { error: "Adding to the gallery is switched off." });
    let b = {}; try { b = await request.json(); } catch (e) {}
    const raw = String(b.url || "").trim(), note = String(b.note || "").replace(/\s+/g, " ").trim().slice(0, 80);
    let u = null; try { u = new URL(raw); } catch (e) {}
    if (!u || raw.length > 500 || u.protocol !== "https:" || u.username || u.password || !/\./.test(u.hostname)) return json(400, { error: "That doesn’t look like a web link. Copy the share link (it starts with https://) and paste it here." });
    const mine = (await links0()).filter((l) => l.meta.owner === me && now - (+l.meta.at || 0) < 86400000);
    if (!who.host && mine.length >= LINKS_PER_DAY) return json(429, { error: "That’s a lot of links! Ask the hosts if you have more." });
    if (mine.some((l) => l.meta.url === u.href)) return json(200, { id: mine.find((l) => l.meta.url === u.href).key.slice(2), again: true });
    const id = newId();
    await store.put("l/" + id, "{}", { type: "application/json", meta: { owner: me, nick: String(who.nick || (who.host ? "Hosts" : "")).slice(0, 40), at: String(now), url: u.href, site: u.hostname.replace(/^www\./, ""), note, ok: who.host ? "1" : "" } });
    return json(200, { id, ok: !!who.host });
  }
  let lm = p.match(/^\/api\/photos\/links\/([a-z0-9]+-[a-z0-9]+)$/);
  if (lm && method === "DELETE") {
    const o = await store.get("l/" + lm[1], true);
    if (!o) return json(404, { error: "That link has gone." });
    if (!who.host && o.meta.owner !== me) return json(403, { error: "Only the person who added it, or the hosts, can remove it." });
    await store.delete("l/" + lm[1]);
    return json(200, { ok: true });
  }
  if (p === "/api/photos" && method === "GET") {
    const c = await cfg(), list = await items(), tags = await tags0(), f = await flags0(), thumbs = new Set((await store.list("t/")).map((t) => t.key.slice(2)));
    const flag = (it) => f[it.key.slice(2)] || null, dv = who.host && driveOn(env) ? (await driveState(store)).items : null;
    return json(200, {
      view: c.view, days: pol.days, mode: pol.mode, uploads: pol.uploads, host: !!who.host, guest: !!who.gid, drive: driveOn(env),
      items: list.filter((it) => canSee(it, c, f)).map((it) => Object.assign({ id: it.key.slice(2), kind: it.meta.kind, nick: it.meta.nick || "", at: +it.meta.at || 0, mine: it.meta.owner === me, thumb: thumbs.has(it.key.slice(2)), size: it.size, type: it.type, perf: perfOf(it, tags) },
        flag(it) && flag(it).hid ? { hidden: true } : {}, who.host && flag(it) ? { reports: (flag(it).rep || []).length, byHost: !!flag(it).host } : {},
        dv ? { drive: dv[it.key.slice(2)] ? dv[it.key.slice(2)].s : it.meta.kind === "video" ? "" : String(it.meta.drive || "") === "0" ? "here" : "ready" } : {})),
      /* link cards: approved ones for everyone who can see the gallery; waiting ones for the hosts and the person who added them */
      links: (await links0()).filter((l) => (l.meta.ok === "1" && canSee(l, c)) || who.host || l.meta.owner === me)
        .map((l) => ({ id: l.key.slice(2), url: l.meta.url, site: l.meta.site || "", note: l.meta.note || "", nick: l.meta.nick || "", at: +l.meta.at || 0, ok: l.meta.ok === "1", mine: l.meta.owner === me })),
    });
  }
  if (p === "/api/photos" && method === "POST") {
    if (me === "hostdevice") return json(403, { error: "join first" });
    if (!pol.uploads) return json(403, { error: "Adding photos is switched off. Save them to your phone instead." });
    const kind = url.searchParams.get("kind") === "video" ? "video" : "photo";
    const type = String(request.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
    const size = parseInt(request.headers.get("Content-Length") || "0", 10);
    if (!(kind === "video" ? VIDEO_TYPES : IMAGE_TYPES).includes(type)) return json(415, { error: kind === "video" ? "That video format can’t be added." : "That picture format can’t be added." });
    const max = kind === "video" ? VIDEO_MAX : IMAGE_MAX;
    if (!size) return json(411, { error: "size" });
    if (size > max) return json(413, { error: kind === "video" ? "That video is over 95 MB. Trim it shorter on your phone and try again." : "That picture is too big." });
    const uid = String(request.headers.get("X-Upload-Id") || "").replace(/[^A-Za-z0-9-]/g, "").slice(0, 40);
    const mine = (await store.list("p/")).filter((it) => it.meta.owner === me && now - (+it.meta.at || 0) < 86400000);
    const same = uid && mine.find((it) => it.meta.uid === uid && +it.size === size);
    if (same) { try { await request.body.cancel(); } catch (e) {} return json(200, { id: same.key.slice(2), again: true }); } // a retry of one that already arrived
    if (!who.host && mine.length >= PER_GUEST_DAY) return json(429, { error: "That’s a lot of photos! Ask the hosts if you have more." });
    const id = newId();
    await store.put("p/" + id, request.body, { type, size, meta: { owner: me, nick: String(who.nick || (who.host ? "Hosts" : "")).slice(0, 40), at: String(now), kind, perf: String(who.perf >= 0 && who.perf <= PERF_MAX ? who.perf : -1), uid, drive: kind === "photo" && driveOn(env) ? (request.headers.get("X-Drive") === "1" ? "1" : "0") : "" } });
    return json(200, { id });
  }
  let m = p.match(/^\/api\/photos\/([a-z0-9]+-[a-z0-9]+)(\/thumb)?$/);
  if (!m) return json(404, { error: "not found" });
  const id = m[1], isThumb = !!m[2];
  const obj = await store.get("p/" + id, true); if (obj) obj.key = "p/" + id; // a head read has no key; canSee needs it
  if (!obj || expired(obj, pol, tz, now)) return json(404, { error: "This photo has gone." });
  const c = await cfg();
  if (method === "GET") {
    if (!canSee(obj, c, await flags0())) return json(403, { error: "hosts only" });
    /* iPhones play video only from a server that answers byte ranges */
    let range = null;
    const rm = !isThumb && obj.size && String(request.headers.get("Range") || "").match(/^bytes=(\d*)-(\d*)$/);
    if (rm && (rm[1] || rm[2])) {
      let a = rm[1] ? +rm[1] : Math.max(0, obj.size - +rm[2]), z = rm[1] && rm[2] ? Math.min(+rm[2], obj.size - 1) : obj.size - 1;
      if (a >= obj.size || a > z) return new Response(null, { status: 416, headers: Object.assign({ "Content-Range": "bytes */" + obj.size }, H) });
      range = [a, z];
    }
    const o = isThumb ? await store.get("t/" + id) : await store.get("p/" + id, false, range);
    if (!o) return json(404, { error: "not found" });
    const hd = Object.assign({ "Content-Type": o.type || "application/octet-stream", "Cache-Control": "private, max-age=86400", "Content-Disposition": "inline", "Accept-Ranges": "bytes" }, H);
    if (range) return new Response(o.body, { status: 206, headers: Object.assign(hd, { "Content-Range": "bytes " + range[0] + "-" + range[1] + "/" + obj.size, "Content-Length": String(range[1] - range[0] + 1) }) });
    return new Response(o.body, { headers: Object.assign(hd, o.size ? { "Content-Length": String(o.size) } : {}) });
  }
  if (method === "POST" && isThumb) {
    if (obj.meta.owner !== me) return json(403, { error: "not yours" });
    const size = parseInt(request.headers.get("Content-Length") || "0", 10);
    if (!size || size > THUMB_MAX) return json(413, { error: "thumb size" });
    await store.put("t/" + id, request.body, { type: "image/jpeg", size, meta: {} });
    return json(200, { ok: true });
  }
  if (method === "DELETE" && !isThumb) {
    if (!who.host && obj.meta.owner !== me) return json(403, { error: "Only the person who added it, or the hosts, can delete it." });
    await store.delete("p/" + id); await store.delete("t/" + id);
    const f = await flags0(); if (f[id]) { delete f[id]; await saveFlags(f); }
    await driveRemove(env, store, id, who.host ? "deleted by a host" : "deleted by its guest");
    return json(200, { ok: true });
  }
  return json(405, { error: "method" });
}
