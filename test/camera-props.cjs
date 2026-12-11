/* Props tray checks, run from camera.cjs with PROPS=1: tap to add, drag with one finger, pinch with two
 * (real touch events through Chromium's DevTools protocol), Clear, smooth on a slow phone, baked into the saved photo. */
module.exports = async function (p, ctx, check, shot) {
  const cdp = await ctx.newCDPSession(p);
  const touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map((t, i) => ({ x: t[0], y: t[1], id: i + 1, radiusX: 4, radiusY: 4, force: 1 })) });
  const placed = () => p.evaluate(() => ckcPhotos.placed());
  const box = () => p.$eval("#phCv", (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  await tab(p, 'f'); await p.click('#phFilters button:text-is("Original")'); await tab(p, 'fr'); await p.click('#phFrames button:text-is("No frame")');
  const names = await p.$$eval("#phProps .propchip", (b) => b.map((x) => x.textContent.trim()));
  const want = ["Santa hat", "Reindeer antlers", "Snowy beard", "Red nose", "Star glasses", "Bauble crown", "Mistletoe", "Snowflakes"];
  check(want.every((n) => names.includes(n)) && names.length === 8, "props tray has all eight: " + names.join(", "));
  check(!(await p.isVisible("#phPropClr")), "no Clear button until a prop is added");
  const sum = () => p.evaluate(() => { const c = document.getElementById("phCv"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 400) s += d[i] * 3 + d[i + 1] * 5 + d[i + 2] * 7; return s; });
  const before = await sum();
  await tab(p, 'pr'); await p.tap('#phProps button[data-prop="hat"]');
  let L = await placed();
  check(L.length === 1 && L[0].id === "hat" && (await sum()) !== before && await p.isVisible("#phPropClr"), "tap Santa hat: it appears on the photo, with a Clear button");
  /* drag with one finger */
  let b = await box(); const hx = b.x + L[0].x * b.w, hy = b.y + L[0].y * b.h;
  await touch("touchStart", [[hx, hy]]); for (let i = 1; i <= 8; i++) await touch("touchMove", [[hx + i * 4, hy + i * 5]]); await touch("touchEnd", []);
  await p.waitForTimeout(80); let M = await placed();
  check(Math.abs((M[0].x - L[0].x) * b.w - 32) < 3 && Math.abs((M[0].y - L[0].y) * b.h - 40) < 3, "drag with a finger moves it (" + Math.round((M[0].x - L[0].x) * b.w) + ", " + Math.round((M[0].y - L[0].y) * b.h) + " px)");
  /* pinch apart and turn with two fingers */
  const cx = b.x + M[0].x * b.w, cy = b.y + M[0].y * b.h, s0 = M[0].s, r0 = M[0].r;
  const ring = (d, a) => [[cx - Math.cos(a) * d, cy - Math.sin(a) * d], [cx + Math.cos(a) * d, cy + Math.sin(a) * d]];
  await touch("touchStart", ring(20, 0)); for (let i = 1; i <= 10; i++) await touch("touchMove", ring(20 + i * 2, i * Math.PI / 60)); await touch("touchEnd", []);
  await p.waitForTimeout(80); const P = (await placed())[0];
  check(Math.abs(P.s / s0 - 2) < 0.1 && Math.abs((P.r - r0) * 180 / Math.PI - 30) < 3, "pinch with two fingers: twice the size (" + (P.s / s0).toFixed(2) + "x) and turned " + Math.round((P.r - r0) * 180 / Math.PI) + " degrees");
  /* tap an empty spot: the chosen prop goes there */
  await tab(p, 'pr'); await p.tap('#phProps button[data-prop="beard"]'); b = await box();
  await touch("touchStart", [[b.x + b.w * 0.1, b.y + b.h * 0.95]]); await touch("touchEnd", []); await p.waitForTimeout(80);
  const B2 = (await placed()).find((q) => q.id === "beard");
  check(Math.abs(B2.x - 0.1) < 0.02 && Math.abs(B2.y - 0.95) < 0.02, "tap an empty spot: the chosen prop jumps there");
  /* a full face of props for the screenshots */
  await p.evaluate(() => document.querySelector("#phProps").scrollLeft = 0);
  for (const id of ["nose", "glasses", "mistletoe"]) { await tab(p, 'pr'); await p.tap(`#phProps button[data-prop="${id}"]`); }
  await p.evaluate(() => { const L = ckcPhotos.placed(); }); // positions as placed
  await tab(p, 'fr'); await p.click('#phFrames button:text-is("Wreath corners")'); await p.waitForTimeout(80);
  await shot("camera-props");
  await tab(p, "fr"); await p.click('#phFrames button:text-is("Wreath corners")');
  /* smooth on a slow phone: drag frames at 4x CPU */
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  b = await box(); L = await placed(); const g = L[L.length - 1], gx = b.x + g.x * b.w, gy = b.y + g.y * b.h;
  await p.evaluate(() => { window.__ft = []; let last = performance.now(); (function f(t) { window.__ft.push(t - last); last = t; if (window.__ft.length < 400) window.__ftR = requestAnimationFrame(f); })(performance.now()); });
  await touch("touchStart", [[gx, gy]]); for (let i = 1; i <= 40; i++) { await touch("touchMove", [[gx - i * 2, gy + i]]); } await touch("touchEnd", []);
  const ft = await p.evaluate(() => { cancelAnimationFrame(window.__ftR); const d = window.__ft.slice(2).sort((a, b) => a - b); return { med: d[d.length >> 1], p95: d[Math.floor(d.length * 0.95)] }; });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  check(ft.p95 < 50, "4x slower phone: dragging redraws every frame (median " + ft.med.toFixed(1) + " ms, p95 " + ft.p95.toFixed(1) + " ms)");
  /* baked into the saved photo, without the dashed guide */
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#phSave")]);
  const buf = require("fs").readFileSync(await dl.path());
  const hat = (await placed()).find((q) => q.id === "hat");
  const px = await p.evaluate(async ([b64, x, y]) => { const im = new Image(); im.src = "data:image/jpeg;base64," + b64; await im.decode(); const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const k = c.getContext("2d"); k.drawImage(im, 0, 0); const d = k.getImageData(Math.round(x * im.width), Math.round(y * im.height), 1, 1).data; return [im.width, d[0], d[1], d[2]]; }, [buf.toString("base64"), hat.x, hat.y]);
  check(px[0] === 1200 && px[1] > 150 && px[2] < 80 && px[3] < 80, "the saved photo has the hat in it, at full size (red " + px.slice(1).join(",") + " where the hat sits)");
  /* tidy arrangements for the report */
  await p.evaluate(() => ckcPhotos.setPlaced([{ id: "hat", x: 0.52, y: 0.33, s: 52, r: 0.12 }, { id: "glasses", x: 0.5, y: 0.48, s: 40 }, { id: "nose", x: 0.5, y: 0.54, s: 6 }, { id: "snow", x: 0.5, y: 0.2, s: 90 }]));
  await tab(p, "fr"); await p.click('#phFrames button:text-is("Candy cane")'); await tab(p, "pr"); await shot("camera-props-demo1");
  await p.evaluate(() => ckcPhotos.setPlaced([{ id: "antlers", x: 0.5, y: 0.3, s: 70 }, { id: "beard", x: 0.5, y: 0.66, s: 46 }, { id: "crown", x: 0.5, y: 0.34, s: 30 }, { id: "mistletoe", x: 0.82, y: 0.12, s: 26 }]));
  await tab(p, "fr"); await p.click('#phFrames button:text-is("Polaroid")'); await tab(p, "pr"); await shot("camera-props-demo2");
  await tab(p, "pr"); await p.tap("#phPropClr"); await p.waitForTimeout(60);
  check((await placed()).length === 0 && !(await p.isVisible("#phPropClr")), "Clear takes every prop off");
  await shot("camera-props-tray");
};
