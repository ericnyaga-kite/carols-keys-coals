/* A small stand-in for Google's token endpoint and the Drive v3 API, for test/drivecopy.cjs.
 * It checks the service account's signed JWT, keeps files in memory, answers appProperties searches, and can be told
 * to fail: POST /ctl {mode: "429"|"quota"|"revoked"|"lost"|"", times}. GET /ctl gives everything it holds. */
const http = require("http"), crypto = require("crypto");

function start(port, publicKeyPem, email) {
  const files = new Map(); let seq = 0, fail = { mode: "", times: 0 }, calls = { token: 0, list: 0, upload: 0, del: 0, put: 0 };
  const sessions = new Map();
  const send = (res, code, body, headers) => { res.writeHead(code, Object.assign({ "Content-Type": "application/json" }, headers || {})); res.end(body === undefined ? "" : JSON.stringify(body)); };
  const err = (res, code, reason) => send(res, code, { error: { code, errors: [{ reason }], message: reason } });
  const authed = (req) => /^Bearer tok-/.test(req.headers.authorization || "");
  const failNow = () => { if (fail.times > 0 && fail.mode) { fail.times--; return fail.mode; } return ""; };
  const srv = http.createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c); const body = Buffer.concat(chunks);
    const u = new URL(req.url, "http://x");
    if (u.pathname === "/ctl") {
      if (req.method === "POST") { const b = JSON.parse(body.toString() || "{}"); fail = { mode: b.mode || "", times: b.times || 0 }; if (b.reset) { files.clear(); calls = { token: 0, list: 0, upload: 0, del: 0, put: 0 }; } return send(res, 200, { ok: true }); }
      return send(res, 200, { calls, files: [...files.values()].map((f) => ({ id: f.id, name: f.name, parents: f.parents, appProperties: f.appProperties, mimeType: f.mimeType, size: f.bytes ? f.bytes.length : 0, trashed: !!f.trashed, sha: f.bytes ? crypto.createHash("sha256").update(f.bytes).digest("hex") : "", exif: f.bytes ? f.bytes.includes(Buffer.from("Exif\0")) : false, gps: f.bytes ? f.bytes.includes(Buffer.from("GPSCHECK")) : false })) });
    }
    if (u.pathname === "/token") {
      calls.token++;
      const a = new URLSearchParams(body.toString()).get("assertion") || "";
      const [h, p, s] = a.split(".");
      const ok = h && p && s && crypto.verify("RSA-SHA256", Buffer.from(h + "." + p), publicKeyPem, Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64"));
      const claims = ok ? JSON.parse(Buffer.from(p.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString()) : {};
      if (!ok || claims.iss !== email || !/auth\/drive$/.test(claims.scope || "")) return send(res, 400, { error: "invalid_grant" });
      return send(res, 200, { access_token: "tok-" + (++seq), expires_in: 3600 });
    }
    if (!authed(req)) return err(res, 401, "authError");
    const fm = failNow();
    if (fm === "429") return err(res, 429, "rateLimitExceeded");
    if (fm === "quota") return err(res, 403, "storageQuotaExceeded");
    if (fm === "revoked") return err(res, 403, "insufficientFilePermissions");
    if (u.pathname === "/drive/v3/files" && req.method === "GET") {
      calls.list++;
      const qq = u.searchParams.get("q") || "";
      let m = qq.match(/key='ckc' and value='([^']+)'/), list = [];
      if (m) list = [...files.values()].filter((f) => !f.trashed && f.appProperties && f.appProperties.ckc === m[1]);
      else if ((m = qq.match(/^'([^']+)' in parents and appProperties has \{ key='ckcfolder'/))) list = [...files.values()].filter((f) => !f.trashed && f.parents.includes(m[1]) && f.appProperties && f.appProperties.ckcfolder === "1");
      return send(res, 200, { files: list.map((f) => ({ id: f.id })) });
    }
    if (u.pathname === "/drive/v3/files" && req.method === "POST") {
      const b = JSON.parse(body.toString()); const id = "fld" + (++seq);
      files.set(id, { id, name: b.name, parents: b.parents || [], appProperties: b.appProperties || {}, mimeType: b.mimeType });
      return send(res, 200, { id });
    }
    if (u.pathname === "/upload/drive/v3/files" && u.searchParams.get("uploadType") === "resumable") {
      calls.upload++;
      const b = JSON.parse(body.toString()); const sid = "s" + (++seq);
      sessions.set(sid, b);
      return send(res, 200, {}, { Location: "/upload/session/" + sid });
    }
    let sm = u.pathname.match(/^\/upload\/session\/(\w+)$/);
    if (sm && req.method === "PUT") {
      calls.put++;
      const meta = sessions.get(sm[1]); if (!meta) return err(res, 404, "notFound");
      const id = "f" + (++seq);
      files.set(id, { id, name: meta.name, parents: meta.parents || [], appProperties: meta.appProperties || {}, mimeType: req.headers["content-type"], bytes: body });
      if (fm === "lost") { res.destroy(); return; } // stored, but the answer never arrives
      return send(res, 200, { id, name: meta.name });
    }
    let dm = u.pathname.match(/^\/drive\/v3\/files\/([^/]+)$/);
    if (dm && req.method === "DELETE") {
      calls.del++;
      const f = files.get(decodeURIComponent(dm[1])); if (!f) return err(res, 404, "notFound");
      files.delete(f.id); res.writeHead(204); return res.end();
    }
    return err(res, 404, "notFound");
  });
  return new Promise((r) => srv.listen(port, "127.0.0.1", () => r(srv)));
}
module.exports = { start };
