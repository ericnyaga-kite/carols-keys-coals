/* Camera looks: every colour and frame on a small Android-sized phone (360x560), each one different,
 * and switching stays quick on a slow phone. It also checks the props tray (camera-props.cjs).
 *   node test/camera.cjs http://127.0.0.1:8099 "silent night" testhostkey123
 * SHOTS=dir saves screenshots. */
const { chromium } = require("playwright");
const path = require("path");
const [BASE = "http://127.0.0.1:8787", CODE = "silent night"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
const FX = path.join(__dirname, "fixtures");
let fails = 0;
const tab = async (p, g) => { if (await p.isVisible('#phTabs')) await p.click(`#phTabs button[data-g="${g}"]`); };
global.tab = tab;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
(async () => {
  const br = await chromium.launch(), errs = [];
  const ctx = await br.newContext({ viewport: { width: 360, height: 560 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  const shot = (name) => SHOTS ? p.screenshot({ path: SHOTS + "/" + name + ".png" }) : null;
  await p.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await p.waitForSelector("#welcome:not([hidden])"); await p.click("#wOk");
  await p.goto(BASE + "/#photos"); await p.waitForTimeout(400);
  const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.click("#phCamBtn")]);
  await fc.setFiles(path.join(FX, "face.jpg"));
  await p.waitForFunction(() => document.getElementById("phCv").width > 0 && document.querySelectorAll("#phFilters button").length > 0);
  const filters = await p.$$eval("#phFilters button", (b) => b.map((x) => x.textContent));
  const frames = await p.$$eval("#phFrames button", (b) => b.map((x) => x.textContent));
  const want = ["Cocoa", "Snowy day", "Starlight", "Black and white", "Vintage card", "Golden hour"];
  check(want.every((n) => filters.includes(n)) && filters.length === 12, "12 colours, including the six new ones: " + filters.join(", "));
  const wantF = ["Candy cane", "Wreath corners", "Ornament strip", "Polaroid", "Gift ribbon"];
  check(wantF.every((n) => frames.includes(n)) && frames.length === 10, "10 frames, including the five new ones: " + frames.join(", "));
  const sum = () => p.evaluate(() => { const c = document.getElementById("phCv"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 400) s += d[i] * 3 + d[i + 1] * 5 + d[i + 2] * 7; return s; });
  const seen = new Set();
  for (const n of filters) { await tab(p, 'f'); await p.click(`#phFilters button:text-is("${n}")`); seen.add(await sum()); }
  check(seen.size === filters.length, "every colour looks different (" + seen.size + " of " + filters.length + ")");
  const fseen = new Set();
  for (const n of frames) { await tab(p, 'fr'); await p.click(`#phFrames button:text-is("${n}")`); fseen.add(await sum()); if (wantF.includes(n)) await shot("camera-frame-" + n.toLowerCase().replace(/\W+/g, "-")); }
  check(fseen.size === frames.length, "every frame looks different (" + fseen.size + " of " + frames.length + ")");
  /* the picker stays one 360px row you can swipe, and the buttons stay on screen */
  await tab(p, "f");
  const row = await p.$eval("#phFilters", (e) => ({ w: e.clientWidth, sw: e.scrollWidth, oy: e.scrollHeight - e.clientHeight }));
  const vw = await p.evaluate(() => document.documentElement.scrollWidth);
  check(row.sw > row.w && row.oy <= 2 && vw <= 360, "colours scroll sideways in one row; the page itself does not get wider (" + vw + " px)");
  check(await p.isVisible("#phSave") && (await p.$eval("#phSave", (e) => e.getBoundingClientRect().bottom)) <= 560 + 1 || (await p.$eval(".phctl", (e) => e.scrollHeight > e.clientHeight)), "Save stays reachable on a 560px-tall phone");
  const rights = await p.$$eval(".phctl .row button:not([hidden])", (b) => b.map((x) => Math.round(x.getBoundingClientRect().right)));
  check(rights.length >= 2 && rights.every((r) => r <= 360), "Save, Add and Cancel all fit across a 360px phone: right edges " + rights.join(", "));
  for (const [f, fr] of [["Cocoa", "Wreath corners"], ["Snowy day", "Candy cane"], ["Golden hour", "Polaroid"], ["Black and white", "Ornament strip"], ["Starlight", "Gift ribbon"], ["Vintage card", "No frame"]]) {
    await tab(p, 'f'); await p.click(`#phFilters button:text-is("${f}")`); await tab(p, 'fr'); await p.click(`#phFrames button:text-is("${fr}")`); await p.waitForTimeout(60);
    await shot("camera-" + f.toLowerCase().replace(/\W+/g, "-") + "-" + fr.toLowerCase().replace(/\W+/g, "-"));
  }
  /* a slow phone: 4x CPU. Changing frame reuses the coloured picture; changing colour re-colours once */
  const cdp = await ctx.newCDPSession(p); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const t = await p.evaluate(async () => {
    const fr = [].slice.call(document.querySelectorAll("#phFrames button")), fl = [].slice.call(document.querySelectorAll("#phFilters button"));
    const time = (b) => { const t0 = performance.now(); b.click(); return performance.now() - t0; };
    const a = fr.map(time).sort((x, y) => x - y), b = fl.slice(1).map(time).sort((x, y) => x - y);
    return { frameMax: a[a.length - 1], colourMed: b[b.length >> 1], colourMax: b[b.length - 1] };
  });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  check(t.frameMax < 100, "4x slower phone: a new frame shows in " + Math.round(t.frameMax) + " ms at most");
  check(t.colourMax < 600, "4x slower phone: a new colour shows in " + Math.round(t.colourMed) + " ms (worst " + Math.round(t.colourMax) + " ms)");
  await require("./camera-props.cjs")(p, ctx, check, shot);
  /* the saved photo is full size with the look baked in */
  await tab(p, 'f'); await p.click('#phFilters button:text-is("Golden hour")'); await tab(p, 'fr'); await p.click('#phFrames button:text-is("Polaroid")');
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#phSave")]);
  const fp = await dl.path(), buf = require("fs").readFileSync(fp);
  const dim = await p.evaluate(async (b64) => { const im = new Image(); im.src = "data:image/jpeg;base64," + b64; await im.decode(); const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const x = c.getContext("2d"); x.drawImage(im, 0, 0); const d = x.getImageData(Math.round(im.width / 2), im.height - 20, 1, 1).data; return [im.width, im.height, d[0], d[1], d[2]]; }, buf.toString("base64"));
  check(dim[0] === 1200 && dim[1] === 1500 && dim[2] > 240 && dim[3] > 240, "Save to my phone keeps full size with the frame baked in: " + dim.slice(0, 2).join("x") + ", polaroid white at the bottom");
  check(!errs.length, "no page errors" + (errs.length ? ": " + errs.join(" | ") : ""));
  await br.close();
  console.log(fails ? fails + " failed" : "All camera checks passed"); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
