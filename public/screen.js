/* The TV: /screen.html#host=KEY in any browser. Shows the tree lighting up, playing now,
 * the rotating join code, team sparks and spark spreaders (guests and teams only: nothing rates a player). */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  var C = window.CKC, PERF = C.PERF, PIECE = C.PIECE, N = PERF.length;

  var m = location.hash.match(/(?:^#|&)host=([A-Za-z0-9_-]{4,64})/);
  if (m) { try { localStorage.setItem("ckc-host", m[1]); } catch (e) {} history.replaceState(null, "", location.pathname); }
  var KEY = ""; try { KEY = localStorage.getItem("ckc-host") || ""; } catch (e) {}
  if (KEY) $("hostKeys").hidden = false;

  /* ---------- Host sign in / Leave host mode (same server check as the phones) ---------- */
  $("tvHostBtn").textContent = KEY ? "Leave host mode" : "Host sign in";
  $("tvPortraitHost").textContent = $("tvHostBtn").textContent;
  $("tvPortraitHost").addEventListener("click", function () { $("tvHostBtn").click(); });
  $("tvHostBtn").addEventListener("click", function () {
    if (KEY) { try { localStorage.removeItem("ckc-host"); } catch (e) {} location.reload(); return; }
    $("tvHostMsg").textContent = ""; $("tvHost").hidden = false; $("tvKey").focus();
  });
  $("tvHostCancel").addEventListener("click", function () { $("tvHost").hidden = true; $("tvKey").value = ""; });
  $("tvShow").addEventListener("click", function () { var i = $("tvKey"), on = i.type === "password"; i.type = on ? "text" : "password"; this.textContent = on ? "Hide key" : "Show key"; this.setAttribute("aria-pressed", on ? "true" : "false"); });
  $("tvHostForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var k = $("tvKey").value.trim(); if (!k) return;
    $("tvHostMsg").textContent = "Checking…";
    fetch("/api/host/check", { method: "POST", headers: { "Content-Type": "application/json", "X-Host-Key": k }, body: "{}", credentials: "same-origin" }).then(function (r) {
      if (r.ok) { try { localStorage.setItem("ckc-host", k); } catch (x) {} location.reload(); return; }
      $("tvHostMsg").textContent = r.status === 429 ? "Too many tries. Wait a minute and try again." : "That host key didn’t work.";
    }, function () { $("tvHostMsg").textContent = "No connection. Try again in a moment."; });
  });

  var S = { now: -1, cheers: 0, teams: null, moment: null, tree: {}, spark: {}, chain: [], leaders: [], guests: 0, star: null, family: [] };
  function ico(kind, px, team) { return CKCTree.icon(kind, px, team); }
  function setBtn(b, kind, text) { b.textContent = ""; b.appendChild(ico(kind, 18)); b.appendChild(document.createTextNode(text)); }
  setBtn($("soundBtn"), "bell", "Turn on the chimes"); setBtn($("starBtn"), "star", "Run the star draw");
  var tree = CKCTree.create($("tvTree"), { id: "tv", names: true, callouts: true, big: true, sound: true }); // CKCSound decides what is heard
  var first = true;

  /* ---------- sound needs one tap on most TV browsers ---------- */
  /* operator buttons fade in on a touch, a click or a mouse move, and out again after 12 s */
  var wakeT = 0;
  function wake() { document.body.classList.add("awake"); clearTimeout(wakeT); wakeT = setTimeout(function () { document.body.classList.remove("awake"); }, 12000); }
  ["pointermove", "pointerdown", "keydown", "touchstart"].forEach(function (t) { window.addEventListener(t, wake, { passive: true }); });
  /* ---------- sound: a visible pill until the browser lets it play; host volume, Mute and Music ---------- */
  $("soundBtn").hidden = true; // replaced by the pill
  CKCSound.attachPill($("soundPill"));
  function renderSound() {
    var d = S.sound || { vol: 50, mute: false, music: true }; CKCSound.set(d);
    $("tvVol").textContent = d.vol; $("tvMute").textContent = d.mute ? "Unmute" : "Mute"; $("tvMute").setAttribute("aria-pressed", String(d.mute));
    $("tvMusic").textContent = d.music ? "Music on" : "Music off"; $("tvMusic").setAttribute("aria-pressed", String(d.music));
    earsSync();
  }
  /* ---------- reindeer and Santa's sleigh ---------- */
  var lastSleigh = -Infinity, sleighLog = [];
  function liveKind() { var F = C.follow(S.now, S.nowAt ? Date.now() - skew - S.nowAt : Infinity); return C.stage(F.now, { around: F.clock }).kind; }
  function sleigh(big, why, force) {
    var k = liveKind(), t = performance.now();
    if (!force && (k === "play" || k === "sing")) { sleighLog.push({ why: why, flew: false, reason: "performance" }); return false; } // never over the music
    if (!force && t - lastSleigh < 60000) { sleighLog.push({ why: why, flew: false, reason: "rate" }); return false; } // at most one a minute
    var top = document.querySelector(".tv .top"), minTop = top ? top.getBoundingClientRect().bottom : 0;
    if (!CKCSleigh.fly({ big: big, minTop: minTop })) { sleighLog.push({ why: why, flew: false, reason: "busy" }); return false; }
    lastSleigh = t; CKCSound.play("sleigh"); sleighLog.push({ why: why, flew: true, big: big }); return true;
  }
  /* "Listen for a cheer": loudness only, on this TV, when a host turns it on */
  var earsOn = false;
  function earsSync() {
    var want = !!(S.sound && S.sound.listen && KEY);
    if (want && !earsOn) { earsOn = true; CKCEars.start({ onCheer: function () { sleigh(false, "loud room"); }, onStatus: function (m) { if (!S.sound || S.sound.mic !== m) soundPost({ mic: m }); if (m !== "ok") earsOn = false; } }); }
    else if (!want && earsOn) { earsOn = false; CKCEars.stop(); }
  }
  function soundPost(b) { fetch("/api/host/sound", { method: "POST", headers: { "Content-Type": "application/json", "X-Host-Key": KEY }, body: JSON.stringify(b), credentials: "same-origin" }).then(function (r) { return r.json(); }).then(function (j) { if (j && j.sound && (!S.sound || (j.sound.at || 0) >= (S.sound.at || 0))) { S.sound = j.sound; renderSound(); } }).catch(function () {}); }
  $("tvVolDown").addEventListener("click", function () { soundPost({ vol: Math.max(0, (S.sound ? S.sound.vol : 50) - 10) }); });
  $("tvVolUp").addEventListener("click", function () { soundPost({ vol: Math.min(100, (S.sound ? S.sound.vol : 50) + 10) }); });
  $("tvMute").addEventListener("click", function () { soundPost({ mute: !(S.sound && S.sound.mute) }); });
  $("tvMusic").addEventListener("click", function () { soundPost({ music: !(S.sound ? S.sound.music : true) }); });

  /* ---------- playing now ---------- */
  var skew = 0; // the server's clock, for how long ago the host last moved the marker
  function renderNow() {
    var F = C.follow(S.now, S.nowAt ? Date.now() - skew - S.nowAt : Infinity), i = F.now, st = C.stage(i, { around: F.clock });
    CKCSound.mode(st.kind);
    if (st.kind === "play") {
      $("nowLbl").textContent = (F.clock ? "Around now · " : "Now playing · ") + (i + 1) + " of " + PERF.length;
      $("nowName").textContent = PERF[i].name + " · " + PERF[i].p.map(function (k) { return PIECE[k].t; }).join(", ");
      $("nowNext").textContent = i + 1 < N ? "Up next: " + PERF[i + 1].name : "Up next: the carol sing-along";
      $("nowName").classList.toggle("long", $("nowName").textContent.length > 44); // three pieces: smaller, so no title is cut off
    } else {
      $("nowName").classList.remove("long");
      $("nowLbl").textContent = st.label; $("nowName").textContent = st.name;
      if (st.kind === "sing" && S.sing && PIECE[S.sing]) { $("nowLbl").textContent = "Now singing"; $("nowName").textContent = PIECE[S.sing].t; }
      $("nowNext").textContent = st.preview ? C.scheduleLine() : st.kind === "sing" ? (S.sing && PIECE[S.sing] ? "The words are open on your phone" : "Words are on the Sing tab of your phone") : st.kind === "end" ? "Save your tree picture on your phone: Tree tab" : st.next;
    }
  }
  setInterval(renderNow, 30000); // the clock leads before the start and after the day, so keep it current

  /* ---------- the tree ---------- */
  var lastLights = null;
  function renderTree() {
    tree.setTree(S.tree, first);
    var n = CKCTree.lights(S); tree.setLights(n);
    if (lastLights != null && n > lastLights) CKCSound.play("light"); lastLights = n; tree.setStar(!!S.star && !starHold, first);
    $("lightFill").style.width = (n / CKCTree.BULBS * 100).toFixed(1) + "%";
    var baubles = Object.keys(S.tree || {}).length;
    $("lightTxt").textContent = n >= CKCTree.BULBS ? "Every light is on!  " + baubles + " baubles hung" : n + " of " + CKCTree.BULBS + " lights on · " + baubles + (baubles === 1 ? " bauble" : " baubles") + " hung";
    first = false;
  }

  /* ---------- boards ---------- */
  var lastTop = {};
  /* Late in the day the panels fill up: keep the top of each list that fits and say how many more,
     so nothing is ever cut off at the bottom of the TV. */
  function fitSide() {
    var side = document.querySelector(".side"), lb = $("tvLeaders"), ch = $("tvChain"), chp = ch.parentNode;
    if (!side.clientHeight) return; // not on screen (another TV view is up): fit when it comes back
    [].forEach.call(document.querySelectorAll(".side li.more"), function (m) { m.remove(); });
    var cut = 0;
    chp.hidden = false; // the chain panel is sized by its lines: drop the oldest lines while the side overflows
    var over = function () { return side.scrollHeight > side.clientHeight + 1; };
    while (over() && ch.children.length > 1) ch.lastElementChild.remove(); // keep at least the newest line
    while (over() && lb.children.length > 2) { var mm = lb.querySelector("li.more"); lb.children[lb.children.length - (mm ? 2 : 1)].remove(); cut++; if (!mm) { mm = el("li", "more"); lb.appendChild(mm); } mm.textContent = "+ " + cut + " more spreading the spark"; }
    if (over()) chp.hidden = true; // still no room: the spark lines wait for a quieter moment
  }
  // lists are trimmed against the laid-out height, so fit again once fonts and the tree have settled
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { renderBoards(); });
  window.addEventListener("load", function () { setTimeout(renderBoards, 300); });
  var sideH = 0;
  if (window.ResizeObserver) new ResizeObserver(function () { var h = document.querySelector(".side").clientHeight; if (h && h !== sideH) { sideH = h; renderBoards(); } }).observe(document.querySelector(".side"));
  else window.addEventListener("resize", function () { renderBoards(); });
  function renderBoards() {
    var t = S.teams, ul = $("tvTeams"); ul.textContent = "";
    if (t) {
      var order = []; for (var k = 0; k < t.n; k++) order.push(k);
      order.sort(function (a, b) { return t.score[b] - t.score[a] || a - b; });
      order.forEach(function (i) {
        var li = el("li"), sw = el("span", "sw"); sw.style.background = CKCTree.TEAM[i];
        li.appendChild(sw); var nm = el("span", "nm"); nm.appendChild(ico("team", 22, i)); nm.appendChild(el("span", "tn", t.names[i])); li.appendChild(nm); li.appendChild(el("span", "pts", String(t.score[i]))); ul.appendChild(li);
      });
    }
    var lb = $("tvLeaders"), seen = {}; lb.textContent = "";
    (S.leaders || []).forEach(function (g) {
      var li = el("li", lastTop[g.nick] != null && lastTop[g.nick] !== g.baubles ? "fresh" : "");
      var nk = el("span", "nk"); if (t) { nk.appendChild(ico("team", 22, g.team)); nk.appendChild(document.createTextNode(" ")); } nk.appendChild(document.createTextNode(g.nick)); li.appendChild(nk);
      var pt = el("span", "pts", String(g.baubles)); pt.appendChild(ico("bauble", 22, g.team)); li.appendChild(pt);
      lb.appendChild(li); seen[g.nick] = g.baubles;
    });
    lastTop = seen;
    $("tvLeadersEmpty").hidden = (S.leaders || []).length > 0;
    var ch = $("tvChain"); ch.textContent = "";
    // newest first: sparks passed (joins) and cheers shared, nicknames only
    var lines = (S.chain || []).map(function (c) { return { a: c.from, t: " passed the spark to ", b: c.to, at: c.at || 0 }; })
      .concat((S.shares || []).map(function (c) { return { a: c.a, t: " shared the cheer with ", b: c.b, at: c.at || 0 }; }))
      .sort(function (x, y) { return y.at - x.at; });
    lines.slice(0, 5).forEach(function (c) {
      var li = el("li"); li.appendChild(el("b", null, c.a)); li.appendChild(document.createTextNode(c.t)); li.appendChild(el("b", null, c.b)); ch.appendChild(li);
    });
    if (!lines.length) ch.appendChild(el("li", null, "When someone joins from a friend’s phone, the spark shows here."));
    $("tvGuests").textContent = S.guests ? S.guests + (S.guests === 1 ? " phone has joined" : " phones have joined") : "Waiting for the first phone";
    renderCheers();
    // once someone has a bauble, the how-to card makes way for the scores and names (phones carry the how-to)
    var jp = document.querySelector(".side .join"); if (jp) jp.hidden = (S.leaders || []).length > 0;
    fitSide();
  }
  function renderCheers() { var b = $("tvCheers"); b.textContent = ""; if (!S.cheers) return; b.appendChild(ico("cheer", 24)); b.appendChild(document.createTextNode(S.cheers.toLocaleString() + " cheers")); }

  /* ---------- play-along question ---------- */
  function renderMoment() {
    var mo = S.moment, box = $("moment");
    box.hidden = !mo || drawing; slidesGate(); if (!mo) return;
    $("mTitle").textContent = mo.title || "Play along";
    $("mPrompt").textContent = mo.prompt || "";
    var ol = $("mOpts"); ol.textContent = "";
    mo.options.forEach(function (o, i) {
      var li = el("li"); li.appendChild(el("span", "k", "ABCDEF"[i])); li.appendChild(el("span", null, o));
      if (!mo.open && mo.reveal != null) { li.className = i === mo.reveal ? "right" : "wrong"; if (mo.tally) li.appendChild(el("span", "c", String(mo.tally[i] || 0))); }
      ol.appendChild(li);
    });
    if (mo.open) $("mFoot").textContent = mo.answered ? mo.answered + (mo.answered === 1 ? " phone has answered" : " phones have answered") : "Answer on your phone";
    else if (mo.reveal != null) {
      var won = [];
      if (S.teams && mo.teamCorrect) for (var k = 0; k < S.teams.n; k++) if (mo.teamAnswers && mo.teamAnswers[k] && mo.teamCorrect[k] * 2 > mo.teamAnswers[k]) won.push(S.teams.names[k]);
      $("mFoot").textContent = "Right answers earn a bauble." + (won.length ? " A point for " + won.join(", ") + "!" : "");
    } else $("mFoot").textContent = "";
  }

  /* ---------- star lucky draw ----------
   * Spin, show the winner, clear the card, and only then lower the star on to the tree, so the card never dims a lit star. */
  var drawing = false, starAt = null, starHold = false, drawT = 0;
  function runDraw(star) {
    drawing = true; starHold = true; slidesGate(); $("moment").hidden = true; $("draw").hidden = false;
    var h = $("drawName"); h.classList.remove("win");
    var names = (S.leaders || []).map(function (g) { return g.nick; }).concat((S.chain || []).map(function (c) { return c.to; }));
    if (names.length < 4) names = names.concat(["Jingle Otter", "Cosy Cracker", "Merry Robin", "Snowy Sprout"]);
    var t0 = performance.now(), dur = 4200, last = -1;
    $("drawFoot").textContent = "Tickets: one each, one per bauble, one per new friend you shared the cheer with, one for all three zones.";
    (function spin(now) {
      var p = (now - t0) / dur;
      if (p < 1) {
        var step = Math.floor(Math.pow(p, .5) * 40);
        if (step !== last) { last = step; h.textContent = names[(Math.random() * names.length) | 0]; if (tree.opts.sound && step % 3 === 0) CKCTree.chime(); }
        return requestAnimationFrame(spin);
      }
      h.textContent = ""; h.appendChild(ico("star", 90)); h.appendChild(document.createTextNode(star.nick)); h.classList.add("win");
      $("drawFoot").textContent = star.nick + " earned the star and is choosing a child to hang it. (" + star.tickets + (star.tickets === 1 ? " ticket" : " tickets") + " in a draw of " + star.pool + ")";
      if (tree.opts.sound) CKCTree.chime();
      clearTimeout(drawT);
      drawT = setTimeout(function () {
        $("draw").hidden = true; drawing = false;
        setSlide("tree", true);                 // the tree is clear and in view
        setTimeout(function () { starHold = false; tree.setStar(!!S.star); renderMoment(); }, 700); // then the star comes down
        setTimeout(slidesGate, 9500);
      }, 7000);
    })(t0);
  }
  var choseShown = 0;
  function tvStarChose() { // "[nickname] earned the star and chose a child to hang it", on the draw card for 8 s
    if (drawing) { setTimeout(tvStarChose, 1500); return; }
    var h = $("drawName"); h.textContent = ""; h.appendChild(ico("star", 90)); h.appendChild(document.createTextNode(S.star.nick)); h.classList.add("win");
    $("drawFoot").textContent = S.star.nick + " earned the star and chose a child to hang it. Here they come!";
    drawing = true; slidesGate(); $("moment").hidden = true; $("draw").hidden = false;
    clearTimeout(drawT); drawT = setTimeout(function () { $("draw").hidden = true; drawing = false; setSlide("tree", true); renderMoment(); setTimeout(slidesGate, 9500); }, 8000);
  }
  function checkStar() {
    var at = S.star ? S.star.at : 0;
    if (S.star && S.star.chose && S.star.choseAt !== choseShown && starAt !== null) { choseShown = S.star.choseAt; tvStarChose(); }
    if (starAt === null) { starAt = at; return; } // first load: no replay
    if (at && at !== starAt) runDraw(S.star);
    starAt = at;
  }
  var starArmed = false;
  $("starBtn").addEventListener("click", function () {
    // two taps so a stray remote click does not run the draw
    if (!starArmed) { starArmed = true; $("starBtn").textContent = "Tap again to draw"; setTimeout(function () { starArmed = false; setBtn($("starBtn"), "star", "Run the star draw"); }, 4000); return; }
    starArmed = false; setBtn($("starBtn"), "star", "Run the star draw");
    fetch("/api/host/star", { method: "POST", headers: { "Content-Type": "application/json", "X-Host-Key": KEY }, body: "{}", credentials: "same-origin" });
  });

  $("tvSave").addEventListener("click", function () {
    CKCTree.picture(S, {}).then(function (blob) {
      var url = URL.createObjectURL(blob), a = el("a"); a.href = url; a.download = "Carols-Keys-Coals-tree.png"; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    });
  });

  /* ---------- slides: the tree, the spark family, a new generation, the awards ----------
   * A question or the star draw always comes first: slides pause under them and start again from the tree. */
  var slide = { cur: "tree", ctl: null, timer: 0, order: ["tree", "family", "awards"], idx: 0, pending: null };
  var celebrated = null, pipsEl = $("pips"), stage = document.querySelector(".stage"), sstage = $("sparkStage"), ssvg = $("sparkSvg");
  function blocked() { return drawing || (S.moment && !$("moment").hidden); }
  function famReady() { return (S.family || []).length > 0; }
  function treeInfo() { var T = CKCSpark.build(S.family), L = T.order.length ? CKCSpark.layout(T) : null; return { T: T, ok: !!L && !L.failed }; }
  function playable() {
    var list = ["tree"], ti = treeInfo();
    if (famReady() && ti.ok) { list.push("family"); if (ti.T.maxG >= 2) list.push("awards"); }
    return list;
  }
  function drawPips() {
    var list = playable(); pipsEl.textContent = "";
    list.forEach(function (k) { var i = el("i"); if (k === slide.cur) i.className = "on"; pipsEl.appendChild(i); });
  }
  function stopSlide() { clearTimeout(slide.timer); if (slide.ctl) { slide.ctl.stop(); slide.ctl = null; } }
  function setSlide(name, force) {
    stopSlide(); if (name !== slide.cur) CKCSound.screen(name); slide.cur = name;
    if (name === "tree") { stage.classList.remove("away"); sstage.classList.remove("on"); sstage.setAttribute("aria-hidden", "true"); }
    else {
      var ctl = null;
      if (name === "family") ctl = CKCSpark.slide.family(ssvg, S.family);
      else if (name === "awards") ctl = CKCSpark.slide.awards(ssvg, S.family);
      else if (name === "cheer") ctl = CKCSpark.slide.cheer(ssvg, slide.pending);
      slide.ctl = ctl; stage.classList.add("away"); sstage.classList.add("on"); sstage.setAttribute("aria-hidden", "false");
      slide.timer = setTimeout(nextSlide, Math.max(9000, ctl ? ctl.dur : 9000));
      if (name === "cheer") slide.idx = 0;
    }
    drawPips();
    if (name === "tree" && !force) slide.timer = setTimeout(nextSlide, 14000);
  }
  function nextSlide() {
    if (blocked()) return;
    var list = playable(); if (slide.cur === "cheer") { slide.pending = null; return setSlide("tree"); }
    var at = list.indexOf(slide.cur), nxt = list[(at + 1) % list.length]; if (list.length === 1) nxt = "tree";
    if (nxt === slide.cur) { stopSlide(); slide.timer = setTimeout(nextSlide, 14000); return; }
    setSlide(nxt);
  }
  var gateWas = null;
  function slidesGate() {
    var b = !!blocked();
    if (b === gateWas) return; gateWas = b;
    if (b) { stopSlide(); stage.classList.remove("away"); sstage.classList.remove("on"); }
    else { setSlide("tree"); if (slide.pending && slide.pending.fresh) { slide.pending.fresh = false; setSlide("cheer", true); } }
  }
  /* a generation reached for the first time: celebrate it */
  function checkGen() {
    var T = CKCSpark.build(S.family), g = T.maxG;
    if (celebrated === null) { celebrated = g; return; }
    if (g > celebrated && g >= 2) {
      celebrated = g; var d = CKCSpark.stats(T).deep, chain = [], q = d; while (q && chain.length < 3) { chain.unshift({ nick: q.nick, g: q.g }); q = q.p; }
      slide.pending = { gen: g, nick: d.nick, chain: chain, fresh: true }; CKCSound.play("milestone");
      if (!blocked()) { slide.pending.fresh = false; setSlide("cheer", true); }
    } else if (g > celebrated) celebrated = g;
  }

  /* ---------- host announcement: a banner across the top while it is current ---------- */
  var noticeId = null;
  function renderNotice() {
    var n = S.notice, box = $("tvNotice");
    if (!n) { box.hidden = true; noticeId = null; return; }
    $("tvNoticeText").textContent = n.text;
    if (n.id !== noticeId) { noticeId = n.id; box.hidden = false; box.classList.remove("in"); void box.offsetWidth; box.classList.add("in"); }
  }

  /* ---------- quiet auto-update: reload when a new version is deployed, only in a quiet gap ----------
     Never during a question, the star draw or the wait for the winner's choice, a performance or the
     sing-along, the sleigh, or the "earned the star" card. A new version found during any of those waits
     and reloads at the next quiet check (every 20 s once one is waiting). A 401 (signed out) is retried
     with the host key, then again shortly, so the TV never silently stops updating. */
  var ver = null, verReady = false, verT = 0, verLog = [];
  function quietGap() {
    var why = drawing ? "draw" : !$("moment").hidden ? "question" : starHold ? "draw" : "";
    if (!why) { var k = liveKind(); if (k === "play") why = "performance"; else if (k === "sing") why = "sing-along"; }
    if (!why && S.star && !S.star.chose && S.star.at && Date.now() - skew - S.star.at < 15 * 60 * 1000) why = "star choice";
    if (!why && window.CKCSleigh && CKCSleigh.flying()) why = "sleigh";
    return why;
  }
  function tryReload() {
    if (!verReady) return;
    var why = quietGap(); verLog.push({ at: Date.now(), wait: why || "" });
    if (why) { clearTimeout(verT); verT = setTimeout(tryReload, 20000); return; }
    try { if (CKCSound.state().running) sessionStorage.setItem("ckc-tv-sound", "1"); } catch (e) {}
    location.reload();
  }
  function checkVersion(withKey) {
    var h = withKey && KEY ? { "X-Host-Key": KEY } : {};
    return fetch("/sw.js", { cache: "no-store", credentials: "same-origin", headers: h }).then(function (r) {
      if (r.status === 401) { verLog.push({ at: Date.now(), status: 401 }); if (!withKey && KEY) return checkVersion(true); clearTimeout(verT); verT = setTimeout(function () { checkVersion(); }, 30000); return; }
      return r.ok ? r.text().then(function (t) {
        var m = t.match(/VERSION = "([^"]+)"/); if (!m) return;
        if (ver === null) ver = m[1]; else if (m[1] !== ver) verReady = true;
        tryReload();
      }) : null;
    }).catch(function () {});
  }
  checkVersion(); setInterval(checkVersion, 3 * 60 * 1000);

  /* ---------- live ---------- */
  // each Share the cheer sends a spark of light up into the tree (transform/opacity only)
  var calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  /* A rush of shares (20 in a minute is fine) never stacks up: at most SPARK_MAX sparks fly at once, the rest just
     twinkle the tree, and the share chime plays at most every SHARE_SND_MS. Nothing queues, so a Smart TV never lags. */
  var SPARK_MAX = 4, sparksUp = 0, SHARE_SND_MS = 700, shareSndAt = 0;
  function shareChime() { var t = Date.now(); if (t - shareSndAt >= SHARE_SND_MS) { shareSndAt = t; CKCSound.play("share"); } }
  function shareSpark() {
    var host = $("tvTree"); if (!host) return;
    if (calm || !document.body.animate || sparksUp >= SPARK_MAX || document.hidden) { tree.twinkle(); return; }
    sparksUp++;
    var r = host.getBoundingClientRect(), sp = document.createElement("i"); sp.className = "tvspark"; document.body.appendChild(sp);
    var x0 = r.left + r.width * (0.2 + Math.random() * 0.6), y0 = innerHeight + 20, x1 = r.left + r.width / 2 + (Math.random() - 0.5) * r.width * 0.3, y1 = r.top + r.height * 0.45;
    var a = sp.animate([
      { transform: "translate(" + x0 + "px," + y0 + "px) scale(.6)", opacity: 0 },
      { transform: "translate(" + ((x0 + x1) / 2 + 40) + "px," + ((y0 + y1) / 2) + "px) scale(1)", opacity: 1, offset: 0.45 },
      { transform: "translate(" + x1 + "px," + y1 + "px) scale(1.6)", opacity: 1, offset: 0.85 },
      { transform: "translate(" + x1 + "px," + y1 + "px) scale(3)", opacity: 0 }
    ], { duration: 1500, easing: "cubic-bezier(.3,.6,.4,1)" });
    setTimeout(function () { tree.twinkle(); }, 1250);
    a.onfinish = a.oncancel = function () { sp.remove(); sparksUp = Math.max(0, sparksUp - 1); };
  }
  function applyGame(d) {
    if (d.guests != null && S.guests != null && d.guests > S.guests && !first) {
      var tenth = Math.floor(d.guests / 10) > Math.floor(S.guests / 10);
      CKCSound.play(tenth ? "milestone" : "join"); if (tenth) sleigh(false, d.guests + " phones");
    }
    if (d.teams && S.teams && !first) d.teams.score.forEach(function (v, i) { if (v >= 100 && (S.teams.score[i] || 0) < 100) sleigh(true, d.teams.names[i] + " passed 100"); });
    if (d.sound) { S.sound = d.sound; renderSound(); }
    ["teams", "moment", "quest", "tree", "spark", "chain", "leaders", "guests", "star", "family", "notice", "shares"].forEach(function (k) { if (d[k] !== undefined) S[k] = d[k]; }); renderNotice(); }
  function all() { renderNow(); checkStar(); renderTree(); renderBoards(); renderMoment(); checkGen(); slidesGate(); }
  function apply(type, d) {
    // the afterglow is over and the room is locked: the TV shows only the thank-you
    if ((type === "state" || type === "reset") && d && d.locked) { C.LOCKED = true; d = { now: -1, nowAt: 0, cheers: 0, tree: {}, guests: 0, chain: [], leaders: [], family: [], srv: d.srv }; }
    else if (type === "state" || type === "reset") C.LOCKED = false;
    if (type === "state" || type === "reset") { S.now = d.now; S.nowAt = d.nowAt || 0; if (d.srv) skew = Date.now() - d.srv; S.sing = d.sing || null; S.cheers = d.cheers || 0; applyGame(d); if (type === "reset") { first = true; tree.setTree({}, true); starAt = null; celebrated = 1; } all(); return; }
    if (type === "now") { if (S.now < 0 && d.now >= 0) CKCSound.play("fanfare"); S.now = d.now; S.nowAt = d.nowAt || 0; if (d.srv) skew = Date.now() - d.srv; renderNow(); }
    if (type === "sing") { if (d.sing && d.sing !== S.sing) CKCSound.play("fanfare"); S.sing = d.sing || null; renderNow(); }
    if (type === "share") { var firstShare = !(S.shares && S.shares.length); S.shares = d.shares || S.shares; shareSpark(); shareChime(); var wasC = S.cheers; if (d.cheers > S.cheers) { S.cheers = d.cheers; renderCheers(); renderTree(); } if (firstShare) sleigh(false, "first Share the cheer"); else if (Math.floor(S.cheers / 25) > Math.floor(wasC / 25)) sleigh(Math.floor(S.cheers / 100) > Math.floor(wasC / 100), S.cheers + " cheers"); renderBoards(); }
    if (type === "cheers") {
      var up = d.cheers > S.cheers, was = S.cheers; S.cheers = d.cheers; renderCheers(); if (up) { tree.twinkle(); CKCSound.play("cheer"); } renderTree();
      if (up && Math.floor(d.cheers / 25) > Math.floor(was / 25)) sleigh(Math.floor(d.cheers / 100) > Math.floor(was / 100), d.cheers + " cheers");
    }
    if (type === "sleigh") sleigh(d.big !== false, "host", true); // the host's button: now, whatever
    if (type === "game" || type === "hang" || type === "zone") { applyGame(d); checkStar(); renderTree(); renderBoards(); renderMoment(); checkGen(); }
  }
  var es = null, poll = null;
  function connect() {
    if (!window.EventSource) return startPoll();
    es = new EventSource("/api/events");
    ["state", "reset", "now", "sing", "cheers", "game", "hang", "zone", "share", "sleigh"].forEach(function (t) { es.addEventListener(t, function (e) { try { apply(t, JSON.parse(e.data)); } catch (x) {} }); });
    es.onopen = function () { $("tvConn").hidden = true; stopPoll(); };
    es.onerror = function () { $("tvConn").hidden = false; startPoll(); };
  }
  function load() { return fetch("/api/state", { credentials: "same-origin" }).then(function (r) { if (r.status === 401) { location.reload(); throw 0; } return r.json(); }).then(function (d) { apply("state", d); }); }
  function startPoll() { if (!poll) poll = setInterval(function () { load().catch(function () {}); }, 4000); }
  function stopPoll() { clearInterval(poll); poll = null; }
  window.CKCTV = { tree: tree, setSlide: function (n, p) { if (p) slide.pending = p; setSlide(n, true); }, S: S, renderNow: function () { renderNow(); }, sleigh: sleigh, sleighLog: sleighLog, sleighRest: function () { lastSleigh = -Infinity; }, sparkCap: SPARK_MAX, checkVersion: function () { return checkVersion(); }, quietGap: function () { return quietGap(); }, verLog: verLog }; // for the checks
  renderNow();
  setSlide("tree");
  load().catch(function () {}).then(connect);
})();
