/* Every page and state at phone sizes, at the top, scrolled mid-way and with the keyboard open:
 * the invite frame must scroll with the page and never cut across content, nothing may spill sideways,
 * and no control may be covered by another layer.
 *   OUT=/tmp/frames node test/frames.cjs http://127.0.0.1:8099 "silent night" testhostkey123
 * Writes OUT/<id>.png and OUT/frames.json; exits 1 if any state fails. */
const { chromium, devices } = require("playwright");
const fs = require("fs");
const [BASE = "http://127.0.0.1:8099", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const OUT = process.env.OUT || "/tmp/frames";
fs.mkdirSync(OUT, { recursive: true });
const PH = (w, h) => ({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const SIZES = [[360, 640], [390, 844]];
const KB = [360, 330]; // a 360x640 phone with the keyboard up
const rows = [];
let failed = 0;

/* runs in the page: returns a list of problems at the current scroll position */
function inspect(opts) {
  const probs = [];
  const vw = innerWidth, vh = innerHeight;
  if (document.documentElement.scrollWidth > vw + 1) probs.push("page is wider than the screen (" + document.documentElement.scrollWidth + "px)");
  const fr = getComputedStyle(document.body, "::after");
  const frameOn = fr.content !== "none" && fr.display !== "none" && fr.borderTopStyle !== "none";
  const scrolls = document.documentElement.scrollHeight > vh + 2;
  if (frameOn && fr.position === "fixed" && scrolls) probs.push("frame is fixed to the screen on a page that scrolls");
  // the area content may use: below sticky/fixed headers, above fixed footers
  let top = 0, bottom = vh;
  for (const e of document.querySelectorAll("body *")) {
    const cs = getComputedStyle(e);
    if (cs.position !== "fixed" && cs.position !== "sticky") continue;
    if (e.closest("[hidden]") || cs.display === "none" || cs.visibility === "hidden") continue;
    const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
    if (e.closest(".sheet") || e.closest(".reveal") || e.matches(".reveal") || e.closest("#tvHost")) continue; // modal layers are checked on their own
    if (r.top < vh * 0.3 && r.bottom < vh * 0.5) top = Math.max(top, r.bottom);
    else if (r.bottom >= vh - 2 && r.top > vh * 0.5) bottom = Math.min(bottom, r.top);
  }
  const scope = opts.scope ? document.querySelector(opts.scope) : document;
  if (opts.scope) { top = 0; bottom = vh; }
  const frameRect = frameOn ? (() => { const b = document.body.getBoundingClientRect(); const inset = parseFloat(fr.left) || 7; return { left: b.left + inset, right: b.right - inset }; })() : null;
  const ctrls = scope.querySelectorAll("button, input:not(.vh), select, textarea, a.btn, summary, .segs button");
  let n = 0;
  for (const e of ctrls) {
    if (e.closest("[hidden]") || e.closest(".segoff")) continue;
    let folded = false; for (let d = e.parentElement; d; d = d.parentElement) if (d.tagName === "DETAILS" && !d.open && !(e.tagName === "SUMMARY" && e.parentElement === d)) folded = true;
    if (folded) continue; // folded away
    const cs = getComputedStyle(e); if (cs.visibility === "hidden" || cs.display === "none") continue;
    const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    const label = (e.id ? "#" + e.id : e.tagName.toLowerCase()) + (e.textContent.trim() ? " “" + e.textContent.trim().slice(0, 28) + "”" : "");
    const inScroller = (() => { for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) { const o = getComputedStyle(x).overflowX; if (o === "auto" || o === "scroll") { const xr = x.getBoundingClientRect(); return xr.left >= -1 && xr.right <= vw + 1; } } return false; })();
    if (inScroller && (r.right > vw + 1 || r.left < -1)) continue; // a row that scrolls sideways (the Relive photos): the rest is a swipe away, by design
    if (r.right > vw + 1 || r.left < -1) { probs.push(label + " spills off the side"); continue; }
    if (frameRect && (r.left < frameRect.left - 1 || r.right > frameRect.right + 1)) probs.push(label + " crosses the frame");
    if (r.top < top - 1 || r.bottom > bottom + 1) continue; // under a header/footer or off screen: scrolling is fine
    n++;
    const x = Math.min(vw - 1, Math.max(0, r.left + r.width / 2)), y = r.top + r.height / 2;
    const hit = document.elementFromPoint(x, y);
    if (hit && hit.closest && hit.closest("#banners") && !e.closest("#banners")) continue; // v61: a notification floats over the page until swiped away (test/banners.cjs checks it)
    if (hit && hit !== e && !e.contains(hit) && !hit.contains(e) && !(hit.tagName === "LABEL" && hit.htmlFor === e.id)) probs.push(label + " is covered by " + (hit.id ? "#" + hit.id : hit.className || hit.tagName));
  }
  if (opts.focus) {
    const a = document.activeElement, r = a && a.getBoundingClientRect();
    if (!a || a === document.body) probs.push("nothing focused");
    else if (r.top < top - 1 || r.bottom > Math.min(bottom, (window.visualViewport ? visualViewport.height : vh)) + 1) probs.push("the focused field is out of view (top " + Math.round(r.top) + ", bottom " + Math.round(r.bottom) + ", visible " + Math.round(top) + "–" + Math.round(bottom) + ")");
  }
  if (opts.fit && document.documentElement.scrollHeight > vh + 2) probs.push("needs scrolling: " + (document.documentElement.scrollHeight / vh).toFixed(2) + " screens");
  return { probs, checked: n };
}

async function record(p, id, group, title, opts = {}) {
  const res = { id, group, title, size: p.viewportSize().width + "x" + p.viewportSize().height, problems: [] };
  const positions = opts.noScroll ? ["top"] : ["top", "mid"];
  for (const pos of positions) {
    if (pos === "mid") {
      const can = await p.evaluate((s) => { const el = s ? document.querySelector(s) : document.scrollingElement; const max = el.scrollHeight - el.clientHeight; if (max < 40) return false; el.scrollTop = Math.round(max / 2); return true; }, opts.scrollEl || null);
      if (!can) continue;
      await p.waitForTimeout(250);
    }
    const r = await p.evaluate(inspect, { fit: opts.fit && pos === "top", focus: opts.focus, scope: opts.scope || null });
    res.problems.push(...r.probs.map((x) => (positions.length > 1 ? pos + ": " : "") + x));
    await p.screenshot({ path: OUT + "/" + id + (pos === "mid" ? "-mid" : "") + ".png" });
    res[pos] = id + (pos === "mid" ? "-mid" : "") + ".png";
  }
  if (!opts.noScroll) await p.evaluate((s) => { (s ? document.querySelector(s) : document.scrollingElement).scrollTop = 0; }, opts.scrollEl || null);
  res.pass = !res.problems.length; if (!res.pass) failed++;
  rows.push(res);
  console.log((res.pass ? "ok   " : "FAIL ") + id.padEnd(30) + res.size.padEnd(9) + (res.pass ? "" : res.problems.join("; ")));
}

(async () => {
  const browser = await chromium.launch();
  { const _p = await browser.newPage(); require("./reveal.cjs").install(_p); await _p.close(); }
  const newPage = async (o) => { const c = await browser.newContext(o); const p = await c.newPage(); p.on("pageerror", (e) => console.log("pageerror", e.message)); return p; };
  // a clean day
  { const p = await newPage({}); await p.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await p.waitForSelector("#nowText"); await p.waitForTimeout(500); await p.evaluate((k) => fetch("/api/host/wipe", { method: "POST", headers: { "X-Host-Key": k, "Content-Type": "application/json" }, body: "{}" }), KEY); await p.context().close(); }

  /* ---- gate ---- */
  for (const [w, h] of SIZES) {
    const p = await newPage(PH(w, h));
    await p.goto(BASE + "/gate.html"); await p.waitForSelector("#code");
    await record(p, "gate-guest-" + w, "Passcode page", "Guest passcode");
    await p.goto(BASE + "/gate.html#host-sign-in"); await p.waitForSelector("#hkey");
    const one = await p.evaluate(() => !!document.getElementById("hkey").offsetParent && !document.getElementById("code").offsetParent && /Host sign in/.test(document.getElementById("hostTitle").textContent));
    await record(p, "gate-host-" + w, "Passcode page", "Host link: only the host form, with a heading, no scrolling", { fit: true });
    if (!one) { rows[rows.length - 1].problems.push("guest form showing too, or host heading missing"); rows[rows.length - 1].pass = false; failed++; }
    await p.context().close();
  }
  { // keyboard open on the host form, and the switch back
    const p = await newPage(PH(...KB));
    await p.goto(BASE + "/gate.html#host-sign-in"); await p.waitForSelector("#hkey");
    await p.focus("#hcode"); await p.waitForTimeout(300);
    await record(p, "gate-host-kb-code", "Passcode page", "Keyboard open: passcode field", { focus: true, noScroll: true });
    await p.focus("#hkey"); await p.evaluate(() => document.activeElement.scrollIntoView({ block: "center" })); await p.waitForTimeout(300);
    await record(p, "gate-host-kb-key", "Passcode page", "Keyboard open: host key field", { focus: true, noScroll: true });
    await p.click("#toGuest"); await p.waitForTimeout(200);
    const back = await p.evaluate(() => !!document.getElementById("code").offsetParent && !document.getElementById("hkey").offsetParent);
    await record(p, "gate-switch-guest", "Passcode page", "“Joining as a guest?” switches to the guest form", { noScroll: true });
    if (!back) { rows[rows.length - 1].problems.push("did not switch to the guest form"); rows[rows.length - 1].pass = false; failed++; }
    await p.context().close();
  }

  /* ---- the app, guest and host ---- */
  for (const role of ["guest", "host"]) {
    for (const [w, h] of role === "guest" ? SIZES : [SIZES[0]]) {
      const p = await newPage(PH(w, h));
      await p.goto(BASE + "/#code=" + encodeURIComponent(CODE) + (role === "host" ? "&host=" + KEY : ""));
      if (role === "guest" && w === 360) { await p.waitForSelector("#wOk"); await record(p, "app-welcome-" + w, "App", "Welcome card"); }
      await p.waitForSelector("#wOk", { timeout: 8000 }).then(() => p.click("#wOk")).catch(() => {});
      await p.evaluate(() => { const x = document.getElementById("installX"); if (x && x.offsetParent) x.click(); });
      await p.waitForTimeout(400);
      const tabs = await p.$$eval("#tabs a[data-tab]", (as) => as.filter((a) => !a.hidden).map((a) => a.dataset.tab));
      for (const t of tabs) {
        if (role === "host" && t !== "host" && t !== "now") continue; // guest tabs look the same in host mode
        await p.click('#tabs a[data-tab="' + t + '"]'); await p.waitForTimeout(300);
        const segs = await p.$$eval('.view[data-view="' + t + '"] .segs button[data-seg]', (bs) => bs.filter((b) => !b.hidden).map((b) => b.dataset.seg));
        for (const seg of segs.length ? segs : [null]) {
          if (seg) { await p.click('.view[data-view="' + t + '"] .segs button[data-seg="' + seg + '"]'); await p.waitForTimeout(200); }
          await record(p, ["app", role, t, seg, w].filter(Boolean).join("-"), "App", (role === "host" ? "Host: " : "") + t[0].toUpperCase() + t.slice(1) + (seg ? " › " + seg : ""));
        }
      }
      if (role === "host") { // every sheet
        const n = await p.$$eval("#host details.tile", (d) => d.length);
        for (let i = 0; i < n; i++) {
          await p.click('#tabs a[data-tab="host"]');
          await p.evaluate((i) => { const d = document.querySelectorAll("#host details.tile")[i]; d.open = true; }, i);
          await p.waitForTimeout(250);
          const name = await p.evaluate((i) => document.querySelectorAll("#host details.tile")[i].querySelector(".sheethead b").textContent, i);
          await record(p, "app-sheet-" + i, "Host sheets", "Sheet: " + name, { scope: "#host details.tile[open] .sheet", scrollEl: "#host details.tile[open] .sheet" });
          await p.evaluate(() => document.querySelectorAll("details.tile[open]").forEach((d) => { d.open = false; }));
        }
      }
      if (role === "guest" && w === 360) {
        // keyboard open on each form
        for (const [sel, title] of [["#famN", "Sticker number"], ["#zoneCode", "Zone code"], ["#reqPick", "Carol request"], ["#noteText", "Note to a player"], ["#familyName", "Family name on the tree picture"]]) {
          const kp = p; await kp.setViewportSize({ width: KB[0], height: KB[1] });
          await kp.focus(sel); await kp.waitForTimeout(450); // the app's own keyboard check runs first; a real phone's visualViewport shrinks, here we set what it would
          await kp.evaluate(() => { document.body.classList.add("typing"); document.activeElement.scrollIntoView({ block: "center" }); }); await kp.waitForTimeout(250);
          await record(kp, "app-kb-" + sel.slice(1), "Keyboard open", "Keyboard open: " + title, { focus: true, noScroll: true });
          await kp.evaluate(() => { document.activeElement.blur(); document.body.classList.remove("typing"); });
          await kp.setViewportSize({ width: w, height: h });
        }
        // the song reader: first and last carol, biggest words, scrolled inside
        await p.click('#tabs a[data-tab="sing"]');
        for (const [which, tag] of [["first", "first"], ["last", "last"]]) {
          await p.locator("#carols .carolbtn")[which]().click(); await p.waitForSelector("#reader:not([hidden])");
          if (tag === "last") for (let i = 0; i < 6; i++) await p.click("#bigger");
          const full = await p.evaluate(() => { const r = document.getElementById("reader").getBoundingClientRect(); return r.top <= 0 && r.left <= 0 && r.bottom >= innerHeight && r.right >= innerWidth; });
          await record(p, "app-reader-" + tag + "-" + w, "Song reader", "Song reader, " + tag + " carol" + (tag === "last" ? ", biggest words" : ""), { scope: "#reader", scrollEl: "#rdBody" });
          if (!full) { rows[rows.length - 1].problems.push("reader does not fill the screen"); rows[rows.length - 1].pass = false; failed++; }
          for (let i = 0; i < 6 && tag === "last"; i++) await p.click("#smaller");
          await p.click("#rdClose"); await p.waitForTimeout(200);
        }
        // a reveal card, from a typed zone code
        await p.click('#tabs a[data-tab="play"]'); await p.fill("#zoneCode", "PIANO"); await p.click("#codeForm button[type=submit]");
        await p.waitForSelector("#reveal:not([hidden])", { timeout: 8000 }).catch(() => {});
        await p.waitForTimeout(600);
        await record(p, "app-reveal-" + w, "App", "Reveal card (sticker zone surprise)", { scope: "#reveal", noScroll: true });
      }
      await p.context().close();
    }
  }

  /* ---- TV ---- */
  for (const [w, h] of [[1280, 720], [1920, 1080]]) {
    const p = await newPage({ viewport: { width: w, height: h } });
    await p.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE) + "&host=" + KEY); await p.waitForSelector("#tvGuests");
    await p.waitForTimeout(800);
    await record(p, "tv-" + w, "TV", "TV screen", { fit: true });
    await p.context().close();
  }
  { const p = await newPage({ viewport: { width: 1280, height: 720 } });
    await p.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE)); await p.waitForSelector("#tvHostBtn");
    await p.click("#tvHostBtn"); await p.waitForTimeout(300);
    await record(p, "tv-hostform", "TV", "TV host sign in", { scope: "#tvHost", noScroll: true });
    await p.context().close(); }

  /* ---- tablet games and zones ---- */
  const games = ["index.html", "tune.html", "charades.html", "quest.html", "applause.html", "stickers.html", "zone.html?zone=piano", "zone.html?zone=garden", "zone.html?zone=coals"];
  for (const [w, h, tag] of [[800, 1280, "tab"], [1280, 800, "tabL"], [360, 640, "phone"]]) {
    const p = await newPage({ viewport: { width: w, height: h }, hasTouch: true, isMobile: tag === "phone" });
    await p.goto(BASE + "/games/index.html#code=" + encodeURIComponent(CODE) + "&host=" + KEY); await p.waitForTimeout(800);
    for (const g of games) {
      await p.goto(BASE + "/games/" + g + (g.indexOf("?") < 0 ? "?sim=1" : "&sim=1")); await p.waitForTimeout(700);
      await p.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; }));
      await record(p, "games-" + g.replace(/\.html|\?zone=/g, "").replace(/[^a-z]/g, "-") + "-" + tag, "Tablet games", g.replace(".html", "") + " (" + w + "x" + h + ")");
    }
    await p.context().close();
  }

  fs.writeFileSync(OUT + "/frames.json", JSON.stringify(rows, null, 1));
  console.log(failed ? failed + " states failed" : "All " + rows.length + " states passed");
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
