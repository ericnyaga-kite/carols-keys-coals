/* v57: guests pick each bauble's colour. The server keeps a checked colour with each hung bauble; the phone, the TV
 * and the saved tree picture draw it; the team stays as a small mark; old baubles (no colour) keep their team colour;
 * the Encore gold ribbon is still drawn (red on a gold bauble).
 *   node test/colours.cjs http://127.0.0.1:8099 "silent night" testhostkey123 */
const { chromium, devices } = require("playwright");
const [BASE = "http://127.0.0.1:8787", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
const H = (p, b) => fetch(BASE + p, { method: "POST", headers: { "X-Host-Key": KEY, "Content-Type": "application/json" }, body: JSON.stringify(b || {}) }).then((r) => r.json().catch(() => ({})));
(async () => {
  const br = await chromium.launch(), errs = [];
  await H("/api/host/wipe", {}); await H("/api/host/now", { now: -1 });
  async function guest(w, h) {
    const ctx = await br.newContext({ ...devices["iPhone 13"], viewport: { width: w || 390, height: h || 844 } });
    await ctx.addInitScript(() => { try { localStorage.setItem("ckc-tour", "1"); } catch (e) {} });
    const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await p.waitForSelector("#welcome:not([hidden])");
    await p.click("#wOk"); await p.waitForTimeout(500);
    return p;
  }
  const me = (p) => p.evaluate(() => fetch("/api/me").then((r) => r.json()).then((j) => j.me || j));
  const hang = (p, body) => p.evaluate((b) => fetch("/api/hang", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ s: r.status, j: await r.json().catch(() => null) })), body);
  const state = () => fetch(BASE + "/api/state", { headers: { "X-Host-Key": KEY } }).then((r) => r.json());

  /* the server */
  const a = await guest();
  const na = (await me(a)).nick;
  await H("/api/host/bauble", { nick: na }); await H("/api/host/bauble", { nick: na }); await H("/api/host/bauble", { nick: na });
  for (const bad of ["teal", "<b>red</b>", "RED", 7, "red ", "url(#x)"]) check((await hang(a, { spot: 1, colour: bad })).s === 400, "the server refuses colour " + JSON.stringify(bad));
  check(!(await state()).tree[1], "and nothing was hung for a refused colour");
  const ok = await hang(a, { spot: 1, colour: "purple" });
  check(ok.s === 200, "a listed colour is accepted");
  const st = await state();
  check(st.tree[1] && st.tree[1].colour === "purple" && st.tree[1].team === (await me(a)).team, "the colour comes back in /api/state, with the team kept: " + JSON.stringify(st.tree[1]));
  const old = await hang(a, { spot: 3 });
  check(old.s === 200 && !("colour" in (await state()).tree[3]), "an older phone that sends no colour still hangs (team colour)");

  /* the phone: colour chips in the tray */
  await a.goto(BASE + "/#tree"); await a.waitForTimeout(800);
  const chips = await a.$$eval("#tray .bcol", (B) => B.map((b) => [b.getAttribute("aria-label"), b.getBoundingClientRect().width, b.getBoundingClientRect().height]));
  check(chips.length === 8 && chips.map((c) => c[0]).join(",") === "Red,Gold,Blue,Silver,Green,Purple,White,Pink", "eight colour chips, named for screen readers: " + chips.map((c) => c[0]).join(","));
  check(chips.every((c) => c[1] >= 47.5 && c[2] >= 47.5), "each chip is at least 48 px");
  check((await a.$$eval("#tray .bcol[aria-pressed=true]", (B) => B.length)) === 1, "one chip shows as picked (the rotating default)");
  await a.click('#tray .bcol[aria-label="Blue"]');
  check((await a.getAttribute("#tray .grab g[data-colour]", "data-colour")) === "blue", "picking Blue turns the tray bauble blue");
  await a.reload(); await a.waitForTimeout(800); await a.goto(BASE + "/#tree"); await a.waitForTimeout(500);
  check((await a.getAttribute('#tray .bcol[aria-label="Blue"]', "aria-pressed")) === "true", "the choice is remembered on the phone");
  if (SHOTS) await a.screenshot({ path: SHOTS + "/colours-tray-390.png" });
  const spot = await a.evaluate(() => { const st = CKCTree.SPOTS; for (let i = 10; i < st.length; i++) if (!document.querySelector('#pTree [data-spot="' + i + '"]')) return i; return 20; });
  await a.evaluate((s) => window.__hang = s, spot);
  const tapped = await a.evaluate(() => { const g = document.querySelectorAll("#pTree .spot, #pTree [data-free]"); if (g.length) { g[0].dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); g[0].dispatchEvent(new MouseEvent("click", { bubbles: true })); return g.length; } return 0; });
  await a.waitForTimeout(1200);
  const blue = Object.values((await state()).tree).filter((b) => b.colour === "blue").length;
  check(tapped > 0 && blue === 1, "tapping a glowing spot hangs a blue bauble (" + tapped + " free spots)");
  check((await a.$$eval('#pTree g[data-colour="blue"]', (L) => L.length)) >= 1 && (await a.$$eval('#pTree g[data-colour="purple"]', (L) => L.length)) === 1 && (await a.$$eval('#pTree g[data-colour="team"]', (L) => L.length)) === 1, "the phone's tree draws blue, purple, and the old one in its team colour");

  /* a guest who never picks still gets variety */
  const b = await guest(320, 568);
  const nb = (await me(b)).nick;
  await H("/api/host/bauble", { nick: nb }); await H("/api/host/bauble", { nick: nb });
  await b.goto(BASE + "/#tree"); await b.waitForTimeout(800);
  const over = await b.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const small = await b.$$eval("#tray .bcol", (B) => B.filter((x) => x.getBoundingClientRect().width < 47.5).length);
  check(!over && small === 0, "320 px: the chips wrap, nothing runs off the side, every chip 48 px");
  if (SHOTS) await b.screenshot({ path: SHOTS + "/colours-tray-320.png" });
  const c1 = await b.getAttribute("#tray .bcol[aria-pressed=true]", "data-colour");
  for (let k = 0; k < 2; k++) {
    await b.evaluate(() => { const g = document.querySelector("#pTree .spot, #pTree [data-free]"); g.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); g.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    await b.waitForTimeout(1300);
  }
  const mine = Object.values((await state()).tree).filter((x) => x.nick === nb).map((x) => x.colour);
  check(mine.length === 2 && mine[0] && mine[1] && mine[0] !== mine[1] && mine.includes(c1), "without picking, two baubles get two different colours: " + mine.join(", "));

  /* the TV */
  const tv = await (await br.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  tv.on("pageerror", (e) => errs.push("tv: " + e.message));
  await tv.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE) + "&host=" + encodeURIComponent(KEY)); await tv.waitForTimeout(2500);
  const tvc = await tv.$$eval("g[data-colour]", (L) => L.map((g) => g.getAttribute("data-colour")));
  check(tvc.includes("purple") && tvc.includes("blue") && tvc.includes("team") && mine.every((c) => tvc.includes(c)), "the TV draws each bauble in its colour, the old one in its team colour: " + tvc.join(","));
  const fills = await tv.$$eval('g[data-colour="purple"] circle', (L) => L.map((c) => c.getAttribute("fill")).join(" "));
  check(/sph[a-z]*purple/.test(fills), "purple uses its own shading");
  if (SHOTS) await tv.screenshot({ path: SHOTS + "/colours-tv.png" });

  /* the saved tree picture */
  const xml = await a.evaluate(() => new Promise((res) => {
    const S = XMLSerializer.prototype.serializeToString; let out = "";
    XMLSerializer.prototype.serializeToString = function (n) { const x = S.call(this, n); if (/data-colour/.test(x)) out = x; return x; };
    fetch("/api/state").then((r) => r.json()).then((s) => CKCTree.picture(s, {})).then(() => res(out), () => res(out));
  }));
  check(/data-colour="purple"/.test(xml) && /data-colour="blue"/.test(xml) && /data-colour="team"/.test(xml) && /url\(#sphsnappurple\)/.test(xml), "the saved tree picture draws the colours too");

  /* team mark: dark ink on a pale bauble, and the Encore ribbon red on gold */
  const ink = await a.evaluate(() => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); document.body.appendChild(s); CKCTree.bauble(s, "t1", 2, "white"); const w = s.innerHTML; CKCTree.bauble(s, "t2", 2, "red"); const r = s.innerHTML; s.remove(); return [/#5b6676/.test(w), /stroke="#fff"/.test(r)]; });
  check(ink[0] && ink[1], "the team mark is slate on a white bauble and white on a red one");

  check(!errs.length, "no page errors" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));
  await H("/api/host/wipe", {});
  await br.close();
  console.log(fails ? fails + " colour check(s) FAILED" : "All colour checks passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
