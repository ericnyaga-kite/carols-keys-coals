/* v58 Tree tab layout: at 360x640, 390x850, 412x915 and a tablet (820x1180), the whole tree (trunk included) shows
 * without scrolling, above the bauble tray, which sits above the tab bar and its raised Tree button. One line of
 * text; controls at least 48 px with 8 px between them; spots only while a bauble is held; the dragged bauble is
 * drawn above the finger; tap the bauble then a spot to hang it.
 *   node test/treefit.cjs http://127.0.0.1:8099 "silent night" testhostkey123 */
const { chromium } = require("playwright");
const [BASE = "http://127.0.0.1:8787", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
const H = (p, b) => fetch(BASE + p, { method: "POST", headers: { "X-Host-Key": KEY, "Content-Type": "application/json" }, body: JSON.stringify(b || {}) }).then((r) => r.json().catch(() => ({})));
const SIZES = [[360, 640], [390, 850], [412, 915], [820, 1180]].filter((s) => !process.env.ONLY || process.env.ONLY === s.join("x"));
(async () => {
  const br = await chromium.launch(), errs = [];
  for (const [w, h] of SIZES) {
    const tag = w + "x" + h;
    const ctx = await br.newContext({ viewport: { width: w, height: h }, isMobile: w < 600, hasTouch: true });
    await ctx.addInitScript(() => { try { localStorage.setItem("ckc-tour", "1"); localStorage.setItem("ckc-install", "x"); } catch (e) {} });
    const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(tag + ": " + e.message)); if (process.env.DBG) { p.on("console", (m) => console.log("  console:", m.text())); p.on("response", (r) => { if (/api\/hang/.test(r.url())) r.text().then((t) => console.log("  hang:", r.status(), t.slice(0, 120))); }); }
    await p.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await p.waitForSelector("#welcome:not([hidden])");
    await p.click("#wOk"); await p.waitForTimeout(500);
    const nick = await p.evaluate(() => fetch("/api/me").then((r) => r.json()).then((j) => (j.me || j).nick));
    const mine = () => p.evaluate((n) => fetch("/api/state").then((r) => r.json()).then((j) => Object.values(j.tree || {}).filter((b) => b && b.nick === n).length), nick); // the page has the guest cookie
    const geo = () => p.evaluate(() => {
      const r = (e) => e && e.getBoundingClientRect(), tabs = document.getElementById("tabs");
      let tt = r(tabs).top; tabs.querySelectorAll("*").forEach((c) => { const b = r(c); if (b.height && b.top < tt) tt = b.top; });
      const tray = document.getElementById("tray");
      return { box: r(document.querySelector("#view-tree .treebox")), svg: r(document.getElementById("pTree")), tray: tray.hidden ? null : r(tray), tabsTop: tt, vh: innerHeight, sy: scrollY,
        line: document.getElementById("hangMsg").textContent.trim(), lineFont: parseFloat(getComputedStyle(document.getElementById("hangMsg")).fontSize), lineH: r(document.getElementById("hangMsg")).height,
        spots: [...document.querySelectorAll("#pTree .spot")].filter((s) => s.getBoundingClientRect().width > 0).length,
        dupes: [...document.querySelectorAll("#view-tree *")].filter((e) => e.offsetParent && e.children.length === 0 && /to hang/.test(e.textContent) && e.id !== "hangMsg" && !e.closest("#hangMsg")).length };
    });

    /* none left */
    await p.goto(BASE + "/#tree"); await p.waitForTimeout(800);
    let g = await geo();
    check(g.box.bottom <= g.tabsTop - 8 + 0.5 && g.box.top >= 0, tag + " none left: the tree box is fully above the tab bar (bottom " + Math.round(g.box.bottom) + ", bar " + Math.round(g.tabsTop) + ")");
    check(/^Earn more/.test(g.line), tag + " none left: the one line says " + g.line);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/treefit-none-${tag}.png` });

    /* idle with three to hang */
    for (let i = 0; i < 3; i++) await H("/api/host/bauble", { nick });
    await p.reload(); await p.waitForTimeout(500); await p.goto(BASE + "/#tree"); await p.waitForTimeout(900);
    g = await geo();
    check(g.tray && g.box.bottom <= g.tray.top - 8 + 0.5, tag + ": the tree ends above the tray (" + Math.round(g.box.bottom) + " / " + Math.round(g.tray && g.tray.top) + ")");
    check(g.tray && g.tray.bottom <= g.tabsTop - 8 + 0.5, tag + ": the tray sits at least 8 px above the tab bar and its raised Tree button (" + Math.round(g.tray && g.tray.bottom) + " / " + Math.round(g.tabsTop) + ")");
    check(g.svg.bottom <= g.box.bottom + 0.5 && g.svg.top >= g.box.top - 0.5 && g.box.height >= 200, tag + ": the whole tree drawing is inside the box, " + Math.round(g.box.height) + " px tall");
    const before = g.sy; await p.mouse.wheel(0, 400); await p.waitForTimeout(200);
    check((await p.evaluate(() => scrollY)) === before && before === 0, tag + ": the page doesn't scroll");
    check(g.line === "3 baubles to hang" && g.lineFont >= 16 && g.lineH < g.lineFont * 2.2, tag + ": one line, " + g.lineFont + " px: " + g.line);
    check(g.dupes === 0 && !(await p.isVisible("#bCount")), tag + ": the count is said once (no second 'earned / to hang' line)");
    check(g.spots === 0, tag + ": no spots on the tree until a bauble is held");
    const ctl = await p.evaluate(() => {
      const els = [...document.querySelectorAll('.segs[data-for="tree"] button, #tray .grabbtn, #tray .bcol')].filter((e) => e.offsetParent && e.getBoundingClientRect().width);
      const small = els.filter((e) => { const b = e.getBoundingClientRect(); return b.height < 47.5 || b.width < 43.5; }).map((e) => (e.getAttribute("aria-label") || e.textContent).trim());
      const segs = [...document.querySelectorAll('.segs[data-for="tree"] button')].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect());
      let gap = 99; for (let i = 1; i < segs.length; i++) gap = Math.min(gap, segs[i].left - segs[i - 1].right);
      return { small, gap, n: segs.length };
    });
    check(!ctl.small.length, tag + ": every control is at least 48 px tall" + (ctl.small.length ? ": " + ctl.small.join(", ") : ""));
    check(ctl.n === 4 && ctl.gap >= 7.5, tag + ": one slim row (Hang, Invite, Save, i) with 8 px gaps: " + ctl.gap);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/treefit-idle-${tag}.png` });

    /* holding: drag the bauble; it is drawn above the finger, spots glow, the nearest lights up */
    const gb = await p.$("#tray .grab"), r = await gb.boundingBox();
    /* aim the finger 56 px below a free spot near the middle of the tree (the tree fills up as the suites run) */
    await p.click("#tray .grabbtn"); await p.waitForTimeout(150);
    const aim = await p.evaluate(() => { const b = document.querySelector("#view-tree .treebox").getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height * 0.55;
      return [...document.querySelectorAll("#pTree .spot circle")].map((c) => { const r = c.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }).sort((a, z) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(z[0] - cx, z[1] - cy))[0]; });
    await p.click("#hangMsg"); await p.waitForTimeout(150);
    const tx = aim[0] + 6, ty = aim[1] + 56 + 4;
    await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await p.mouse.down();
    for (let k = 1; k <= 10; k++) await p.mouse.move(r.x + r.width / 2 + (tx - r.x - r.width / 2) * k / 10, r.y + r.height / 2 + (ty - r.y - r.height / 2) * k / 10);
    await p.waitForTimeout(150);
    g = await geo();
    const gh = await p.$eval(".ghost", (e) => e.getBoundingClientRect()).catch(() => null);
    check(g.spots > 10 && g.line === "Drop it on a glowing spot", tag + " holding: spots glow and the line says " + g.line);
    check(gh && gh.bottom < ty - 10, tag + " holding: the bauble is drawn above the finger (ghost bottom " + Math.round(gh && gh.bottom) + ", finger " + Math.round(ty) + ")");
    check((await p.$$eval("#pTree .spot.near", (L) => L.length)) === 1, tag + " holding: the nearest spot lights up");
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/treefit-holding-${tag}.png` });
    await p.mouse.up(); await p.waitForTimeout(1200);
    const n1 = (await mine());
    check(n1 === 1, tag + ": letting go over the tree hangs it");
    check(/^Hung!/.test(await p.textContent("#hangMsg")), tag + ": a passing 'Hung! Look at the TV.' in the line");
    await p.waitForTimeout(3300);
    check((await p.textContent("#hangMsg")).trim() === "2 baubles to hang", tag + ": then the line goes back to: " + (await p.textContent("#hangMsg")).trim());

    /* tap fallback: tap the bauble, then a spot */
    await p.click("#tray .grabbtn"); await p.waitForTimeout(150);
    check((await geo()).spots > 10 && (await p.getAttribute("#tray .grabbtn", "aria-pressed")) === "true", tag + ": tapping the bauble picks it up and shows the spots");
    await p.locator("#pTree .spot").nth(5).click(); await p.waitForTimeout(1200);
    const n2 = (await mine());
    check(n2 === 2 && (await geo()).spots === 0, tag + ": then tapping a spot hangs it and the spots go away");
    /* tap away puts it back */
    await p.click("#tray .grabbtn"); await p.click("#hangMsg"); await p.waitForTimeout(150);
    check((await geo()).spots === 0, tag + ": tapping away puts it back");
    /* the (i) sheet */
    await p.click("#treeInfo"); await p.waitForTimeout(200);
    check(await p.isVisible("#treeSheet") && /earned 3 baubles/.test(await p.textContent("#bCount")), tag + ": the (i) sheet has the earned count: " + await p.textContent("#bCount"));
    await p.keyboard.press("Escape"); await p.waitForTimeout(100);
    check(await p.isHidden("#treeSheet"), tag + ": Escape closes it");
    await ctx.close();
  }
  check(!errs.length, "no page errors" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));
  await br.close();
  console.log(fails ? fails + " tree fit check(s) FAILED" : "All tree fit checks passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
