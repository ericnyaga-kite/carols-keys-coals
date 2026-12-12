/* The TV soundscape: pill until sound is allowed, event chimes (rate-limited), music only at quiet times,
 * silence over a performance, host volume / Mute / Music from the Host tab, no clipping, no stutter.
 *   node test/sound.cjs http://127.0.0.1:8099 "silent night" testhostkey123 */
const { chromium } = require("playwright");
const [BASE = "http://127.0.0.1:8787", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
const SAT = (hm) => new Date("2026-12-12T" + hm + ":00+03:00");
const H = (p, b) => fetch(BASE + p, { method: "POST", headers: { "X-Host-Key": KEY, "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json());
(async () => {
  const errs = [];
  await H("/api/host/wipe", {}); await H("/api/host/now", { now: -1 }); await H("/api/host/sing", { k: null }); await H("/api/host/sound", { vol: 50, mute: false, music: true });
  /* 1. a kiosk that blocks audio: the pill shows until a tap */
  const b0 = await chromium.launch();
  const p0 = await (await b0.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
  p0.on("pageerror", (e) => errs.push("p0: " + e.message));
  await p0.clock.setFixedTime(SAT("13:30"));
  await p0.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE)); await p0.waitForSelector("#tvGuests"); await p0.waitForTimeout(800);
  await p0.waitForFunction(() => { const e = document.getElementById("soundPill"); return e && !e.hidden && e.offsetParent && /Sound off/.test(e.textContent); }, null, { timeout: 8000 }).catch(() => {});
  check(await p0.isVisible("#soundPill") && /Sound off, tap to turn on/.test(await p0.textContent("#soundPill")), "audio blocked: the pill says Sound off, tap to turn on: " + JSON.stringify(await p0.evaluate(() => { const e = document.getElementById("soundPill"); return e ? [e.hidden, e.className, e.textContent] : null; })));
  await p0.screenshot({ path: "/tmp/sound-pill.png" });
  const pf = await p0.evaluate(() => { const cs = getComputedStyle(document.getElementById("soundPill")); return cs.animationName + " " + cs.animationDelay + " " + cs.opacity; });
  check(/^pillfade 30s 1$/.test(pf), "the pill starts fully visible and is set to fade back after 30 s: " + pf);
  await p0.evaluate(() => sessionStorage.setItem("ckc-tv-sound", "1")); await p0.reload(); await p0.waitForSelector("#tvGuests"); await p0.waitForTimeout(2600);
  check(/Updated: tap once to turn the sound back on/.test(await p0.textContent("#soundPill")) && await p0.evaluate(() => document.getElementById("soundPill").classList.contains("again")), "after an update reload with sound on: the pill asks for one tap to bring the sound back, and stays bright");
  await p0.click("#soundPill"); await p0.waitForTimeout(600);
  check(!(await p0.isVisible("#soundPill")) && (await p0.evaluate(() => CKCSound.state().running)), "one tap: sound runs and the pill goes");
  await b0.close();

  /* 2. autoplay allowed (Fully Kiosk with Autoplay on): it simply starts */
  const br = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
  const tv = await (await br.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  tv.on("pageerror", (e) => errs.push("tv: " + e.message));
  await tv.clock.setFixedTime(SAT("13:30"));
  await tv.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE) + "&host=" + KEY); await tv.waitForSelector("#tvGuests"); await tv.waitForTimeout(1200);
  const st = () => tv.evaluate(() => CKCSound.state());
  let s = await st();
  check(s.running && !(await tv.isVisible("#soundPill")), "autoplay allowed: no pill, sound running");
  check(s.kind === "bbq" && s.music && s.musicPlaying && s.carol === "jingle", "1:30 PM BBQ: quiet music-box carols playing (" + s.carol + ")");
  const heard = async (name, since) => (await st()).log.filter((x) => x.name === name && x.at >= since);
  /* joins */
  const g = async () => { const c = await br.newContext({ viewport: { width: 360, height: 640 } }); const p = await c.newPage(); await p.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await p.waitForSelector("#welcome:not([hidden])"); await p.click("#wOk"); return p; };
  let t0 = await tv.evaluate(() => Date.now());
  const A = await g(); await tv.waitForTimeout(1200);
  check((await heard("join", t0)).some((x) => x.heard) || (await heard("milestone", t0)).some((x) => x.heard), "a phone joins: a soft bell");
  /* cheers: 30 at once are a few sparkles, not 30 */
  t0 = await tv.evaluate(() => Date.now());
  for (let i = 0; i < 6; i++) { await A.evaluate(() => fetch("/api/cheer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ n: 5 }) })); await tv.waitForTimeout(150); }
  await tv.waitForTimeout(800);
  const ch = (await heard("cheer", t0)).length;
  check(ch >= 1 && ch <= 3, "a burst of cheers: " + ch + " sparkle(s), rate-limited");
  /* screen change: a flourish, and a different carol */
  t0 = await tv.evaluate(() => Date.now());
  await tv.evaluate(() => CKCTV.setSlide("family")); await tv.waitForTimeout(300);
  s = await st();
  check((await heard("transition", t0)).some((x) => x.heard) && s.carol === "deck", "the TV changes screen: sleigh-bell flourish, and the carol changes (" + s.carol + ")");
  await tv.evaluate(() => CKCTV.setSlide("tree"));
  /* no clipping: everything at once, at full volume */
  await H("/api/host/sound", { vol: 100 }); await tv.waitForTimeout(700);
  const peak = await tv.evaluate(async () => {
    const pr = CKCSound.peakProbe();
    ["join", "light", "bauble", "cheer", "share", "milestone", "fanfare", "transition", "sleigh"].forEach((n, i) => setTimeout(() => CKCSound.play(n), i * 40));
    await new Promise((r) => setTimeout(r, 2200)); const v = pr.read(); pr.stop(); return v;
  });
  check(peak > 0.01 && peak < 0.9, "everything at once at volume 100 stays under the limiter (peak " + peak.toFixed(2) + ")");
  await H("/api/host/sound", { vol: 50 });
  /* 2:45: the music fades out; the recital: chimes silent too */
  await tv.clock.setFixedTime(SAT("14:50")); await tv.evaluate(() => CKCTV.renderNow()); await tv.waitForTimeout(300);
  s = await st(); check(!s.music && s.chimes, "2:50 PM gathering: the music fades out, chimes still on");
  await tv.clock.setFixedTime(SAT("15:05")); t0 = await tv.evaluate(() => Date.now());
  await H("/api/host/now", { now: 0 }); await tv.waitForTimeout(900);
  s = await st();
  check(s.kind === "play" && !s.music && !s.chimes, "the recital: no music, no chimes over the player");
  t0 = await tv.evaluate(() => Date.now());
  await A.evaluate(() => fetch("/api/cheer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ n: 3 }) })); await tv.waitForTimeout(1500);
  check((await heard("cheer", t0)).every((x) => !x.heard), "a cheer during a performance makes no sound");
  /* the sing-along: no music, chimes on, a fanfare when the host picks a carol */
  await tv.clock.setFixedTime(SAT("16:10")); await H("/api/host/now", { now: 7 }); await tv.waitForTimeout(700);
  t0 = await tv.evaluate(() => Date.now());
  await H("/api/host/sing", { k: "silent" }); await tv.waitForTimeout(800);
  s = await st();
  check(s.kind === "sing" && !s.music && s.chimes && (await heard("fanfare", t0)).some((x) => x.heard), "sing-along: no music; picking a carol plays a gentle fanfare");
  /* after the sing-along the music comes back */
  await H("/api/host/now", { now: 8 }); await tv.clock.setFixedTime(SAT("17:00")); await tv.evaluate(() => CKCTV.renderNow()); await tv.waitForTimeout(500);
  s = await st(); check(s.kind === "end" && s.music && s.musicPlaying, "after the sing-along: the music fades back in");
  /* host controls from a phone */
  const host = await g();
  await host.goto(BASE + "/?h#host=" + KEY); await host.waitForSelector("#host:not([hidden])", { state: "attached" }); await host.goto(BASE + "/#host"); await host.waitForTimeout(600);
  await host.click("#soundTile summary"); await host.waitForTimeout(300);
  await host.screenshot({ path: "/tmp/sound-host.png" });
  await host.click('label:has(#hsMusic)'); await tv.waitForTimeout(900);
  s = await st(); check(!s.musicOn && !s.music && (await tv.textContent("#tvMusic")) === "Music off", "host turns Background music off: the TV stops the carols");
  await host.click('label:has(#hsMusic)'); await host.click('label:has(#hsMute)'); await tv.waitForTimeout(1200);
  s = await st();
  check(s.mute && s.master < 0.01, "host Mute: the TV goes silent");
  t0 = await tv.evaluate(() => Date.now()); await tv.evaluate(() => CKCSound.play("bauble"));
  check((await heard("bauble", t0)).every((x) => !x.heard), "muted: nothing is heard");
  await host.click('label:has(#hsMute)');
  await host.$eval("#hsVol", (e) => { e.value = 30; e.dispatchEvent(new Event("change")); }); await tv.waitForTimeout(1200);
  s = await st(); check(!s.mute && s.vol === 30 && Math.abs(s.master - 0.15) < 0.02, "host volume 30: master gain " + s.master.toFixed(3));
  /* low CPU: music and screen changes under 6x slowdown */
  await H("/api/host/sound", { vol: 50, music: true });
  const cdp = await tv.context().newCDPSession(tv); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  const perf = await tv.evaluate(async () => {
    const ts = []; let on = true; (function f(t) { ts.push(t); if (on) requestAnimationFrame(f); })(performance.now());
    let longT = 0; try { new PerformanceObserver((l) => { l.getEntries().forEach((e) => { if (e.duration > 100) longT++; }); }).observe({ type: "longtask" }); } catch (e) {}
    CKCTV.setSlide("family"); await new Promise((r) => setTimeout(r, 3000)); CKCTV.setSlide("tree"); await new Promise((r) => setTimeout(r, 3000)); on = false;
    const d = ts.slice(1).map((t, i) => t - ts[i]).sort((a, b) => a - b);
    return { med: d[d.length >> 1], p95: d[Math.floor(d.length * 0.95)], longT, playing: CKCSound.state().musicPlaying };
  });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  check(perf.playing && perf.longT <= 2, "6x slower CPU: music keeps playing, " + perf.longT + " long tasks over 100 ms (frames median " + perf.med.toFixed(0) + " ms, p95 " + perf.p95.toFixed(0) + " ms)");
  await H("/api/host/now", { now: -1 }); await H("/api/host/sing", { k: null });
  check(errs.length === 0, "no page errors" + (errs.length ? ": " + errs.join(" | ") : ""));
  await br.close(); console.log(fails ? fails + " failed" : "All sound checks passed"); process.exit(fails ? 1 : 0);
})();
