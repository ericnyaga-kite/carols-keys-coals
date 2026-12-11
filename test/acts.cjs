/* Host switches: each sticker/card activity on or off, plus "Use stickers and cards".
 * Checks the host phone, a guest phone, the TV and tablets, live and after a reload, and Wipe everything.
 *   node test/acts.cjs http://127.0.0.1:8099 "silent night" testhostkey123
 * SHOTS=dir saves screenshots. Leaves everything switched on. */
const { chromium, devices } = require("playwright");
const [BASE = "http://127.0.0.1:8787", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch();
  const errs = [];
  const watch = (p, tag) => {
    p.on("pageerror", (e) => errs.push(tag + ": " + e.message));
    p.on("console", (m) => { if (m.type() === "error" && !/40[13459]|429|ERR_INTERNET_DISCONNECTED|vibrate|Failed to load resource/.test(m.text())) errs.push(tag + ": " + m.text()); });
  };
  const shot = (p, name) => SHOTS ? p.screenshot({ path: SHOTS + "/" + name + ".png" }) : null;
  const visText = (p) => p.evaluate(() => document.body.innerText);

  /* host phone */
  const h = await (await browser.newContext({ ...devices["iPhone 13"] })).newPage(); watch(h, "host");
  await h.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await h.waitForSelector("#welcome:not([hidden])"); await h.click("#wOk");
  await h.goto(BASE + "/?h#host=" + KEY); await h.waitForSelector("#host:not([hidden])", { state: "attached", timeout: 10000 });
  const setAct = async (k, on) => {
    if (!(await h.isVisible("#actTile .sheet"))) { await h.click('#tabs a[data-tab="host"]'); await h.click("#actTile > summary"); }
    const box = h.locator('#acts input[data-act="' + k + '"]');
    if ((await box.isChecked()) !== on) await box.click();
    await h.waitForFunction(([k, on]) => /switched/.test(document.getElementById("actNote").textContent) && document.querySelector('#acts input[data-act="' + k + '"]').checked === on, [k, on], { timeout: 8000 });
  };
  /* start from all on */
  await h.evaluate((k) => fetch("/api/host/acts", { method: "POST", headers: { "X-Host-Key": k, "Content-Type": "application/json" }, body: JSON.stringify({ stickers: true, quest: true, tune: true, charades: true, cheer: true, zones: true, spirit: true }) }), KEY);
  await h.click('#tabs a[data-tab="host"]'); await h.click("#actTile > summary");
  check(/all on/.test(await h.textContent("#actSum")), "host tile says all activities are on by default");
  const n = await h.$$eval("#acts input[data-act]", (l) => l.map((i) => i.dataset.act + ":" + i.checked + ":" + i.getAttribute("role")));
  check(n.length === 7 && n.every((x) => /:true:switch$/.test(x)), "seven switches, all on: " + n.join(" "));
  check(/Use stickers and cards/.test(await h.textContent("#acts")), "master switch is called Use stickers and cards");
  await shot(h, "acts-host-all-on");

  /* guest phone, TV, tablets */
  const g = await (await browser.newContext({ ...devices["Pixel 7"] })).newPage(); watch(g, "guest");
  await g.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await g.waitForSelector("#welcome:not([hidden])"); await g.click("#wOk");
  await g.click('#tabs a[data-tab="play"]'); await g.waitForTimeout(500);
  check(await g.isVisible('.segs[data-for="play"] button[data-seg="zones"]'), "guest sees Sticker zones while on");
  const tctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const menu = await tctx.newPage(); watch(menu, "menu");
  await menu.goto(BASE + "/games/index.html#code=" + encodeURIComponent(CODE) + "&host=" + KEY); await menu.waitForTimeout(1500);
  const tune = await tctx.newPage(); watch(tune, "tune");
  await tune.goto(BASE + "/games/tune.html"); await tune.waitForTimeout(800);
  const zone = await tctx.newPage(); watch(zone, "zone");
  await zone.goto(BASE + "/games/zone.html?zone=garden"); await zone.waitForTimeout(800);
  check(await menu.isVisible('a[href="tune.html"]') && await menu.isVisible('a[href="stickers.html"]'), "tablet menu shows Name That Tune and Number the stickers while on");
  const tv = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(); watch(tv, "tv");
  await tv.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE) + "&host=" + KEY); await tv.waitForSelector("#tvGuests", { timeout: 15000 });

  /* Name That Tune off, with a question open on the phones and TV */
  await h.evaluate((k) => fetch("/api/host/moment", { method: "POST", headers: { "X-Host-Key": k, "Content-Type": "application/json" }, body: JSON.stringify({ game: "tune", options: ["Silent Night", "Jingle Bells"], answer: 0 }) }), KEY);
  await g.click('#tabs a[data-tab="now"]');
  await g.waitForSelector("#joinin:not([hidden])", { timeout: 8000 });
  await tv.waitForSelector("#moment:not([hidden])", { timeout: 8000 });
  await setAct("tune", false);
  await menu.waitForSelector('a[href="tune.html"]', { state: "hidden", timeout: 8000 });
  check(true, "tune off: gone from the tablet menu at once");
  await tune.waitForSelector("#actoff:not([hidden])", { timeout: 8000 });
  check(/Name That Tune is switched off/.test(await tune.textContent("#actoff")) && await tune.isVisible("#actoff a[href='index.html']"), "tune off: an open tune tablet says so, with Back to the games");
  await shot(tune, "acts-tablet-tune-off");
  await g.waitForSelector("#joinin", { state: "hidden", timeout: 8000 }); check(true, "tune off: its open question leaves the phones");
  await tv.waitForSelector("#moment", { state: "hidden", timeout: 8000 }); check(true, "tune off: and leaves the TV");
  check(await h.isHidden("#hgTile"), "tune off: host Name That Tune tile is hidden");
  const r409 = await h.evaluate((k) => fetch("/api/host/moment", { method: "POST", headers: { "X-Host-Key": k, "Content-Type": "application/json" }, body: JSON.stringify({ game: "tune", options: ["a", "b"] }) }).then((r) => r.status), KEY);
  check(r409 === 409, "tune off: server refuses a new tune question");
  check(/1 off/.test(await h.textContent("#actSum")), "host tile counts what is off: " + await h.textContent("#actSum"));

  /* Sticker zones off */
  await setAct("zones", false);
  await g.click('#tabs a[data-tab="play"]'); await g.waitForTimeout(500);
  check(await g.isHidden('.segs[data-for="play"] button[data-seg="zones"]') && await g.isHidden("#zonesCard"), "zones off: guest Play tab has no zones");
  check((await g.getAttribute('.segs[data-for="play"] button[aria-pressed="true"]', "data-seg")) !== "zones", "zones off: Play opens on another section");
  await shot(g, "acts-guest-play-zones-off");
  await zone.waitForSelector("#actoff:not([hidden])", { timeout: 8000 }); check(true, "zones off: an open zone tablet says so");
  check(await menu.isHidden("h2.zh") && await menu.isHidden('a[href^="zone.html"]'), "zones off: zone tablets gone from the menu");
  const z409 = await g.evaluate(() => fetch("/api/me/zone", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: "PIANO" }) }).then((r) => r.status));
  check(z409 === 409, "zones off: typed zone code is refused");

  /* quest, charades, cheer off */
  await h.evaluate((k) => fetch("/api/host/quest", { method: "POST", headers: { "X-Host-Key": k, "Content-Type": "application/json" }, body: JSON.stringify({ found: 1, total: 4, lines: ["a"] }) }), KEY);
  for (const k of ["quest", "charades", "cheer"]) await setAct(k, false);
  check(await menu.isHidden('a[href="quest.html"]') && await menu.isHidden('a[href="charades.html"]') && await menu.isHidden('a[href="applause.html"]'), "quest, charades, cheer off: gone from the menu");
  check(await menu.isVisible("#allOff"), "every game off: the menu says so instead of showing nothing");
  await shot(menu, "acts-menu-all-off");
  check((await g.evaluate(() => fetch("/api/state").then((r) => r.json()))).quest === null, "quest off: quest progress cleared from phones");
  const c409 = await h.evaluate((k) => fetch("/api/host/clap", { method: "POST", headers: { "X-Host-Key": k, "Content-Type": "application/json" }, body: JSON.stringify({ n: 1 }) }).then((r) => r.status), KEY);
  check(c409 === 409, "cheer off: tablet cheers refused (phone Cheer still works)");
  check((await g.evaluate(() => fetch("/api/cheer", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).then((r) => r.status))) === 200, "phone Cheer button still works with Room Cheer off");

  /* a reload keeps it: tablet and phone */
  await menu.reload(); await menu.waitForTimeout(1200);
  check(await menu.isHidden('a[href="tune.html"]'), "tablet menu still hides tune after a reload");
  await g.reload(); await g.waitForTimeout(1200); await g.click('#tabs a[data-tab="play"]'); await g.waitForTimeout(500);
  check(await g.isHidden('.segs[data-for="play"] button[data-seg="zones"]'), "guest phone still hides zones after a reload");
  /* offline reload on the tablet: the last switches are kept on the tablet */
  await tctx.setOffline(true); await tune.reload().catch(() => {}); await tune.waitForTimeout(800);
  check(await tune.isVisible("#actoff").catch(() => false), "tablet reloaded with no Wi-Fi still knows tune is off");
  await tctx.setOffline(false);

  /* everything back on, then stickers and cards off */
  for (const k of ["tune", "zones", "quest", "charades", "cheer"]) await setAct(k, true);
  await setAct("stickers", false);
  await menu.reload(); await menu.waitForTimeout(1200);
  const mt = await visText(menu);
  check(await menu.isHidden('a[href="stickers.html"]') && await menu.isHidden("#test"), "stickers off: no numbering page or sticker test on the menu");
  check(!/sticker|on the reader|slap|wave/i.test(mt), "stickers off: the tablet menu never mentions stickers or the reader" + (/sticker|reader|slap|wave/i.test(mt) ? ": " + (mt.match(/.{0,40}(sticker|reader|slap|wave).{0,40}/i) || [""])[0] : ""));
  await shot(menu, "acts-menu-nostickers");
  for (const pg of ["quest", "tune", "charades", "applause"]) {
    const p = await tctx.newPage(); watch(p, pg); await p.goto(BASE + "/games/" + pg + ".html"); await p.waitForTimeout(600);
    const t = await visText(p);
    check(!/sticker|on the reader|slap|wave|hold the tablet/i.test(t), "stickers off: " + pg + " never asks for a sticker" + (/sticker|reader|slap|wave|hold the tablet/i.test(t) ? ": " + (t.match(/.{0,40}(sticker|reader|slap|wave|hold the tablet).{0,40}/i) || [""])[0] : ""));
    if (pg === "quest") check(await p.isVisible(".star"), "stickers off: quest stars are tappable boxes");
    if (pg === "tune") check(await p.isVisible(".team"), "stickers off: tune team boxes are there to tap");
    if (pg === "charades") check(await p.isVisible("#draw"), "stickers off: charades has Draw a card");
    if (pg === "applause") check(await p.isVisible("#clap"), "stickers off: Room Cheer has the big button");
    await shot(p, "acts-nostickers-" + pg);
    await p.close();
  }
  await zone.reload(); await zone.waitForTimeout(800);
  check(await zone.isHidden("#actoff") && await zone.isVisible("#pad button"), "stickers off: zone tablet shows the number pad open");
  check(!/sticker|card here|hold your/i.test(await visText(zone)), "stickers off: zone tablet never asks for a sticker");
  await zone.click('#pad button[data-k="7"]'); await zone.click('#pad button[data-k="Go"]'); await zone.waitForTimeout(600);
  check(/Number 7/.test(await zone.textContent("#who")), "stickers off: a typed number shows its surprise as Number 7");
  await shot(zone, "acts-nostickers-zone");
  /* tags are ignored on the tablet */
  const ignored = await tune.evaluate(() => { let hit = 0; CKC.onTag(() => hit++); CKC.emit("E2800001", -30, "uhf"); return hit; });
  check(ignored === 0, "stickers off: sticker reads are ignored by the games");
  await g.click('#tabs a[data-tab="play"]'); await g.waitForTimeout(400);
  await g.click('.segs[data-for="play"] button[data-seg="zones"]'); await g.waitForTimeout(300);
  check(await g.isVisible("#zoneCode") && await g.isHidden("#famForm") && /Zones/.test(await g.textContent('.segs[data-for="play"] button[data-seg="zones"]')), "stickers off: guest Zones shows only the typed code");
  check(!/sticker/i.test(await g.innerText("#zonesCard")), "stickers off: guest zones card doesn't mention stickers");
  await shot(g, "acts-guest-nostickers");

  /* Wipe everything keeps the switches */
  await h.evaluate((k) => fetch("/api/host/wipe", { method: "POST", headers: { "X-Host-Key": k, "Content-Type": "application/json" }, body: "{}" }), KEY);
  await h.waitForTimeout(600);
  check((await h.evaluate(() => fetch("/api/state").then((r) => r.json()))).acts.stickers === false, "Wipe everything keeps the switches");
  await h.goto(BASE + "/?h2#now"); await h.waitForTimeout(800);
  await setAct("stickers", true);
  await shot(h, "acts-host-sheet");
  check((await h.evaluate(() => fetch("/api/state").then((r) => r.json()))).acts.stickers === true, "switched back on");

  check(!errs.length, "no page errors" + (errs.length ? ": " + errs.slice(0, 5).join(" | ") : ""));
  await browser.close();
  console.log(fails ? fails + " failed" : "all switch checks passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
