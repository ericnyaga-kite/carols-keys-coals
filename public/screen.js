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

  var S = { now: -1, cheers: 0, teams: null, moment: null, tree: {}, spark: {}, chain: [], leaders: [], guests: 0, star: null };
  var tree = CKCTree.create($("tvTree"), { id: "tv", names: true, sound: false });
  var first = true;

  /* ---------- sound needs one tap on most TV browsers ---------- */
  $("soundBtn").addEventListener("click", function () { tree.opts.sound = true; CKCTree.chime(); $("soundBtn").hidden = true; });

  /* ---------- playing now ---------- */
  function renderNow() {
    var i = S.now;
    if (i < 0) { $("nowLbl").textContent = "The recital starts at 3:00 PM"; $("nowName").textContent = "First up: " + PERF[0].name; $("nowNext").textContent = "Grab a drink and claim your seat"; }
    else if (i >= N) { $("nowLbl").textContent = "Now"; $("nowName").textContent = "The grand carol sing-along"; $("nowNext").textContent = "Words are on the Sing tab of your phone"; }
    else {
      $("nowLbl").textContent = "Playing now · " + PERF[i].n;
      $("nowName").textContent = PERF[i].name + " · " + PERF[i].p.map(function (k) { return PIECE[k].t; }).join(", ");
      $("nowNext").textContent = i + 1 < N ? "Up next: " + PERF[i + 1].name : "Up next: the carol sing-along";
    }
  }

  /* ---------- the tree ---------- */
  function renderTree() {
    tree.setTree(S.tree, first);
    var n = CKCTree.lights(S); tree.setLights(n); tree.setStar(!!S.star);
    $("lightFill").style.width = (n / CKCTree.BULBS * 100).toFixed(1) + "%";
    var baubles = Object.keys(S.tree || {}).length;
    $("lightTxt").textContent = n >= CKCTree.BULBS ? "Every light is on! ✨  " + baubles + " baubles hung" : n + " of " + CKCTree.BULBS + " lights on · " + baubles + (baubles === 1 ? " bauble" : " baubles") + " hung";
    first = false;
  }

  /* ---------- boards ---------- */
  var lastTop = {};
  function renderBoards() {
    var t = S.teams, ul = $("tvTeams"); ul.textContent = "";
    if (t) {
      var order = []; for (var k = 0; k < t.n; k++) order.push(k);
      order.sort(function (a, b) { return t.score[b] - t.score[a] || a - b; });
      order.forEach(function (i) {
        var li = el("li"), sw = el("span", "sw"); sw.style.background = CKCTree.TEAM[i];
        li.appendChild(sw); li.appendChild(el("span", null, t.emoji[i] + " " + t.names[i])); li.appendChild(el("span", "pts", String(t.score[i]))); ul.appendChild(li);
      });
    }
    var lb = $("tvLeaders"), seen = {}; lb.textContent = "";
    (S.leaders || []).forEach(function (g) {
      var li = el("li", lastTop[g.nick] != null && lastTop[g.nick] !== g.baubles ? "fresh" : "");
      li.appendChild(el("span", "nk", (t ? t.emoji[g.team] + " " : "") + g.nick));
      li.appendChild(el("span", "pts", g.baubles + " 🎄"));
      lb.appendChild(li); seen[g.nick] = g.baubles;
    });
    lastTop = seen;
    $("tvLeadersEmpty").hidden = (S.leaders || []).length > 0;
    var ch = $("tvChain"); ch.textContent = "";
    (S.chain || []).slice(0, 5).forEach(function (c) {
      var li = el("li"); li.appendChild(el("b", null, c.from)); li.appendChild(document.createTextNode(" passed the spark to ")); li.appendChild(el("b", null, c.to)); ch.appendChild(li);
    });
    if (!(S.chain || []).length) ch.appendChild(el("li", null, "When someone joins from a friend’s phone, the spark shows here."));
    $("tvGuests").textContent = S.guests ? S.guests + (S.guests === 1 ? " phone has joined" : " phones have joined") : "Waiting for the first phone";
    renderCheers();
  }
  function renderCheers() { $("tvCheers").textContent = S.cheers ? "👏 " + S.cheers.toLocaleString() + " cheers" : ""; }

  /* ---------- play-along question ---------- */
  function renderMoment() {
    var mo = S.moment, box = $("moment");
    box.hidden = !mo || drawing; if (!mo) return;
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
      if (S.teams && mo.teamCorrect) for (var k = 0; k < S.teams.n; k++) if (mo.teamAnswers && mo.teamAnswers[k] && mo.teamCorrect[k] * 2 > mo.teamAnswers[k]) won.push(S.teams.emoji[k] + " " + S.teams.names[k]);
      $("mFoot").textContent = "Right answers earn a bauble." + (won.length ? " A point for " + won.join(", ") + "!" : "");
    } else $("mFoot").textContent = "";
  }

  /* ---------- star lucky draw ---------- */
  var drawing = false, starAt = null;
  function runDraw(star) {
    drawing = true; $("moment").hidden = true; $("draw").hidden = false;
    var h = $("drawName"); h.classList.remove("win");
    var names = (S.leaders || []).map(function (g) { return g.nick; }).concat((S.chain || []).map(function (c) { return c.to; }));
    if (names.length < 4) names = names.concat(["Jingle Otter", "Cosy Cracker", "Merry Robin", "Snowy Sprout"]);
    var t0 = performance.now(), dur = 4200, last = -1;
    $("drawFoot").textContent = "One ticket each, plus one for every bauble earned today.";
    (function spin(now) {
      var p = (now - t0) / dur;
      if (p < 1) {
        var step = Math.floor(Math.pow(p, .5) * 40);
        if (step !== last) { last = step; h.textContent = names[(Math.random() * names.length) | 0]; if (tree.opts.sound && step % 3 === 0) CKCTree.chime(); }
        return requestAnimationFrame(spin);
      }
      h.textContent = "⭐ " + star.nick; h.classList.add("win");
      $("drawFoot").textContent = "Come and put the star on the tree! (" + star.tickets + (star.tickets === 1 ? " ticket" : " tickets") + " in a draw of " + star.pool + ")";
      tree.setStar(true); if (tree.opts.sound) CKCTree.chime();
      setTimeout(function () { $("draw").hidden = true; drawing = false; renderMoment(); }, 15000);
    })(t0);
  }
  function checkStar() {
    var at = S.star ? S.star.at : 0;
    if (starAt === null) { starAt = at; return; } // first load: no replay
    if (at && at !== starAt) runDraw(S.star);
    starAt = at;
  }
  var starArmed = false;
  $("starBtn").addEventListener("click", function () {
    // two taps so a stray remote click does not run the draw
    if (!starArmed) { starArmed = true; $("starBtn").textContent = "Tap again to draw"; setTimeout(function () { starArmed = false; $("starBtn").textContent = "⭐ Star draw"; }, 4000); return; }
    starArmed = false; $("starBtn").textContent = "⭐ Star draw";
    fetch("/api/host/star", { method: "POST", headers: { "Content-Type": "application/json", "X-Host-Key": KEY }, body: "{}", credentials: "same-origin" });
  });

  $("tvSave").addEventListener("click", function () {
    CKCTree.picture(S, {}).then(function (blob) {
      var url = URL.createObjectURL(blob), a = el("a"); a.href = url; a.download = "Carols-Keys-Coals-tree.png"; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    });
  });

  /* ---------- join QR (credits nobody: the TV is the root of the spark) ---------- */
  var qrExp = 0, qrSkew = 0, qrT = null;
  function drawQr(url) {
    var q = qrcode(0, "M"); q.addData(url); q.make();
    var n = q.getModuleCount(), mg = 2, d = "";
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) d += "M" + (c + mg) + " " + (r + mg) + "h1v1h-1z";
    $("tvQr").innerHTML = '<svg viewBox="0 0 ' + (n + 2 * mg) + " " + (n + 2 * mg) + '" shape-rendering="crispEdges" role="img" aria-label="Scan to join"><rect width="100%" height="100%" fill="#fff"/><path d="' + d + '" fill="#1b1712"/></svg>';
  }
  function refreshQr() {
    clearTimeout(qrT);
    fetch("/api/qr", { headers: { "X-Host-Key": KEY }, credentials: "same-origin" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) {
      qrSkew = j.now - Date.now(); qrExp = j.expires; drawQr(j.url);
      qrT = setTimeout(refreshQr, Math.max(2000, qrExp - (Date.now() + qrSkew) + 300));
    }).catch(function () { qrT = setTimeout(refreshQr, 5000); });
  }
  setInterval(function () { if (qrExp) $("tvQrBar").style.width = (Math.max(0, qrExp - (Date.now() + qrSkew)) / 45000 * 100).toFixed(1) + "%"; }, 500);
  refreshQr();

  /* ---------- quiet auto-update: reload when a new version is deployed, never mid-question or mid-draw ---------- */
  var ver = null, verReady = false;
  function checkVersion() {
    fetch("/sw.js", { cache: "no-store", credentials: "same-origin" }).then(function (r) { return r.ok ? r.text() : ""; }).then(function (t) {
      var m = t.match(/VERSION = "([^"]+)"/); if (!m) return;
      if (ver === null) ver = m[1]; else if (m[1] !== ver) verReady = true;
      if (verReady && !drawing && $("moment").hidden) location.reload();
    }).catch(function () {});
  }
  checkVersion(); setInterval(checkVersion, 3 * 60 * 1000);

  /* ---------- live ---------- */
  function applyGame(d) { ["teams", "moment", "quest", "tree", "spark", "chain", "leaders", "guests", "star"].forEach(function (k) { if (d[k] !== undefined) S[k] = d[k]; }); }
  function all() { renderNow(); renderTree(); renderBoards(); renderMoment(); checkStar(); }
  function apply(type, d) {
    if (type === "state" || type === "reset") { S.now = d.now; S.cheers = d.cheers || 0; applyGame(d); if (type === "reset") { first = true; tree.setTree({}, true); starAt = null; } all(); return; }
    if (type === "now") { S.now = d.now; renderNow(); }
    if (type === "cheers") { var up = d.cheers > S.cheers; S.cheers = d.cheers; renderCheers(); if (up) tree.twinkle(); renderTree(); }
    if (type === "game" || type === "hang" || type === "zone") { applyGame(d); renderTree(); renderBoards(); renderMoment(); checkStar(); }
  }
  var es = null, poll = null;
  function connect() {
    if (!window.EventSource) return startPoll();
    es = new EventSource("/api/events");
    ["state", "reset", "now", "cheers", "game", "hang", "zone"].forEach(function (t) { es.addEventListener(t, function (e) { try { apply(t, JSON.parse(e.data)); } catch (x) {} }); });
    es.onopen = function () { $("tvConn").hidden = true; stopPoll(); };
    es.onerror = function () { $("tvConn").hidden = false; startPoll(); };
  }
  function load() { return fetch("/api/state", { credentials: "same-origin" }).then(function (r) { if (r.status === 401) { location.reload(); throw 0; } return r.json(); }).then(function (d) { apply("state", d); }); }
  function startPoll() { if (!poll) poll = setInterval(function () { load().catch(function () {}); }, 4000); }
  function stopPoll() { clearInterval(poll); poll = null; }
  renderNow();
  load().catch(function () {}).then(connect);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) refreshQr(); });
})();
