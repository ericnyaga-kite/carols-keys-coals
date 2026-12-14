/* End-to-end check of Light the Spark: the TV, an iPhone guest and an Android guest who joins from the iPhone's code.
 *   node test/smoke.cjs http://127.0.0.1:8787 "silent night" testhostkey123
 * Needs Playwright with Chromium. Wipes the live data first. */
const { chromium, devices } = require("playwright");
const [BASE = "http://127.0.0.1:8787", CODE = "silent night", KEY = "testhostkey123"] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || "";
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch();
  { const _p = await browser.newPage(); require("./reveal.cjs").install(_p); await _p.close(); }
  const errs = [];
  const watch = (p, tag) => {
    p.on("pageerror", (e) => errs.push(tag + ": " + e.message));
    p.on("console", (m) => { if (m.type() === "error" && !/40[13459]|429|ERR_INTERNET_DISCONNECTED|Blocked call to navigator.vibrate/.test(m.text())) errs.push(tag + ": " + m.text()); });
  };
  const shot = (p, name) => SHOTS ? p.screenshot({ path: SHOTS + "/" + name + ".png" }) : null;

  /* TV logs in with passcode + host key and is not counted as a guest */
  const tv = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(); watch(tv, "tv");
  await tv.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE) + "&host=" + KEY);
  await tv.waitForSelector("#tvGuests", { timeout: 15000 });
  const H = (p, body) => tv.evaluate(([p, body, k]) => fetch(p, { method: "POST", headers: { "X-Host-Key": k, "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()), [p, body, KEY]);
  await H("/api/host/wipe", {});
  await tv.waitForTimeout(800);
  check(/Waiting/.test(await tv.textContent("#tvGuests")), "TV counts no guests after a wipe");
  check(!(await tv.$("#hostKeys[hidden]")), "TV shows the star draw button for the host");

  /* iPhone: types the passcode link, gets a festive nickname and iPhone install steps */
  const a = await (await browser.newContext({ ...devices["iPhone 13"] })).newPage(); watch(a, "iphone");
  await a.goto(BASE + "/#code=" + encodeURIComponent(CODE));
  await a.waitForSelector("#welcome:not([hidden])", { timeout: 10000 });
  const nickA = (await a.textContent("#wNick")).trim();
  check(/^[A-Z][a-z]+ [A-Z][a-z]+/.test(nickA), "iPhone gets a festive nickname: " + nickA);
  check(/Share/.test(await a.textContent("#installSteps")) && /Add to Home Screen/.test(await a.textContent("#installSteps")), "iPhone sees Safari Share > Add to Home Screen steps");
  check(/^\/r\//.test(await a.evaluate(() => fetch("/manifest.webmanifest").then((r) => r.json()).then((j) => j.start_url))), "installed app starts from this phone's own resume link");
  await shot(a, "iphone-now");
  await a.click("#wOk");
  await a.click('a[data-tab="tree"]');
  await a.waitForSelector("#myQr svg", { timeout: 8000 });
  const qr = await a.evaluate(() => fetch("/api/qr").then((r) => r.json()));
  check(/\/j\/[a-z0-9]+\/[A-Za-z0-9_-]+$/.test(qr.url) && qr.expires > qr.now, "iPhone has its own rotating join code");

  /* Android joins through the iPhone's code: inviter earns a bauble */
  const b = await (await browser.newContext({ ...devices["Pixel 7"] })).newPage(); watch(b, "android");
  await b.goto(qr.url.replace(/^https?:\/\/[^/]+/, BASE));
  await b.waitForSelector("#welcome:not([hidden])", { timeout: 10000 });
  const nickB = (await b.textContent("#wNick")).trim();
  check(nickB && nickB !== nickA, "Android gets a different nickname: " + nickB);
  check((await b.textContent("#wBy")).includes(nickA), "Android is told who passed the spark");
  check(/menu|Install/.test(await b.textContent("#installSteps")), "Android sees Chrome install steps");
  await b.click("#wOk");
  const meA = await a.evaluate(() => fetch("/api/me").then((r) => r.json()));
  check(meA.invites === 1 && meA.baubles === 1, "iPhone earned a bauble for the invite");
  const again = await (await browser.newContext()).newPage();
  await again.goto(BASE + "/j/tv/zz-abcdefabcdef");
  check(/expired/.test(again.url()) && /changed/.test(await again.textContent("#msg")), "an old or forged join code is turned away kindly");

  /* the printed code: off by default, on for a while, then off again */
  check(!(await tv.$("#tvQr")), "TV shows no join code");
  const printUrl = (await tv.evaluate((k) => fetch("/api/printlink", { headers: { "X-Host-Key": k } }).then((r) => r.json()), KEY)).url.replace(/^https?:\/\/[^/]+/, BASE);
  check(await a.evaluate(() => fetch("/api/printlink").then((r) => r.status)) === 403, "only the host can get the printed code");
  const fresh = async (tag) => { const p = await (await browser.newContext({ ...devices["Pixel 7"] })).newPage(); watch(p, tag); await p.goto(printUrl); return p; };
  const early = await fresh("early");
  check(/gate(\.html)?#closed/.test(early.url()), "the printed code does nothing until the host switches it on");
  check((await H("/api/host/door", { minutes: 15 })).left > 14 * 60000, "host switches the printed code on for 15 minutes");
  const c = await fresh("print");
  await c.waitForSelector("#welcome:not([hidden])", { timeout: 10000 });
  check(true, "printed code lets a new phone straight in, no passcode");
  const nickC = (await c.textContent("#wNick")).trim();
  const meC = () => c.evaluate(() => fetch("/api/me").then((r) => r.json()));
  check((await meC()).by === "", "a printed-code joiner is in nobody's chain yet");
  const link = async (p) => (await p.evaluate(() => fetch("/api/qr").then((r) => r.json()))).url.replace(/^https?:\/\/[^/]+/, BASE);
  const before = (await a.evaluate(() => fetch("/api/me").then((r) => r.json()))).invites;
  await c.goto(await link(a));
  check((await meC()).by === nickA, "scanning a friend afterwards puts them in the friend's chain");
  await c.goto(await link(a));
  check((await a.evaluate(() => fetch("/api/me").then((r) => r.json()))).invites === before + 1, "the friend is credited once");
  await a.goto(await link(c));
  check((await a.evaluate(() => fetch("/api/me").then((r) => r.json()))).by === "", "no chain loop when the friend scans back");
  await H("/api/host/door", { minutes: 0 });
  const late = await fresh("late");
  check(/gate(\.html)?#closed/.test(late.url()), "after switch-off the printed code turns new phones away");
  await c.goto(printUrl);
  check(!/gate/.test(c.url()), "a phone already in stays in after switch-off");
  await a.click('a[data-tab="tree"]'); // back to where the next steps expect the iPhone

  /* the spark family: the room names who lit whom, the TV and the phone card show it */
  const fam = (await a.evaluate(() => fetch("/api/state").then((r) => r.json()))).family;
  check(fam.some((f) => f[0] === nickB && f[1] === nickA) && fam.every((f) => f.length === 2), "the room lists who lit whom (nicknames only)");
  await a.waitForFunction(() => !document.getElementById("sparkCard").hidden, null, { timeout: 8000 });
  check(/First Spark/.test(await a.textContent("#spGen")) && +(await a.textContent("#spReach")) >= 1, "the phone card says your generation and how many phones your spark reached");
  await tv.evaluate(() => CKCTV.setSlide("family"));
  await tv.waitForSelector("#sparkSvg .sp-catch", { timeout: 8000 }).then(() => check(true, "the TV spark-family slide draws people as they catch the spark"), () => check(false, "TV spark-family slide"));
  await tv.evaluate(() => CKCTV.setSlide("tree"));

  /* one shared cheer total */
  const cheer0 = (await tv.evaluate(() => fetch("/api/state").then((r) => r.json()))).cheers; // a share earlier may have added two
  for (let i = 0; i < 20; i++) await b.click("#cheerBtn");
  await tv.waitForFunction((c) => new RegExp("\\b" + (c + 20) + " cheers").test(document.getElementById("tvCheers").textContent), cheer0, { timeout: 8000 }).then(() => check(true, "20 cheers from a phone reach the TV as one room total"), async () => check(false, "cheers reach the TV: " + await tv.textContent("#tvCheers") + " / state " + (await tv.evaluate(() => fetch("/api/state").then((r) => r.json()))).cheers));

  /* hang a bauble by tapping a glowing spot */
  await a.waitForSelector("#tray:not([hidden])", { timeout: 8000 });
  await a.click("#tray .grabbtn"); // v58: spots show once a bauble is picked up
  await a.locator("#pTree .spot").nth(20).click();
  await a.waitForFunction(() => /Hung/.test(document.getElementById("hangMsg").textContent), null, { timeout: 8000 });
  await tv.waitForFunction((n) => [...document.querySelectorAll("#tvTree .tag")].some((t) => t.textContent === n), nickA, { timeout: 8000 })
    .then(() => check(true, "bauble hung on the phone appears on the TV with its nickname"), () => check(false, "bauble appears on the TV"));

  /* host moves the programme and asks a question; right answer earns a bauble */
  { const day = new Date("2026-12-12T15:10:00+03:00"); await b.clock.setFixedTime(day); await tv.clock.setFixedTime(day); } // the programme's day
  await H("/api/host/now", { now: 1 });
  await b.waitForFunction(() => /Sifu/.test(document.getElementById("nowText").textContent), null, { timeout: 8000 });
  check(/Sifu/.test(await tv.textContent("#nowName")), "Next player moves the phones and the TV");
  await H("/api/host/moment", { game: "tune", title: "Name That Tune", prompt: "Which carol is this?", options: ["Silent Night", "Joy to the World", "The First Noel", "Away in a Manger"], answer: 0 });
  await b.waitForSelector("#joinin:not([hidden])", { timeout: 8000 });
  check(await tv.isVisible("#moment"), "question shows on the TV");
  await b.locator("#jiOpts button").first().click();
  await tv.waitForFunction(() => /1 phone has answered/.test(document.getElementById("mFoot").textContent), null, { timeout: 8000 }).then(() => check(true, "TV counts answers live"), () => check(false, "TV counts answers"));
  await H("/api/host/moment/close", {});
  await tv.waitForSelector("#mOpts li.right", { timeout: 8000 });
  await shot(tv, "tv-reveal");
  await H("/api/host/moment/clear", {});
  const meB = await b.evaluate(() => fetch("/api/me").then((r) => r.json()));
  check(meB.baubles === 1 && meB.unhung === 1, "right answer earned the Android a bauble");

  /* a sticker scanned at a station lights the tree and gives a team point */
  const lit0 = await tv.$$eval("#tvTree .bulb.on", (x) => x.length);
  await H("/api/host/station", { team: 1 });
  await tv.waitForTimeout(800);
  const sc = await a.evaluate(() => fetch("/api/state").then((r) => r.json()));
  const lit1 = await tv.$$eval("#tvTree .bulb.on", (x) => x.length);
  check(lit1 > lit0 && sc.teams.score[1] >= 1, "station scan lights more bulbs (" + lit0 + " -> " + lit1 + ") and gives a team point");

  /* nothing rates a player */
  const st = await a.evaluate(() => fetch("/api/state").then((r) => r.json()));
  check(st.claps === undefined && typeof st.cheers === "number", "state has one cheer total and no per-player claps");

  /* star lucky draw from the TV (two taps) */
  await tv.click("#starBtn"); await tv.click("#starBtn");
  await tv.waitForSelector("#drawName.win", { timeout: 10000 });
  const winner = (await tv.textContent("#drawName")).replace("⭐", "").trim();
  check([nickA, nickB, nickC].includes(winner), "star draw lands on a guest: " + winner);
  await shot(tv, "tv-star");
  await a.waitForTimeout(400);
  check((await a.$$("#pTree .starlit")).length === 1, "the star lights on phones too");
  await a.waitForTimeout(800);
  const won = [];
  for (const p of [a, b, c]) { if (await p.isVisible("#starWin")) { won.push(p); await p.click("#swLater"); } }
  check(won.length === 1, "only the winner's phone shows 'You earned the star! Choose a child to hang it.'");


  /* keepsake picture of the tree, with an optional family name kept on the phone */
  await a.click('a[data-tab="tree"]');
  await a.fill("#familyName", "The Test Family");
  const [dl] = await Promise.all([a.waitForEvent("download", { timeout: 15000 }), a.click("#treeSave")]);
  const pth = SHOTS ? SHOTS + "/tree-keepsake.png" : require("os").tmpdir() + "/tree-keepsake.png";
  await dl.saveAs(pth);
  const size = require("fs").statSync(pth).size;
  check(size > 50000, "Save our tree makes a picture (" + Math.round(size / 1024) + " KB)");
  const leaked = await a.evaluate(() => fetch("/api/state").then((r) => r.text()));
  check(!/Test Family/.test(leaked), "the family name never reaches the server");

  /* sticker zones: pair a phone sticker and a kid's card, tablet scans pop reveals on the paired phone */
  await a.click('a[data-tab="play"]');
  await a.click('#famLabels button[data-label="me"]'); await a.fill("#famN", "7"); await a.press("#famN", "Enter");
  await a.waitForFunction(() => /Me’s number 7 added/.test(document.getElementById("zoneMsg").textContent), null, { timeout: 8000 });
  await b.click('a[data-tab="play"]');
  for (const [n, lab] of [["150", "child"], ["151", "niece"], ["12", "spouse"], ["160", ""], ["161", "guest"]]) {
    if (lab) await b.click('#famLabels button[data-label="' + lab + '"]');
    await b.fill("#famN", n); await b.press("#famN", "Enter");
    await b.waitForFunction((n) => [...document.querySelectorAll("#famList .famn")].some((x) => x.textContent === n), n, { timeout: 8000 });
  }
  const meB0 = await b.evaluate(() => fetch("/api/me").then((r) => r.json()));
  check(meB0.cards.length === 5 && meB0.labels[150] === "child" && meB0.labels[12] === "spouse" && !meB0.labels[160], "one phone follows a whole family: 5 numbers, with optional labels (Enter adds)");
  await b.locator("#famList li", { hasText: "160" }).locator(".famtag").click();
  await b.waitForFunction(() => /Me/.test([...document.querySelectorAll("#famList li")].find((l) => l.textContent.includes("160")).textContent), null, { timeout: 8000 });
  check(true, "tapping a label changes it");
  await shot(b, "family-cards");
  await b.locator("#famList li", { hasText: "161" }).locator(".link").click();
  await b.waitForFunction(() => ![...document.querySelectorAll("#famList .famn")].some((x) => x.textContent === "161"), null, { timeout: 8000 });
  check(true, "Remove takes a number off the phone");
  await b.locator("#famList li", { hasText: "160" }).locator(".famtag").click(); // Me -> Spouse, so typed codes stay with the phone
  await b.waitForTimeout(400);
  const z1 = await H("/api/host/zone", { zone: "piano", n: 7 });
  check(z1.k === 1 && z1.nick === nickA, "tablet scan of sticker 7 at the piano is visit 1 for " + nickA);
  await a.waitForSelector("#reveal:not([hidden])", { timeout: 8000 }).then(() => check(true, "the paired phone shows a reveal"), () => check(false, "the paired phone shows a reveal"));
  check(await b.isHidden("#reveal"), "other phones show nothing");
  await shot(a, "iphone-reveal");
  await a.click("#rvOk");
  const z2 = await H("/api/host/zone", { zone: "piano", n: 7 });
  check(z2.k === 2, "a second scan at the same zone counts k = 2");
  await a.waitForSelector("#reveal:not([hidden])", { timeout: 8000 }); await a.click("#rvOk");
  await H("/api/host/zone", { zone: "garden", n: 150 });
  await b.waitForSelector("#reveal:not([hidden])", { timeout: 8000 }).then(() => check(true, "a scan of card 150 pops up on the phone that follows it"), () => check(false, "card reveal"));
  await b.click("#rvOk");
  await b.fill("#zoneCode", "coals"); await b.click("#codeForm button");
  await b.waitForSelector("#reveal:not([hidden])", { timeout: 8000 }).then(() => check(true, "typed code COALS works without a tablet"), () => check(false, "typed code"));
  await b.click("#rvOk");
  await b.fill("#zoneCode", "nope"); await b.click("#codeForm button");
  await b.waitForFunction(() => document.getElementById("zoneMsg").classList.contains("err"), null, { timeout: 8000 });
  check(true, "a wrong code gets a kind error");
  await b.fill("#famN", "7"); await b.press("#famN", "Enter");
  await b.waitForFunction(() => /Number 7 added/.test(document.getElementById("zoneMsg").textContent), null, { timeout: 8000 });
  const meA2 = await a.evaluate(() => fetch("/api/me").then((r) => r.json()));
  check(meA2.sticker === null && !meA2.cards.includes(7), "adding number 7 on another phone moves it there");
  const t1 = await H("/api/host/tags", { set: { "E2801160600002": 7, "E2801160600003": 150 } });
  const t2 = await H("/api/host/tags", {});
  check(t1.tags.E2801160600002 === 7 && t2.tags.E2801160600003 === 150, "tablets share one sticker-roll map");
  require("./layout.cjs")(check); // spark-family layout, 1 to 60 people

  /* diagnostics fixes */
  const P = (pg, path, body, hdr) => pg.evaluate(([path, body, hdr]) => fetch(path, { method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, hdr || {}), body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, j: await r.json().catch(() => ({})) })), [path, body, hdr]);
  const before2 = (await a.evaluate(() => fetch("/api/state").then((r) => r.json()))).notes.count;
  await P(a, "/api/message", { to: 0, text: "Lovely playing", cid: "abcdef0123456789" });
  await P(a, "/api/message", { to: 0, text: "Lovely playing", cid: "abcdef0123456789" });
  check((await a.evaluate(() => fetch("/api/state").then((r) => r.json()))).notes.count === before2 + 1, "a retried note (same cid) arrives once");
  const rq = [];
  for (const t of ["Carol A", "Carol B", "Carol C", "Carol D"]) rq.push((await P(a, "/api/request", { title: t })).status);
  check(rq.filter((x) => x === 200).length <= 3 && rq[rq.length - 1] === 409, "one phone can add at most 3 requests (" + rq.join(",") + ")");
  const rid = (await a.evaluate(() => fetch("/api/state").then((r) => r.json()))).requests.find((r) => r.title === "Carol A").id;
  await P(b, "/api/request/" + rid + "/vote", {}); await P(b, "/api/request/" + rid + "/vote", {});
  const votes = (await a.evaluate(() => fetch("/api/state").then((r) => r.json()))).requests.find((r) => r.id === rid).votes;
  check(votes === 2, "one vote per phone, however often it taps (" + votes + ")");
  const st2 = await a.evaluate(() => fetch("/api/state").then((r) => r.text()));
  check(!/voters|cids/.test(st2), "who voted is never sent to phones");
  const bad = [];
  for (let i = 0; i < 22; i++) bad.push((await P(b, "/api/host/now", { now: 0 }, { "X-Host-Key": "guess" + i })).status);
  check(bad[0] !== 200 && bad.indexOf(429) >= 0 && bad.indexOf(429) <= 20 && bad.every((x) => x === 403 || x === 429), "guessing the host key is paused after 20 tries");
  const logins = await (await browser.newContext()).newPage();
  await logins.goto(BASE + "/gate.html");
  const codes = await logins.evaluate((code) => Promise.all(Array.from({ length: 70 }, () => fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ passcode: code }), credentials: "omit" }).then((r) => r.status))), CODE);
  check(codes.every((x) => x === 200), "70 families logging in at once from one wifi all get in (" + codes.filter((x) => x !== 200).length + " refused)");

  /* host announcement */
  check((await P(b, "/api/host/notice", { text: "hi" })).status === 403, "only the host can send an announcement");
  const longMsg = "<b>Food</b> is ready in the garden! " + "x".repeat(300);
  const sent = await H("/api/host/notice", { text: longMsg });
  check(sent.ok && sent.notice.text.length === 160, "announcement is capped at 160 characters");
  await a.waitForSelector("#notice:not([hidden])", { timeout: 8000 }).then(() => check(true, "announcement pops up on an open phone"), () => check(false, "announcement on phone"));
  check((await a.textContent("#noticeText")).startsWith("<b>Food</b>") && !(await a.$("#noticeText b")), "announcement text is shown as text, never as HTML");
  await tv.waitForSelector("#tvNotice:not([hidden])", { timeout: 8000 }).then(() => check(true, "announcement shows on the TV"), () => check(false, "announcement on TV"));
  await a.waitForTimeout(900); await shot(tv, "tv-notice"); await shot(a, "phone-notice");
  await a.click("#noticeX");
  check(await a.isHidden("#notice"), "a guest can dismiss it");
  await a.reload(); await a.waitForTimeout(1500);
  check(await a.isHidden("#notice"), "a dismissed announcement stays dismissed on that phone");
  const lateN = await (await browser.newContext({ ...devices["Pixel 7"] })).newPage(); watch(lateN, "late-notice");
  await lateN.goto(BASE + "/#code=" + encodeURIComponent(CODE));
  await lateN.waitForSelector("#notice:not([hidden])", { timeout: 10000 }).then(() => check(true, "a late joiner sees the current announcement"), () => check(false, "late joiner sees it"));
  await H("/api/host/notice", { clear: true });
  await lateN.waitForSelector("#notice", { state: "hidden", timeout: 8000 }).then(() => check(true, "Clear takes it down everywhere"), () => check(false, "clear"));
  await tv.waitForSelector("#tvNotice", { state: "hidden", timeout: 8000 });
  /* Host sign in: gate page, inside the app, and the TV; old links keep working */
  const hg = await (await browser.newContext({ ...devices["iPhone 13"] })).newPage(); watch(hg, "host-gate");
  await hg.goto(BASE + "/");
  await hg.waitForSelector("#toHost");
  check((await hg.textContent("#toHost")).trim() === "Host sign in", "gate page has a Host sign in link");
  await hg.click("#toHost"); check(await hg.isHidden("#code") && /Host sign in/.test(await hg.textContent("#hostTitle")), "the host link shows only the host form, with a heading");
  check(await hg.getAttribute("#hkey", "type") === "password" && await hg.getAttribute("#hkey", "autocomplete") === "current-password" && await hg.getAttribute("#hostForm input[autocomplete=username]", "name") === "username", "host key is masked and password-manager friendly");
  await hg.click("#hostForm .showkey");
  check(await hg.getAttribute("#hkey", "type") === "text", "Show reveals the host key");
  await hg.fill("#hcode", CODE); await hg.fill("#hkey", "wrong-key-123");
  await hg.click("#hostForm button[type=submit]");
  await hg.waitForFunction(() => /didn’t work|Too many/.test(document.getElementById("hmsg").textContent), null, { timeout: 8000 }).then(() => check(true, "a wrong host key is refused on the gate"), () => check(false, "wrong host key on gate"));
  check((await hg.evaluate(() => fetch("/api/me").then((r) => r.status))) === 401, "a wrong host key does not quietly let the phone in as a guest");
  await hg.fill("#hkey", KEY);
  await Promise.all([hg.waitForNavigation(), hg.click("#hostForm button[type=submit]")]);
  await hg.waitForSelector("#host:not([hidden])", { timeout: 10000 }).then(() => check(true, "passcode + host key on the gate opens the host controls"), () => check(false, "gate host sign in"));
  await shot(hg, "host-signed-in");

  await b.evaluate(() => { location.hash = "#more"; }); await b.waitForTimeout(200);
  check(await b.isVisible("#hostEntry") && await b.isHidden('#tabs a[data-tab="host"]'), "a guest sees a quiet Hosts: sign in link on More, and no Host tab");
  await b.click("#hostEntry"); await b.waitForTimeout(200);
  check(await b.isVisible("#hostSign h2") && await b.isHidden("#host") && await b.getAttribute("#hsKey", "type") === "password", "it opens Host sign in on its own screen, key masked");
  await shot(b, "host-sign-in-more");
  await b.fill("#hsKey", "wrong-key-123"); await b.click("#hostSignForm button[type=submit]");
  await b.waitForFunction(() => /didn’t work|Too many/.test(document.getElementById("hsMsg").textContent), null, { timeout: 8000 }).then(() => check(true, "a wrong host key is refused in the app"), () => check(false, "wrong key in app"));
  check(await b.isHidden("#host"), "no host controls after a wrong key");
  await b.fill("#hsKey", KEY); await b.click("#hostSignForm button[type=submit]");
  await b.waitForSelector("#host:not([hidden])", { state: "attached", timeout: 8000 }).then(() => check(true, "a guest already in signs in with only the host key"), () => check(false, "in-app host sign in"));
  check(await b.isVisible("#hostChip") && await b.isHidden("#hostOn") && await b.isHidden("#hostSign"), "host mode is a small Host button in the band, no card on the Host tab");
  await b.click("#hostChip");
  check(await b.isVisible("#hostOn") && await b.isVisible("#hostOff"), "the Host button opens a flyout with Leave host mode");
  await b.waitForFunction(() => /Host key accepted/.test(document.getElementById("hostKeySt").textContent), null, { timeout: 8000 }).then(() => check(true, "it says the host key was accepted"), () => check(false, "key accepted line"));
  await b.click("#hostOff");
  check(await b.isVisible("#host") && /Tap again/.test(await b.textContent("#hostOff")), "Leave host mode asks for a second tap");
  await b.click("#hostOff"); await b.waitForTimeout(200);
  check(await b.isHidden("#host") && await b.isVisible("#hostSign") && await b.isHidden("#hostChip") && await b.isHidden("#hostOn") && !(await b.evaluate(() => localStorage.getItem("ckc-host"))), "Leave host mode turns it off, removes the Host button and forgets the key");

  const tv2 = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(); watch(tv2, "tv2");
  await tv2.goto(BASE + "/screen.html#code=" + encodeURIComponent(CODE));
  await tv2.waitForSelector("#tvHostBtn", { timeout: 15000 });
  check(await tv2.isHidden("#hostKeys") && (await tv2.textContent("#tvHostBtn")) === "Host sign in", "a TV opened without the host link shows Host sign in");
  await tv2.click("#tvHostBtn");
  await tv2.fill("#tvKey", KEY);
  await shot(tv2, "tv-host-sign-in");
  await Promise.all([tv2.waitForNavigation(), tv2.click("#tvHostForm button[type=submit]")]);
  await tv2.waitForSelector("#hostKeys:not([hidden])", { timeout: 10000 }).then(() => check(true, "TV signs in with the host key"), () => check(false, "TV host sign in"));
  check((await tv2.textContent("#tvHostBtn")) === "Leave host mode", "TV offers Leave host mode");
  await Promise.all([tv2.waitForNavigation(), tv2.click("#tvHostBtn")]);
  await tv2.waitForSelector("#tvHostBtn");
  check(await tv2.isHidden("#hostKeys"), "TV leaves host mode");
  /* Notes to players: sealed on the server until the host opens them */
  await b.evaluate(() => fetch("/api/message", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ to: 2, text: "Sealed words for the player", cid: "seal-1" }) }));
  const gst = await a.evaluate(() => fetch("/api/state").then((r) => r.json()));
  check(gst.messages.length === 0 && gst.notes.count >= 1 && gst.notes.open === false && gst.notes.counts[2] >= 1, "guests get note counts only, never the words, while sealed");
  const sse = await a.evaluate(() => new Promise((res) => { const es = new EventSource("/api/events"); es.addEventListener("state", (e) => { es.close(); res(e.data); }); setTimeout(() => res(""), 5000); }));
  check(sse && !/Sealed words/.test(sse), "the live stream never carries sealed notes");
  check((await a.evaluate(() => fetch("/api/host/notes").then((r) => r.status))) === 403, "a guest can't fetch the notes");
  const hn = await tv.evaluate((k) => fetch("/api/host/notes", { headers: { "X-Host-Key": k } }).then((r) => r.json()), KEY);
  check(hn.messages.some((m) => /Sealed words/.test(m.text)), "the host can read the sealed notes");
  /* a later star draw can put the winner card on any phone; close it before tapping underneath */
  for (const p of [a, b, c]) await p.evaluate(() => { const w = document.getElementById("starWin"); if (w && !w.hidden) document.getElementById("swLater").click(); }).catch(() => {});
  await a.evaluate(() => { location.hash = "#more"; });
  await a.waitForTimeout(400);
  await a.click("#keepChips button:nth-child(3)");
  check(await a.isVisible("#keepSealed") && /waiting/.test(await a.textContent("#keepSealed")) && (await a.$$("#keepList li")).length === 0, "a guest sees how many notes are waiting, not the notes");
  await shot(a, "notes-sealed");
  check((await P(a, "/api/host/notes", { open: true })).status === 403, "only the host can open the notes");
  await H("/api/host/notes", { open: true });
  await a.waitForSelector("#keepList li", { timeout: 8000 }).then(() => check(true, "after the host opens them, guests can read and save notes"), () => check(false, "notes open for guests"));
  check(/Sealed words/.test(JSON.stringify(await a.evaluate(() => fetch("/api/state").then((r) => r.json())))), "open notes are in the shared state");
  await H("/api/host/notes", { open: false });
  await a.waitForSelector("#keepList li", { state: "detached", timeout: 8000 }).then(() => check(true, "sealing again hides them from guests"), () => check(false, "reseal"));
  check(errs.length === 0, "no page errors" + (errs.length ? ": " + errs.join(" | ") : ""));
  await browser.close();
  console.log(fails ? fails + " check(s) failed" : "All checks passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error("FAIL", e.message); process.exit(1); });
