/* The spotlight tour: once after a first join, Skip/Done remembered, replay from More, never for a guest who joined
 * before (no welcome), never over a question or a performance, captions match the live rules, steps follow the
 * host's switches, focus stays in the card, Escape closes. Automated browsers opt in with ckc-tour-test. */
const { chromium, devices } = require("playwright");
const [BASE = "http://127.0.0.1:8787", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
const H = (p, b) => fetch(BASE + p, { method: "POST", headers: { "X-Host-Key": KEY, "Content-Type": "application/json" }, body: JSON.stringify(b || {}) }).then((r) => r.json().catch(() => ({})));
const ASK = { game: "tune", title: "Name That Tune", prompt: "Which carol is this?", options: ["Silent Night", "Jingle Bells", "Away in a Manger", "O Holy Night"], answer: 1 };
(async () => {
  const br = await chromium.launch(), errs = [];
  await H("/api/host/moment/close", {}); await H("/api/host/moment/clear", {}); await H("/api/host/now", { now: -1 });
  await H("/api/host/acts", { stickers: true, zones: true, spirit: true, share: true, jump: true });
  async function guest(optIn) {
    const c = await br.newContext({ ...devices["iPhone 13"] });
    if (optIn) await c.addInitScript(() => { try { localStorage.setItem("ckc-tour-test", "1"); } catch (e) {} });
    const p = await c.newPage(); p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(BASE + "/#code=" + encodeURIComponent(CODE)); await p.waitForSelector("#welcome:not([hidden])");
    return p;
  }
  async function steps(p, tag) {
    const out = [];
    for (let k = 0; k < 6; k++) {
      if (!(await p.isVisible(".tourcard"))) break;
      await p.waitForTimeout(500);
      out.push({
        t: await p.textContent("#tourT"), x: await p.textContent("#tourX"),
        ring: await p.evaluate(() => { const r = document.querySelector(".tourring"); return !r.hidden && r.getBoundingClientRect().width > 10; }),
        seg: await p.evaluate(() => document.body.dataset.view + "/" + (document.querySelector('.segs[data-for="play"] button[aria-pressed="true"]') || { dataset: {} }).dataset.seg)
      });
      if (SHOTS && tag) await p.screenshot({ path: `${SHOTS}/tour-${tag}-${k + 1}.png` });
      if ((await p.textContent("#tourNext")) === "Done") break;
      await p.click("#tourNext");
    }
    return out;
  }

  /* first join: the tour runs once */
  const a = await guest(true); await a.click("#wOk");
  await a.waitForSelector(".tourcard", { timeout: 8000 }).then(() => check(true, "right after the first join the tour opens"), () => check(false, "tour after join"));
  check(await a.evaluate(() => { const d = document.querySelector(".tourcard"); return d.getAttribute("role") === "dialog" && d.getAttribute("aria-modal") === "true" && document.activeElement === document.getElementById("tourT"); }), "it is a modal dialog for screen readers, with focus on the step title");
  for (let k = 0; k < 4; k++) await a.keyboard.press("Tab");
  check(await a.evaluate(() => !!document.activeElement.closest(".tourcard")), "Tab keeps focus inside the tour");
  const big = await a.$$eval(".tourcard button:not([hidden])", (bs) => Math.min(...bs.map((b) => b.getBoundingClientRect().height)));
  check(big >= 44, "tour buttons are big enough to tap: " + Math.round(big) + "px");
  const s1 = await steps(a, "a");
  console.log("     steps: " + s1.map((s) => s.t + " [" + s.seg + "]").join(" | "));
  check(s1.length === 5 && s1.every((s) => s.ring), "five steps, each ringing a real control on screen");
  check(s1[0] && s1[0].t === "Your Christmas spirit" && s1[0].seg === "play/spirit", "step 1: the spirit meter, on Play, Spirit");
  check(s1[1] && /\+25%.*\+20%.*Once with each friend/.test(s1[1].x), "step 2: Share the cheer says +25% / +20%, once with each friend");
  check(s1[2] && /jump 10 times.*\+10%.*Up to 3 times a day.*unlock/.test(s1[2].x), "step 3: Jump says 10 jumps, +10%, up to 3 a day, share to unlock");
  check(s1[3] && /Piano, the Garden or the Coals.*fill right up.*all three/.test(s1[3].x), "step 4: the three zones fill you up; all three adds a star ticket");
  check(s1[4] && /baubles.*star draw/.test(s1[4].x) && s1[4].seg.indexOf("tree") === 0, "step 5: the Tree tab: baubles are star-draw tickets");
  await a.click("#tourNext"); await a.waitForTimeout(400);
  check(await a.isHidden(".tourcard") && (await a.evaluate(() => localStorage.getItem("ckc-tour"))) === "1", "Done closes it and is remembered on the phone");
  await a.reload(); await a.waitForTimeout(2500);
  check(await a.isHidden(".tourcard"), "it does not come back after a reload");
  /* replay from More */
  await a.click('#tabs a[data-tab="more"]'); await a.waitForTimeout(300); await a.click("#tourAgain"); await a.waitForTimeout(500);
  check(await a.isVisible(".tourcard") && (await a.textContent("#tourN")) === "1 of 5", "Show me around in More replays it");
  await a.keyboard.press("Escape"); await a.waitForTimeout(300);
  check(await a.isHidden(".tourcard"), "Escape closes it");

  /* Skip is remembered */
  const b = await guest(true); await b.click("#wOk"); await b.waitForSelector(".tourcard", { timeout: 8000 });
  await b.click("#tourSkip"); await b.waitForTimeout(300);
  check(await b.isHidden(".tourcard") && (await b.evaluate(() => localStorage.getItem("ckc-tour"))) === "1", "Skip closes it and it stays skipped");

  /* a guest who joined before (no welcome screen this time) never gets it */
  const b2 = await b.context().newPage();
  await b2.goto(BASE + "/#now"); await b2.evaluate(() => { localStorage.setItem("ckc-tour", ""); }); await b2.reload(); await b2.waitForTimeout(2500);
  check(await b2.isHidden(".tourcard"), "an existing guest (already joined) does not see it unless they ask");

  /* host switches: jump and zones off, their steps go */
  await H("/api/host/acts", { jump: false, zones: false }); await a.waitForTimeout(1500);
  await a.click('#tabs a[data-tab="more"]'); await a.click("#tourAgain"); await a.waitForTimeout(500);
  const s2 = await steps(a, "");
  check(s2.length === 3 && !s2.some((s) => /Jump|Zone/.test(s.t)), "with Jump and zones off, the tour skips those steps: " + s2.map((s) => s.t).join(", "));
  await a.click("#tourNext").catch(() => {}); await H("/api/host/acts", { jump: true, zones: true });

  /* never over a question: a question that opens ends it; a first join during a question waits */
  await a.click('#tabs a[data-tab="more"]'); await a.click("#tourAgain"); await a.waitForTimeout(400);
  await H("/api/host/moment", ASK); await a.waitForTimeout(2500);
  check(await a.isHidden(".tourcard"), "a question that opens closes the tour at once");
  const d = await guest(true); await d.click("#wOk"); await d.waitForTimeout(2500);
  check(await d.isHidden(".tourcard"), "a guest who joins during a question gets no tour yet");
  await H("/api/host/moment/close", {}); await H("/api/host/moment/clear", {});
  await d.waitForSelector(".tourcard", { timeout: 15000 }).then(() => check(true, "after the question it opens at the next quiet moment"), () => check(false, "tour after the question"));
  await d.click("#tourSkip").catch(() => {});
  /* during a performance: no tour */
  await H("/api/host/now", { now: 0 });
  const e = await guest(true); await e.click("#wOk"); await e.waitForTimeout(2500);
  check(await e.isHidden(".tourcard"), "a guest who joins during a performance gets no tour yet");
  await H("/api/host/now", { now: -1 });
  check(!errs.length, "no page errors" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));
  await br.close();
  console.log(fails ? fails + " failed" : "All tour checks passed"); process.exit(fails ? 1 : 0);
})();
