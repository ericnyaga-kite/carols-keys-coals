/* The Tree tab after the event day: the tree comes first (visible without scrolling on a 390x844 phone), with the
 * Hang / Invite / Save row and the (i) button above it; the "Encore" card lives in the (i) sheet: "Keep sharing
 * until Sat 19 Dec", hang your baubles, invite someone, ask the host, and nothing about games starting.
 * On the event day the full "How to earn a bauble" card stays above the tree.
 *   node test/encorecard.cjs GLOW_BASE DAY_BASE CODE      (GLOW_BASE: a server whose day is 13 to 19 Dec) */
const { chromium, devices } = require("playwright");
const [GLOW = "http://127.0.0.1:8097", DAY = "http://127.0.0.1:8096", CODE = "silent night"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
const shift = (iso) => `(() => { const at = ${Date.parse(iso)}; const D = Date, OFF = at - D.now(); function F(...a) { if (!new.target) return new D(D.now() + OFF).toString(); return a.length ? new D(...a) : new D(D.now() + OFF); }
  F.prototype = D.prototype; F.now = () => D.now() + OFF; F.UTC = D.UTC; F.parse = D.parse; Object.setPrototypeOf(F, D); window.Date = F; })();`;
(async () => {
  const br = await chromium.launch(), errs = [];
  async function phone(base, iso) {
    const ctx = await br.newContext({ ...devices["iPhone 13"], viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(() => { try { localStorage.setItem("ckc-tour", "1"); } catch (e) {} });
    await ctx.addInitScript(shift(iso));
    const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(base + "/#code=" + encodeURIComponent(CODE)); await p.waitForSelector("#welcome:not([hidden])");
    await p.click("#wOk"); await p.waitForTimeout(600);
    await p.goto(base + "/#tree"); await p.waitForTimeout(900);
    return p;
  }
    const visible = (p, sel) => p.isVisible(sel);

  for (const iso of ["2026-12-13T10:00:00+03:00", "2026-12-15T19:00:00+03:00"]) {
    const p = await phone(GLOW, iso), d = iso.slice(0, 10);
    check((await p.getAttribute("body", "data-stage")) === "glow", d + ": the page is in the Encore");
    await p.click("#treeInfo"); await p.waitForTimeout(200);
    check(await visible(p, "#earnCard") && (await p.textContent("#earnT")).trim() === "Encore", d + ": the (i) sheet's card is headed Encore");
    check((await p.textContent("#earnSub")).trim() === "Keep sharing until Sat 19 Dec", d + ": with Keep sharing until Sat 19 Dec");
    const shown = await p.$$eval("#earnCard > .earnlist > li", (L) => L.filter((li) => !li.hidden).map((li) => li.textContent.trim()));
    check(shown.length === 3 && /^Hang your baubles/.test(shown[0]) && /^Invite someone.*up to 12/.test(shown[1]) && /^Ask the host/.test(shown[2]), d + ": three short lines: " + shown.map((x) => x.split(".")[0]).join(" | "));
    const txt = await p.evaluate(() => document.getElementById("earnCard").innerText);
    check(!/pop up|starts one|Name That Tune/i.test(txt) && !(await visible(p, "#earnGames")), d + ": nothing about games starting, no How games work button");
    check(await p.evaluate(() => !!document.getElementById("earnCard").closest("#treeSheet")), d + ": the card lives in the (i) sheet, not on the tree page");
    await p.click("#treeSheetX"); await p.waitForTimeout(150);
    const tb = await p.$eval("#view-tree .treebox", (e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: r.height }; });
    const seen = Math.min(844, tb.bottom) - Math.max(0, tb.top);
    check(tb.top < 844 * 0.45 && seen >= Math.min(tb.h, 844 - tb.top) - 1 && seen > 300, d + ": the tree is on screen without scrolling (top " + Math.round(tb.top) + ", " + Math.round(seen) + " px showing of " + Math.round(tb.h) + ")");
    const segs = await p.$$eval('nav.segs[data-for="tree"] button', (B) => B.map((b) => [b.textContent.trim() || b.getAttribute("aria-label"), b.getBoundingClientRect().bottom]));
    check(segs.length === 4 && segs.every((s) => s[1] <= tb.top + 1), d + ": " + segs.map((s) => s[0]).join(", ") + " sit above the tree"); // Hang, Invite, Save and the (i) button
    check(/Encore until Sat 19 Dec/.test(await p.textContent("header, .ribbon").catch(() => "")) || /Encore until Sat 19 Dec/.test(await p.evaluate(() => document.body.innerText)), d + ": the header says Encore until Sat 19 Dec");
    if (SHOTS) await p.screenshot({ path: SHOTS + "/encore-tree-" + d + ".png" });
    await p.context().close();
  }

  /* the event day: the full card, above the tree */
  const q = await phone(DAY, "2026-12-12T16:30:00+03:00");
  await q.click("#treeInfo"); await q.waitForTimeout(200);
  check((await q.textContent("#earnT")).trim() === "How to earn a bauble", "event day: How to earn a bauble");
  check(await visible(q, "#earnGame") && /pop up on your Now screen/.test(await q.textContent("#earnGame")), "event day: the games line is there");
  check(await visible(q, "#earnGames") && !(await visible(q, "#earnSub")) && !(await visible(q, "#earnHang")), "event day: How games work button, no Encore lines");
  check(await q.evaluate(() => !!document.getElementById("earnCard").closest("#treeSheet")), "event day: the card is in the (i) sheet too");
  if (SHOTS) await q.screenshot({ path: SHOTS + "/encore-tree-eventday.png" });

  check(!errs.length, "no page errors" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));
  await br.close();
  console.log(fails ? fails + " Encore card check(s) FAILED" : "All Encore card checks passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
