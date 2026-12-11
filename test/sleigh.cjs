/* Reindeer and Santa's sleigh on the TV: cheer and milestone triggers, one a minute at most, never over a
 * performance, never over the title, the host's button (two taps while someone plays), reduced motion,
 * "Listen for a cheer" (loudness only) and what the host sees when the TV has no microphone.
 *   node test/sleigh.cjs http://127.0.0.1:8099 "silent night" testhostkey123   (SHOTS=dir) */
const { chromium } = require("playwright");
const [BASE = "http://127.0.0.1:8787", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
const SAT = (hm) => new Date("2026-12-12T" + hm + ":00+03:00");
const H = (p, b) => fetch(BASE + p, { method: "POST", headers: { "X-Host-Key": KEY, "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json());
/* a stand-in microphone: an oscillator whose loudness the test sets (window.__mic) */
const FAKE_MIC = `navigator.mediaDevices.getUserMedia = function () {
  const ac = new AudioContext(), o = ac.createOscillator(), g = ac.createGain(), d = ac.createMediaStreamDestination();
  o.type = "sawtooth"; o.frequency.value = 220; g.gain.value = 0.004; o.connect(g); g.connect(d); o.start();
  window.__mic = (v) => { g.gain.value = v; }; ac.resume(); return Promise.resolve(d.stream); };`;
(async () => {
  const errs = [], br = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
  await H("/api/host/wipe", {}); await H("/api/host/now", { now: -1 }); await H("/api/host/sound", { vol: 50, mute: false, music: true, listen: false, mic: "" });
  const mkTV = async (opts, hm, init) => {
    const c = await br.newContext(Object.assign({ viewport: { width: 1920, height: 1080 } }, opts || {})); if (init) await c.addInitScript(init);
    const p = await c.newPage(); p.on("pageerror", (e) => errs.push(e.message)); await p.clock.setFixedTime(SAT(hm));
    await p.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE) + "&host=" + KEY); await p.waitForSelector("#tvGuests"); await p.waitForTimeout(900); return p;
  };
  const tv = await mkTV(null, "13:30", FAKE_MIC);
  const g = async () => { const c = await br.newContext({ viewport: { width: 360, height: 640 } }); const p = await c.newPage(); await p.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await p.waitForSelector("#welcome:not([hidden])"); await p.click("#wOk"); return p; };
  const A = await g();
  const cheer = (n) => A.evaluate((n) => fetch("/api/cheer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ n }) }), n);
  const log = () => tv.evaluate(() => CKCTV.sleighLog.slice());
  const headerBottom = await tv.$eval(".tv .top", (e) => e.getBoundingClientRect().bottom);
  /* 25 cheers: the reindeer fly */
  let cur = (await tv.evaluate(() => CKCTV.S.cheers)) || 0;
  await cheer(25 - (cur % 25)); await tv.waitForTimeout(400);
  await tv.waitForTimeout(500);
  let L = await log();
  check(L.some((x) => x.flew && /cheers/.test(x.why)) && await tv.isVisible(".sleighfly"), "25 room cheers: reindeer and a sleigh fly across");
  let lowest = 1e9; for (let i = 0; i < 12; i++) { const r = await tv.$eval(".sleighfly", (e) => e.getBoundingClientRect().top).catch(() => null); if (r != null) lowest = Math.min(lowest, r); await tv.waitForTimeout(250); if (i === 6 && SHOTS) await tv.screenshot({ path: SHOTS + "/sleigh-small.png" }); }
  check(lowest >= headerBottom, "it never crosses the title (flies at " + Math.round(lowest) + "px, header ends at " + Math.round(headerBottom) + "px)");
  /* another 25 within the minute: waits */
  for (let i = 0; i < 6; i++) await cheer(5); await tv.waitForTimeout(900);
  L = await log(); check(L.some((x) => !x.flew && x.reason === "rate"), "a second milestone within a minute does not fly (one a minute at most)");
  await tv.waitForSelector(".sleighfly", { state: "detached", timeout: 9000 }).catch(() => {});
  /* during a performance: never on its own */
  await tv.clock.setFixedTime(SAT("15:05")); await H("/api/host/now", { now: 0 }); await tv.waitForTimeout(600);
  await tv.evaluate(() => CKCTV.sleigh(false, "test milestone"));
  L = await log(); check(L[L.length - 1].reason === "performance" && !(await tv.isVisible(".sleighfly")), "during a performance it never flies on its own");
  /* the host's button: two taps while someone plays, then Santa's sleigh flies now */
  const host = await g();
  await host.clock.setFixedTime(SAT("15:05"));
  await host.goto(BASE + "/?h#host=" + KEY); await host.waitForSelector("#host:not([hidden])", { state: "attached" }); await host.goto(BASE + "/#host"); await host.waitForTimeout(700);
  await host.click("#soundTile summary"); await host.waitForTimeout(300);
  await host.click("#hsSleigh"); await tv.waitForTimeout(700);
  check(/Tap again/.test(await host.textContent("#hsSleigh")) && !(await tv.isVisible(".sleighfly")), "host taps Santa's sleigh during a performance: asked to tap again, nothing flies yet");
  if (SHOTS) await host.screenshot({ path: SHOTS + "/sleigh-host.png" });
  await host.click("#hsSleigh"); await tv.waitForTimeout(2600);
  check(await tv.isVisible(".sleighfly.big"), "second tap: Santa's sleigh flies across the TV now");
  if (SHOTS) await tv.screenshot({ path: SHOTS + "/sleigh-big.png" });
  await tv.waitForSelector(".sleighfly", { state: "detached", timeout: 10000 }).catch(() => {});
  await H("/api/host/now", { now: -1 }); await tv.clock.setFixedTime(SAT("13:40")); await tv.evaluate(() => CKCTV.renderNow());
  /* smooth on a slow TV */
  const cdp = await tv.context().newCDPSession(tv); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const perf = await tv.evaluate(async () => {
    const ts = []; let on = true; (function f(t) { ts.push(t); if (on) requestAnimationFrame(f); })(performance.now());
    CKCTV.sleigh(true, "perf", true); await new Promise((r) => setTimeout(r, 5000)); on = false;
    const d = ts.slice(1).map((t, i) => t - ts[i]).sort((a, b) => a - b); return { med: d[d.length >> 1], p95: d[Math.floor(d.length * 0.95)] };
  });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  check(perf.p95 < 34, "4x slower CPU: the flight stays smooth (median " + perf.med.toFixed(1) + " ms, p95 " + perf.p95.toFixed(1) + " ms per frame)");
  await tv.waitForSelector(".sleighfly", { state: "detached", timeout: 10000 }).catch(() => {});
  /* Listen for a cheer: loudness only, ignores the TV's own sound, 90 s cool-down */
  await tv.evaluate(() => { CKCTV.sleighLog.length = 0; });
  await host.click('label:has(#hsListen)'); await tv.waitForTimeout(3200); // 2 s calibration
  check((await tv.evaluate(() => CKCEars.on())) && (await H("/api/host/sound", {})).sound.mic === "ok", "host turns on Listen for a cheer: the TV listens (microphone ok)");
  await tv.evaluate(() => { window.__mic(0.3); CKCSound.play("sleigh"); }); await tv.waitForTimeout(1500); await tv.evaluate(() => window.__mic(0.004));
  L = await log(); check(!L.some((x) => x.why === "loud room"), "loud while the TV's own sound plays: ignored");
  await tv.waitForTimeout(2200);
  await tv.evaluate(() => CKCTV.sleighRest()); // as if the last flight was over a minute ago
  await tv.evaluate(() => window.__mic(0.3)); await tv.waitForTimeout(1600); await tv.evaluate(() => window.__mic(0.004)); await tv.waitForTimeout(300);
  L = await log(); check(L.some((x) => x.why === "loud room" && x.flew), "the room cheers for over a second: the reindeer fly");
  await tv.waitForSelector(".sleighfly", { state: "detached", timeout: 10000 }).catch(() => {});
  await tv.evaluate(() => window.__mic(0.3)); await tv.waitForTimeout(1600); await tv.evaluate(() => window.__mic(0.004));
  L = await log(); check(L.filter((x) => x.why === "loud room").length === 1, "a second cheer straight after waits out the 90 s cool-down");
  const short = await tv.evaluate(async () => { CKCTV.sleighLog.length = 0; return 0; });
  await host.click('label:has(#hsListen)'); await tv.waitForTimeout(800);
  check(!(await tv.evaluate(() => CKCEars.on())), "host turns it off: the microphone is released");
  /* a TV with no microphone permission: the switch hides quietly, the host is told */
  await H("/api/host/sound", { mic: "" });
  const c2 = await br.newContext({ viewport: { width: 1366, height: 768 } });
  await c2.addInitScript(`navigator.mediaDevices.getUserMedia = () => Promise.reject(Object.assign(new Error("no"), { name: "NotAllowedError" }));`);
  const tv2 = await c2.newPage(); tv2.on("pageerror", (e) => errs.push(e.message));
  await tv.close();
  await tv2.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE) + "&host=" + KEY); await tv2.waitForSelector("#tvGuests"); await tv2.waitForTimeout(500);
  await host.click('label:has(#hsListen)'); await host.waitForTimeout(1800);
  await host.waitForFunction(() => /not allowed/.test(document.getElementById("soundNote").textContent), null, { timeout: 6000 }).catch(() => {});
  check(!(await host.isVisible("#hsListenRow")) && /not allowed to use its microphone/.test(await host.textContent("#soundNote")), "microphone refused: the switch hides and the host is told why");
  if (SHOTS) await host.screenshot({ path: SHOTS + "/sleigh-nomic.png" });
  /* reduced motion: a small sleigh fades in a corner */
  const rm = await br.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: "reduce" }); const p3 = await rm.newPage();
  await p3.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE)); await p3.waitForSelector("#tvGuests");
  await p3.evaluate(() => CKCSleigh.fly({ big: true })); await p3.waitForTimeout(600);
  check(await p3.isVisible(".sleighfly.calm"), "reduced motion: a small sleigh fades in a corner instead of flying");
  await H("/api/host/sound", { listen: false, mic: "" });
  check(errs.length === 0, "no page errors" + (errs.length ? ": " + errs.join(" | ") : ""));
  await br.close(); console.log(fails ? fails + " failed" : "All sleigh checks passed"); process.exit(fails ? 1 : 0);
})();
