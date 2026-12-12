/* TV crowding: fill the room with N phones (5, 20, 50, 100), turn everything on at once (team scores, cheers,
 * tree lights, baubles, the leaders, share-the-cheer sparks, the sleigh, the host announcement, Now playing) and
 * check the TV at 1920x1080 and 1280x720: nothing overlaps, nothing runs off, no text below a readable size,
 * and the animations stay capped when 20 shares land inside a minute. Counts only, no names in the output.
 *   node test/tvcrowd.cjs http://127.0.0.1:8099 "silent night" testhostkey123
 * SHOTS=dir saves screenshots. SIZES=5,20 picks room sizes. */
const { chromium } = require("playwright");
const [BASE = "http://127.0.0.1:8787", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
const SIZES = (process.env.SIZES || "5,20,50,100").split(",").map(Number);
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
const H = (p, b) => fetch(BASE + p, { method: "POST", headers: { "X-Host-Key": KEY, "Content-Type": "application/json" }, body: JSON.stringify(b || {}) }).then((r) => r.json().catch(() => ({})));
async function login() {
  const r = await fetch(BASE + "/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ passcode: CODE }) });
  const ck = (r.headers.getSetCookie ? r.headers.getSetCookie() : [r.headers.get("set-cookie")]).map((c) => c.split(";")[0]).join("; ");
  const call = (p, b) => fetch(BASE + p, { method: b === undefined ? "GET" : "POST", headers: { Cookie: ck, "Content-Type": "application/json" }, body: b === undefined ? undefined : JSON.stringify(b) }).then(async (x) => ({ status: x.status, body: await x.json().catch(() => ({})) }));
  await call("/api/me");
  return call;
}
/* everything the TV can show, at once */
async function fill(phones) {
  const N = phones.length;
  const q = await H("/api/host/moment", { game: "tune", title: "Name That Tune", prompt: "Which carol is this?", options: ["Silent Night", "Jingle Bells", "Away in a Manger", "O Holy Night"], answer: 1 });
  const st = await (await fetch(BASE + "/api/state", { headers: { "X-Host-Key": KEY } })).json();
  const id = q.id || (st.moment && st.moment.id);
  for (let i = 0; i < N; i++) await phones[i]("/api/answer", { moment: id, choice: i % 4 === 0 ? 2 : 1 });
  await H("/api/host/moment/close", {});
  for (let r = 0; r < 3; r++) for (let i = 0; i < N; i += 2) { const me = (await phones[i]("/api/me")).body; if (me && me.nick) await H("/api/host/bauble", { nick: me.nick }); }
  let spot = 0;
  for (let i = 0; i < N && spot < 60; i++) for (let k = 0; k < 2 && spot < 60; k++) { const r = await phones[i]("/api/hang", { spot }); if (r.status === 200) spot++; else if (r.status === 409 && /No bauble/.test(r.body.error || "")) break; else spot++; }
  for (let i = 0; i < Math.min(N, 30); i++) await phones[i]("/api/clap", { n: 5 });
  for (let t = 0; t < 4; t++) await H("/api/host/teams", { add: { team: t, points: 3 + t * 7 } });
  await H("/api/host/now", { now: 2 });
  await H("/api/host/notice", { text: "Sweet treats are out by the coals. Sing-along at 4!" });
  await H("/api/host/moment/clear", {});
}
async function shares(phones, n, off) { // n shares, all different pairs, as fast as they come
  let done = 0, tries = 0;
  for (let i = 0; done < n && tries < n * 4; i++, tries++) {
    const a = phones[(i * 2 + off) % phones.length], b = phones[(i * 2 + 1 + off * 3) % phones.length]; if (a === b) continue;
    const cr = await b("/api/share/code", {}); const c = cr.body.code; if (!c) { if (process.env.DBG) console.log("code", cr.status, cr.body.error); continue; }
    const r = await a("/api/share", { code: c }); if (r.status === 200) done++; else if (process.env.DBG) console.log("share", r.status, r.body.error);
  }
  return done;
}
(async () => {
  const br = await chromium.launch(), report = [];
  for (const N of SIZES) {
    await H("/api/host/wipe", {}); await H("/api/host/acts", { stickers: true, zones: true, spirit: true, share: true, jump: true, tune: true, quest: true, charades: true, cheer: true });
    const phones = []; for (let i = 0; i < N; i++) phones.push(await login());
    await fill(phones);
    for (const [W, Hh] of [[1920, 1080], [1280, 720]]) {
      const ctx = await br.newContext({ viewport: { width: W, height: Hh } }); const tv = await ctx.newPage(); const errs = []; tv.on("pageerror", (e) => errs.push(e.message));
      await tv.addInitScript(() => { window.__peak = 0; new MutationObserver(() => { const n = document.querySelectorAll(".tvspark").length; if (n > window.__peak) window.__peak = n; }).observe(document, { childList: true, subtree: true }); let f = 0, t0 = 0, worst = 0; (function fr(t) { if (t0) worst = Math.max(worst, t - t0); t0 = t; window.__worst = worst; requestAnimationFrame(fr); })(); });
      await tv.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE) + "&host=" + KEY); await tv.waitForSelector("#tvGuests"); await tv.waitForTimeout(2500);
      await tv.evaluate(() => { window.__worst = 0; window.CKCTV && window.CKCTV.sleighRest && window.CKCTV.sleighRest(); });
      // 20 shares inside a minute (as fast as the server takes them), with the sleigh flying
      const t0 = Date.now(); const pShares = shares(phones, W >= 1920 ? Math.min(20, N * 2) : Math.min(10, N), W >= 1920 ? 0 : 1); await H("/api/host/sleigh", { big: true });
      await tv.waitForTimeout(700); if (SHOTS) await tv.screenshot({ path: `${SHOTS}/tv-${N}-${W}-burst.png` });
      const got = await pShares; const secs = (Date.now() - t0) / 1000;
      await tv.waitForTimeout(3500);
      const m = await tv.evaluate(() => {
        const vis = (e) => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none" && !e.closest("[hidden]"); };
        const texts = [...document.querySelectorAll("body *")].filter((e) => vis(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && !e.closest("#draw,.tvsleigh,.sleigh,svg,#hostKeys,.tvlink"));
        const minFont = Math.min(...texts.map((e) => parseFloat(getComputedStyle(e).fontSize)));
        const small = texts.filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => (e.id || e.className || e.tagName) + ":" + getComputedStyle(e).fontSize).slice(0, 6);
        const off = texts.filter((e) => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1; }).map((e) => e.id || e.className || e.tagName).slice(0, 6);
        // panels that must not overlap each other
        const boxes = ["#tvNotice", ".now", ".side", "#tvTree", ".lights", "#tvCheers"].map((s) => [s, document.querySelector(s)]).filter(([, e]) => e && vis(e)).map(([s, e]) => [s, e.getBoundingClientRect()]);
        const over = []; for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i][1], b = boxes[j][1]; const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left), iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); if (ix > 4 && iy > 4 && !(boxes[i][0] === "#tvTree" && boxes[j][0] === ".lights") && !(boxes[i][0] === "#tvNotice" && boxes[j][0] === "#tvCheers")) over.push(boxes[i][0] + "×" + boxes[j][0]); }
        const side = document.querySelector(".side");
        const names = [...document.querySelectorAll("#tvTree text")].filter((t) => t.getAttribute("display") !== "none" && t.textContent.trim()); const nameMin = names.length ? Math.min(...names.map((t) => t.getBoundingClientRect().height)) : 0;
        return { names: names.length, nameH: Math.round(nameMin * 10) / 10, minFont, small, off, over, sideOver: side ? side.scrollHeight - side.clientHeight : 0, leaders: document.querySelectorAll("#tvLeaders li:not(.more)").length, more: (document.querySelector("#tvLeaders li.more") || {}).textContent || "", chain: document.querySelectorAll("#tvChain li").length, chainShown: !document.querySelector("#tvChain").parentNode.hidden, baubles: Object.keys((window.CKCTV && window.CKCTV.S.tree) || {}).length, guests: document.querySelector("#tvGuests").textContent, cheers: document.querySelector("#tvCheers").textContent, lights: document.querySelector("#lightTxt").textContent, peak: window.__peak, worst: Math.round(window.__worst), notice: !document.querySelector("#tvNotice").hidden, sleighLog: window.CKCTV && window.CKCTV.sleighLog ? window.CKCTV.sleighLog.length : -1 };
      });
      if (SHOTS) await tv.screenshot({ path: `${SHOTS}/tv-${N}-${W}.png` });
      const tag = `${N} phones @ ${W}x${Hh}`;
      report.push({ N, W, shares: got, secs: Math.round(secs), ...m, small: m.small.join(" "), off: m.off.join(" "), over: m.over.join(" ") });
      check(m.over.length === 0, `${tag}: no panels overlap${m.over.length ? " (" + m.over.join(", ") + ")" : ""}`);
      check(m.off.length === 0 && m.sideOver <= 1, `${tag}: nothing runs off the screen or out of the side panel${m.off.length ? " (" + m.off.join(", ") + ")" : ""}`);
      check(m.minFont >= (W >= 1920 ? 18 : 14), `${tag}: smallest text ${m.minFont}px${m.small.length ? " (" + m.small.join(", ") + ")" : ""}`);
      check(m.peak <= 4, `${tag}: at most a few share sparks in the air at once (peak ${m.peak} for ${got} shares in ${Math.round(secs)} s)`);
      check(!m.names || m.nameH >= (W >= 1920 ? 14 : 10), `${tag}: ${m.names} bauble names on the tree, smallest ${m.nameH}px tall`);
      check(errs.length === 0, `${tag}: no page errors${errs.length ? ": " + errs[0] : ""}`);
      await ctx.close();
    }
  }
  console.log("\nREPORT " + JSON.stringify(report));
  await br.close();
  console.log(fails ? fails + " failed" : "All TV crowding checks passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
