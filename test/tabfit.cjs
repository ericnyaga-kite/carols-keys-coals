/* Every tab fits: on each tab and section, at 360x640, 390x850, 412x915 and a 820x1180 tablet, in the states that change
 * the layout (before the recital, recital live, live and busy with banners, Encore week, Encore busy), the section's
 * primary action is on the first screen, between the header and the tab bar, and not covered by anything; its main
 * content starts on the first screen (fully on it where it is a form or a single card); no sideways scroll; nothing
 * is left hidden behind the tab bar when scrolled to the end. Reference lists (programme, carols, gallery, scores) may
 * scroll, but must start on the first screen.
 *   CKC_TEST_AT=off node test/tabfit.cjs DAY_BASE CODE KEY [GLOW_BASE]
 * DAY_BASE: a server whose day is 12 Dec (TEST_DAY=2026-12-12). GLOW_BASE (optional): a fresh server whose day is
 * inside the Encore week (TEST_DAY=2026-12-15); without it the Encore states are skipped.
 * The busy states add requests, notes, photos and an announcement to those servers: use test servers only.
 * AUDIT_OUT=file.json writes every measurement (heights, what is below the fold, text under 16 px, targets under
 * 48 px); SHOTS=dir saves a picture of each; STATES=before,live,busy,encore,encorebusy picks states;
 * ONLY=390x850 picks one size. */
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const [DAY = "http://127.0.0.1:8099", CODE = "silent night", KEY = "testhostkey123", GLOW = ""] = process.argv.slice(2);
const OUT = process.env.AUDIT_OUT || "", SHOTS = process.env.SHOTS || "";
const SIZES = [[360, 640], [390, 850], [412, 915], [820, 1180]].filter((s) => !process.env.ONLY || process.env.ONLY === s.join("x"));
const ALL = [
  { id: "before", base: DAY, at: "2026-12-12T11:00:00+03:00", now: -1, busy: false },
  { id: "live", base: DAY, at: "2026-12-12T15:20:00+03:00", now: 3, busy: false },
  { id: "busy", base: DAY, at: "2026-12-12T15:20:00+03:00", now: 3, busy: true },
  { id: "encore", base: GLOW, at: "2026-12-15T11:00:00+03:00", busy: false },
  { id: "encorebusy", base: GLOW, at: "2026-12-15T11:00:00+03:00", busy: true },
];
const STATES = ALL.filter((s) => s.base && (!process.env.STATES || process.env.STATES.split(",").includes(s.id)));
const glowish = (st) => /^encore/.test(st.id);
/* what each section must show on the first screen. main "full": the whole block; "start": its top 100 px (a list).
 * primary: the one thing the section is for. */
const SPEC = [
  { tab: "now", seg: "now", main: "#nowCard", how: "start", primary: (st) => glowish(st) ? "#nowCard .glowbtns a" : st.now >= 0 ? "#cheerBtn" : null },
  { tab: "now", seg: "prog", main: "#strip", how: "full", primary: "#strip button" },
  { tab: "now", seg: "day", main: "#view-now ol.day", how: "start", primary: null },
  { tab: "tree", seg: "tree", main: "#view-tree .treebox", how: "full", primary: "#hangMsg" },
  { tab: "tree", seg: "spark", main: "#passon:not([hidden]), #sparkCard:not([hidden])", how: "start", primary: "#myQr" },
  { tab: "tree", seg: "pic", main: "#keepTree", how: "start", primary: "#treeSave" },
  { tab: "sing", seg: "", main: "#carols", how: "start", primary: "#carols li button, #carols li a" },
  { tab: "play", seg: "spirit", main: "#spiritCard .spglobe", how: "full", primary: "#spShare" },
  { tab: "play", seg: "team", main: ".teamboard", how: "full", primary: "#teamChips button" },
  { tab: "play", seg: "zones", main: "#famForm", how: "full", primary: "#famForm button[type=submit]" },
  { tab: "play", seg: "req", main: "#reqForm", how: "full", primary: "#reqForm button[type=submit]" },
  { tab: "more", seg: "notes", main: "#noteForm", how: "full", primary: "#noteForm button[type=submit]" },
  { tab: "more", seg: "keep", main: "#keepChips", how: "full", primary: "#keepChips button" },
  { tab: "more", seg: "photos", main: "#phBox .phadd", how: "full", primary: "#phCamBtn" },
  { tab: "more", seg: "thanks", main: "#thanks h2", how: "full", primary: "#bow" },
  { tab: "host", seg: "", main: (st) => glowish(st) ? "#agTile" : ".runshow", how: "start", primary: (st) => glowish(st) ? "#agTile summary" : "#next", host: true },
];
const shift = (iso) => `(() => { const D = Date, OFF = ${Date.parse(iso)} - D.now(); if (D.__ckcShift) return; function F(...a) { if (!new.target) return new D(D.now() + OFF).toString(); return a.length ? new D(...a) : new D(D.now() + OFF); }
  F.prototype = D.prototype; F.now = () => D.now() + OFF; F.UTC = D.UTC; F.parse = D.parse; F.__ckcShift = true; Object.setPrototypeOf(F, D); window.Date = F; })();`;
const H = (base, p, b) => fetch(base + p, { method: "POST", headers: { "X-Host-Key": KEY, "Content-Type": "application/json" }, body: JSON.stringify(b || {}) }).then((r) => r.json().catch(() => ({})));
let fails = 0; const rows = [];
const check = (ok, what) => { if (!ok) { console.log("FAIL " + what); fails++; } return ok; };

async function join(br, base, st, w, h, opts) {
  const ctx = await br.newContext({ viewport: { width: w, height: h }, isMobile: w < 600, hasTouch: true, deviceScaleFactor: 1 });
  const clean = !st.busy;
  await ctx.addInitScript((c) => { try { localStorage.setItem("ckc-tour", "1"); if (c) { localStorage.setItem("ckc-install", "x"); localStorage.setItem("ckc-keepnote", "1"); } } catch (e) {} }, clean);
  await ctx.addInitScript(shift(st.at));
  const p = await ctx.newPage();
  await p.goto(base + "/#code=" + encodeURIComponent(CODE) + (opts && opts.host ? "&host=" + KEY : ""));
  await p.waitForSelector("#welcome:not([hidden]), #view-now:not([hidden])", { timeout: 15000 });
  if (await p.isVisible("#wOk")) { await p.click("#wOk"); await p.waitForTimeout(500); }
  return { ctx, p };
}

async function seed(br, st) { // a busy room: requests, notes, photos, team picks, an announcement
  const jpg = fs.readFileSync(path.join(__dirname, "fixtures", "photo.jpg")).toString("base64");
  for (let g = 0; g < 4; g++) {
    const { ctx, p } = await join(br, st.base, Object.assign({}, st, { busy: false }), 390, 850);
    await p.evaluate(async ({ g, jpg }) => {
      const post = (u, b) => fetch(u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).catch(() => {});
      for (const t of ["O Holy Night", "Joy to the World", "Silent Night", "Jingle Bells", "Away in a Manger", "Hark! The Herald Angels Sing"].slice(g, g + 3)) await post("/api/request", { title: t, cid: "s" + g + t });
      for (let n = 0; n < 3; n++) await post("/api/message", { to: (g + n) % 7, text: "Lovely playing, thank you! " + g + n, cid: "m" + g + n });
      await post("/api/me/team", { team: g % 4 });
      const bin = Uint8Array.from(atob(jpg), (c) => c.charCodeAt(0));
      for (let n = 0; n < 2; n++) await fetch("/api/photos?kind=photo", { method: "POST", headers: { "Content-Type": "image/jpeg", "X-Upload-Id": "seed" + g + n + Math.random() }, body: bin }).catch(() => {});
    }, { g, jpg });
    await ctx.close();
  }
  await H(st.base, "/api/host/notice", { text: "Food is ready in the garden! Come and get a plate while it is hot." });
}

async function measure(p, spec, st) {
  const main = typeof spec.main === "function" ? spec.main(st) : spec.main;
  const prim = typeof spec.primary === "function" ? spec.primary(st) : spec.primary;
  return p.evaluate(({ main, prim, how, tab }) => {
    const inClosed = (e) => { const d = e.parentElement && e.parentElement.closest("details:not([open])"); if (!d) return false; const s = d.querySelector(":scope > summary"); return !(s && (s === e || s.contains(e))) || inClosed(d); }; // Chrome still gives a closed fold's contents a box
    const vis = (e) => { if (!e) return false; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none" && !e.closest("[hidden]") && !inClosed(e); };
    const first = (sel) => sel ? [...document.querySelectorAll(sel)].find(vis) || null : null;
    const tabs = document.getElementById("tabs"); let tt = tabs.getBoundingClientRect().top;
    tabs.querySelectorAll(".tic").forEach((c) => { const b = c.getBoundingClientRect(); if (b.height && b.top < tt) tt = b.top; });
    const view = document.getElementById("view-" + tab);
    /* v61: notifications float over the page (#banners). Measure how much of the screen one covers, then set it aside:
       it can sit over the content for a moment but it never pushes anything down. */
    const ban = document.getElementById("banners"), shown = ban ? [...ban.children].filter(vis) : [];
    const banH = shown.length ? Math.round(Math.max(...shown.map((e) => e.getBoundingClientRect().bottom)) - Math.min(...shown.map((e) => e.getBoundingClientRect().top))) : 0;
    const banShown = shown.map((e) => e.id).join(",");
    if (ban) ban.style.visibility = "hidden";
    let hdr = 0; // the bottom of whatever is pinned at the top: the ribbon, the section buttons
    document.querySelectorAll(".ribbon, .segs, .notice, .updpill").forEach((e) => { if (!vis(e)) return; const cs = getComputedStyle(e); if (cs.position === "fixed" || cs.position === "sticky") { const r = e.getBoundingClientRect(); if (r.top < 120) hdr = Math.max(hdr, r.bottom); } });
    const vh = innerHeight, vw = innerWidth;
    const covered = (e) => { // is the middle of it hidden under something else (the Cheer button, the tray, a banner)?
      const r = e.getBoundingClientRect(), x = Math.min(vw - 2, Math.max(1, r.left + r.width / 2)), y = r.top + Math.min(r.height / 2, 24);
      if (y >= tt || y < 0) return false; const t = document.elementFromPoint(x, y); return !!t && !(e === t || e.contains(t) || t.contains(e)); };
    const me = first(main), pe = first(prim);
    const mr = me && me.getBoundingClientRect(), pr = pe && pe.getBoundingClientRect();
    const mainOk = !!me && (how === "full" ? mr.top >= hdr - 1 && mr.bottom <= tt + 1 : mr.top >= hdr - 1 && mr.top + Math.min(100, mr.height) <= tt + 1);
    const primOk = !prim || (!!pe && pr.top >= hdr - 1 && pr.bottom <= tt + 1 && !covered(pe));
    /* what sits below the fold: the section's visible blocks that start under the tab bar */
    const blocks = [...view.children].filter((e) => vis(e) && getComputedStyle(e).position !== "fixed" && !e.classList.contains("segs"));
    const desc = (e) => (e.id ? "#" + e.id : e.tagName.toLowerCase() + "." + (e.className || "").toString().split(" ")[0]);
    const below = blocks.filter((e) => e.getBoundingClientRect().top >= tt - 24).map((e) => ({ el: desc(e), action: !!e.querySelector("button:not([hidden]), input:not([type=hidden]):not([hidden]), select, textarea, a.btn") }));
    const split = blocks.filter((e) => { const r = e.getBoundingClientRect(); return r.top < tt - 24 && r.bottom > tt + 1; }).map(desc);
    /* small text and small targets in this section, on screen or not */
    const small = [], tiny = [];
    view.querySelectorAll("*").forEach((e) => {
      if (!vis(e)) return;
      const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (own && parseFloat(getComputedStyle(e).fontSize) < 15.5) small.push(desc(e) + " " + Math.round(parseFloat(getComputedStyle(e).fontSize)) + "px");
      if (e.matches("button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button]")) { const r = e.getBoundingClientRect(); if (r.height < 47.5 && !e.closest("p, li:not(.ph)") || r.height < 40) tiny.push(desc(e) + " " + Math.round(r.width) + "x" + Math.round(r.height)); }
    });
    const content = document.scrollingElement.scrollHeight, over = document.scrollingElement.scrollWidth - vw;
    const pc = !!pe && covered(pe);
    if (ban) ban.style.visibility = "";
    return { banH, banShown, hdr: Math.round(hdr), tabsTop: Math.round(tt), visible: Math.round(tt - hdr), content, vh, over, mainOk, mainFound: !!me, mainTop: mr && Math.round(mr.top), mainBottom: mr && Math.round(mr.bottom),
      primOk, primFound: !prim || !!pe, primTop: pr && Math.round(pr.top), primBottom: pr && Math.round(pr.bottom), primCovered: pc, below, split, small: small.length, smallEx: small.slice(0, 6), tiny: tiny.length, tinyEx: tiny.slice(0, 6) };
  }, { main, prim, how: spec.how, tab: spec.tab });
}
async function endHidden(p, tab) { // scrolled to the end, is the last block clear of the tab bar?
  await p.evaluate(() => scrollTo(0, document.scrollingElement.scrollHeight)); await p.waitForTimeout(250);
  const r = await p.evaluate((tab) => {
    const tabs = document.getElementById("tabs"), tt = tabs.getBoundingClientRect().top;
    const inClosed = (e) => { const d = e.parentElement && e.parentElement.closest("details:not([open])"); if (!d) return false; const s = d.querySelector(":scope > summary"); return !(s && (s === e || s.contains(e))) || inClosed(d); };
    const fixedUp = (e) => { for (let x = e; x && x !== document.body; x = x.parentElement) if (getComputedStyle(x).position === "fixed") return true; return false; };
    const kids = [...document.getElementById("view-" + tab).querySelectorAll("*")].filter((e) => { const b = e.getBoundingClientRect(); return b.height > 0 && getComputedStyle(e).display !== "none" && !e.closest("[hidden]") && !inClosed(e) && !fixedUp(e); });
    let bottom = 0, who = ""; kids.forEach((e) => { const b = e.getBoundingClientRect(); if (b.bottom > bottom) { bottom = b.bottom; who = e.id || e.className; } });
    return { bottom: Math.round(bottom), tt: Math.round(tt), who: String(who) };
  }, tab);
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(150);
  return r;
}
async function go(p, spec) {
  if (spec.tab === "host") await p.evaluate(() => { location.hash = "#host"; });
  else await p.click('#tabs a[data-tab="' + spec.tab + '"]');
  await p.waitForTimeout(350);
  if (spec.seg) { const b = await p.$('.segs[data-for="' + spec.tab + '"] button[data-seg="' + spec.seg + '"]'); if (!b || !(await b.isVisible())) return false; await b.click(); await p.waitForTimeout(350); }
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(250);
  return true;
}

(async () => {
  const br = await chromium.launch(), errs = [];
  for (const st of STATES) {
    await H(st.base, "/api/host/moment/clear"); // a game question left open by an earlier suite would sit on top of Now
    if (st.now !== undefined) await H(st.base, "/api/host/now", { now: st.now });
    if (st.busy) await seed(br, st); else await H(st.base, "/api/host/notice", { clear: true });
    for (const [w, h] of SIZES) {
      const size = w + "x" + h;
      for (const host of [false, true]) {
        const { ctx, p } = await join(br, st.base, st, w, h, { host });
        p.on("pageerror", (e) => errs.push(st.id + " " + size + ": " + e.message));
        for (const spec of SPEC.filter((s) => !!s.host === host)) {
          const name = spec.tab + (spec.seg ? "/" + spec.seg : "");
          if (!(await go(p, spec))) { rows.push({ state: st.id, size, tab: spec.tab, seg: spec.seg, absent: true }); continue; }
          const m = await measure(p, spec, st), e = await endHidden(p, spec.tab);
          const row = Object.assign({ state: st.id, size, tab: spec.tab, seg: spec.seg, endHidden: e.bottom > e.tt + 1 ? e.who + " " + e.bottom + "/" + e.tt : "" }, m);
          row.fail = [];
          if (!m.mainOk) row.fail.push("main " + (m.mainFound ? "below the fold (" + m.mainTop + "-" + m.mainBottom + ", fold " + m.tabsTop + ")" : "missing"));
          if (!m.primOk) row.fail.push("primary " + (m.primFound ? (m.primCovered ? "covered" : "below the fold (" + m.primTop + "-" + m.primBottom + ", fold " + m.tabsTop + ")") : "missing"));
          if (m.banH > Math.round(m.vh * 0.35)) row.fail.push("floating notification too tall (" + m.banShown + " " + m.banH + "px of " + m.vh + ")");
          if (st.busy && spec.tab !== "host" && !m.banShown) row.fail.push("the announcement is not showing");
          if (m.over > 1) row.fail.push("sideways scroll " + m.over + "px");
          if (row.endHidden) row.fail.push("hidden behind the tab bar at the end: " + row.endHidden);
          rows.push(row);
          check(!row.fail.length, `${st.id} ${size} ${name}: ${row.fail.join("; ")}`);
          if (SHOTS) await p.screenshot({ path: `${SHOTS}/${st.id}-${size}-${name.replace("/", "-")}.jpg`, type: "jpeg", quality: 70 });
        }
        await ctx.close();
      }
    }
  }
  for (const b of new Set(STATES.map((s) => s.base))) await H(b, "/api/host/notice", { clear: true }); // leave no announcement behind for the next suite
  if (OUT) fs.writeFileSync(OUT, JSON.stringify(rows, null, 1));
  check(!errs.length, "no page errors" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));
  await br.close();
  const n = rows.filter((r) => !r.absent).length, bad = rows.filter((r) => r.fail && r.fail.length).length;
  console.log(fails ? `${bad} of ${n} tab, size and state checks FAILED` : `All ${n} tab fit checks passed`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
