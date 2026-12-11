/* The TV: /screen.html#host=KEY in any browser. Shows the tree lighting up, playing now,
 * the rotating join code, team sparks and spark spreaders (guests and teams only: nothing rates a player). */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  var C = window.CKC, PERF = C.PERF, PIECE = C.PIECE, N = PERF.length;

  var m = location.hash.match(/(?:^#|&)host=([A-Za-z0-9_-]{4,64})/);
  if (m) { try { localStorage.setItem("ckc-host", m[1]); } catch (e) {} history.replaceState(null, "", location.pathname); }
  var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var KEY = ""; try { KEY = localStorage.getItem("ckc-host") || ""; } catch (e) {}
  if (KEY) $("hostKeys").hidden = false;

  CKCArt.hydrate(document);
  function withIcon(node, name, text, px) { node.textContent = ""; node.appendChild(CKCArt.icon(name, px || 24)); node.appendChild(document.createTextNode(" " + text)); }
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
    var n = CKCTree.lights(S); tree.setLights(n); tree.setStar(!!S.star && !drawing, first);
    $("lightFill").style.width = (n / CKCTree.BULBS * 100).toFixed(1) + "%";
    var baubles = Object.keys(S.tree || {}).length;
    $("lightTxt").textContent = n >= CKCTree.BULBS ? "Every light is on! " + baubles + " baubles hung" : n + " of " + CKCTree.BULBS + " lights on · " + baubles + (baubles === 1 ? " bauble" : " baubles") + " hung";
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
        li.appendChild(sw); var tn = el("span", "tn"); tn.appendChild(CKCArt.icon(CKCArt.TEAM_ICON[i], 30)); tn.appendChild(document.createTextNode(" " + t.names[i])); li.appendChild(tn); li.appendChild(el("span", "pts", String(t.score[i]))); ul.appendChild(li);
      });
    }
    var lb = $("tvLeaders"), seen = {}; lb.textContent = "";
    (S.leaders || []).slice(0, 5).forEach(function (g) {
      var li = el("li", lastTop[g.nick] != null && lastTop[g.nick] !== g.baubles ? "fresh" : "");
      var nk = el("span", "nk"); if (t) nk.appendChild(CKCArt.icon(CKCArt.TEAM_ICON[g.team] || "bell", 26)); nk.appendChild(document.createTextNode(" " + g.nick)); li.appendChild(nk);
      var pt = el("span", "pts", String(g.baubles)); pt.appendChild(CKCArt.icon("bauble", 24)); li.appendChild(pt);
      lb.appendChild(li); seen[g.nick] = g.baubles;
    });
    lastTop = seen;
    $("tvLeadersEmpty").hidden = (S.leaders || []).length > 0;
    var ch = $("tvChain"); ch.textContent = "";
    (S.chain || []).slice(0, 2).forEach(function (c) {
      var li = el("li"); li.appendChild(el("b", null, c.from)); li.appendChild(document.createTextNode(" passed the spark to ")); li.appendChild(el("b", null, c.to)); ch.appendChild(li);
    });
    if (!(S.chain || []).length) ch.appendChild(el("li", null, "When someone joins from a friend’s phone, the spark shows here."));
    $("tvGuests").textContent = S.guests ? S.guests + (S.guests === 1 ? " phone has joined" : " phones have joined") : "Waiting for the first phone";
    renderCheers();
  }
  function renderCheers() { var c = $("tvCheers"); if (!S.cheers) { c.textContent = ""; return; } withIcon(c, "cheer", S.cheers.toLocaleString() + " cheers", 28); }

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
      if (S.teams && mo.teamCorrect) for (var k = 0; k < S.teams.n; k++) if (mo.teamAnswers && mo.teamAnswers[k] && mo.teamCorrect[k] * 2 > mo.teamAnswers[k]) won.push(S.teams.emoji[k] + " " + S.teams.names[k]);
      $("mFoot").textContent = "Right answers earn a bauble." + (won.length ? " A point for " + won.join(", ") + "!" : "");
    } else $("mFoot").textContent = "";
  }

  /* ---------- star lucky draw ---------- */
  var drawing = false, starHold = false, starAt = null;
  function runDraw(star) {
    drawing = true; $("moment").hidden = true; $("draw").hidden = false; slidesGate();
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
      withIcon(h, "star", star.nick, 80); h.classList.add("win");
      $("drawFoot").textContent = "Come and put the star on the tree! (" + star.tickets + (star.tickets === 1 ? " ticket" : " tickets") + " in a draw of " + star.pool + ")";
      if (tree.opts.sound) CKCTree.chime();
      // the winner has the stage first; then the card clears and the star is lowered onto the tree
      setTimeout(function () {
        var card = $("draw"); card.classList.add("out");
        setTimeout(function () {
          card.hidden = true; card.classList.remove("out"); drawing = false;
          tree.setStar(true); starHold = true;
          setTimeout(function () { starHold = false; renderMoment(); slidesGate(); }, 3200);
        }, still ? 0 : 450);
      }, 7000);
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
    if (!starArmed) { starArmed = true; $("starBtn").textContent = "Tap again to draw"; setTimeout(function () { starArmed = false; withIcon($("starBtn"), "star", "Star draw", 26); }, 4000); return; }
    starArmed = false; withIcon($("starBtn"), "star", "Star draw", 26);
    fetch("/api/host/star", { method: "POST", headers: { "Content-Type": "application/json", "X-Host-Key": KEY }, body: "{}", credentials: "same-origin" });
  });

  $("tvSave").addEventListener("click", function () {
    CKCTree.picture(S, {}).then(function (blob) {
      var url = URL.createObjectURL(blob), a = el("a"); a.href = url; a.download = "Carols-Keys-Coals-tree.png"; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    });
  });

  /* ---------- slides: the tree, the spark family, new-generation cheers, awards ----------
   * They rotate over the stage. A question or the star draw always comes first: slides hide at once and come back afterwards. */
  var SL = { box: $("slides"), svg: $("slideSvg"), cur: null, timer: 0, pos: -1, pending: [], maxGen: null, on: false, shownId: 0 };
  function blocked() { return drawing || starHold || (S.moment && !$("moment").hidden); }
  function slideStop() { clearTimeout(SL.timer); if (SL.cur) { SL.cur.stop(); SL.cur = null; } }
  function slideHide(fast) { SL.box.classList.remove("on"); slideStop(); if (fast) SL.box.classList.add("fast"); }
  function plan() {
    var F = CKCFamily.build(S.family), list = [{ k: "tree", ms: 15000 }];
    if (F.nodes.length) CKCFamily.pages(F).forEach(function (pg) { list.push({ k: "family", pg: pg }); });
    if (F.nodes.some(function (n) { return n.p; }) && F.roots.some(function (r) { return r.size > 1; })) list.push({ k: "awards" });
    return list;
  }
  function slideNext() {
    clearTimeout(SL.timer);
    if (!SL.on || blocked()) return;
    var d, F = CKCFamily.build(S.family);
    if (SL.pending.length) d = { k: "celebrate", nick: SL.pending.shift() };
    else { var list = plan(); SL.pos = (SL.pos + 1) % list.length; d = list[SL.pos]; }
    var run = function () {
      SL.box.classList.remove("fast"); slideStop();
      if (d.k === "tree") { SL.box.classList.remove("on"); SL.timer = setTimeout(slideNext, d.ms); return; }
      var F2 = CKCFamily.build(S.family);
      if (d.k === "celebrate" && !F2.by[d.nick]) { slideNext(); return; }
      SL.cur = d.k === "family" ? CKCFamily.family(SL.svg, F2, CKCFamily.pages(F2)[Math.min(d.pg.k, CKCFamily.pages(F2).length - 1)]) : d.k === "celebrate" ? CKCFamily.celebrate(SL.svg, F2, d.nick) : CKCFamily.awards(SL.svg, F2);
      SL.box.classList.add("on");
      SL.timer = setTimeout(slideNext, SL.cur.duration);
    };
    if (SL.box.classList.contains("on") && !still) { SL.box.classList.remove("on"); setTimeout(function () { if (!blocked() && SL.on) run(); }, 520); } else run();
  }
  function slidesGate() {
    if (!SL.on) return;
    if (blocked()) { if (SL.box.classList.contains("on") || SL.timer) { slideHide(true); SL.timer = 0; SL.paused = true; } return; }
    if (SL.paused || !SL.timer) { SL.paused = false; SL.pos = -1; clearTimeout(SL.timer); SL.timer = setTimeout(slideNext, 1500); }
  }
  function watchGenerations() {
    var F = CKCFamily.build(S.family), top = Math.min(F.max, 5);
    if (!S.family || !S.family.length) top = 0;
    if (SL.maxGen === null) { SL.maxGen = top; return; }
    for (var g = SL.maxGen + 1; g <= top; g++) {
      var who = null; F.nodes.forEach(function (n) { if (Math.min(n.g, 5) === g) who = n; });
      if (who && g >= 2) SL.pending.push(who.n);
    }
    if (top > SL.maxGen) { SL.maxGen = top; if (SL.on && !blocked() && SL.pending.length) { clearTimeout(SL.timer); SL.timer = setTimeout(slideNext, 400); } }
  }
  function startSlides() { if (SL.on) return; SL.on = true; SL.timer = setTimeout(slideNext, 12000); }

  /* ---------- live ---------- */
  function applyGame(d) { ["teams", "moment", "quest", "tree", "spark", "chain", "leaders", "guests", "star", "family"].forEach(function (k) { if (d[k] !== undefined) S[k] = d[k]; }); }
  function all() { checkStar(); renderNow(); renderTree(); renderBoards(); renderMoment(); watchGenerations(); startSlides(); }
  function apply(type, d) {
    if (type === "state" || type === "reset") { S.now = d.now; S.cheers = d.cheers || 0; applyGame(d); if (type === "reset") { first = true; tree.setTree({}, true); starAt = null; SL.maxGen = null; SL.pending = []; } all(); return; }
    if (type === "now") { S.now = d.now; renderNow(); }
    if (type === "cheers") { var up = d.cheers > S.cheers; S.cheers = d.cheers; renderCheers(); if (up) tree.twinkle(); renderTree(); }
    if (type === "game" || type === "hang" || type === "zone") { applyGame(d); checkStar(); renderTree(); renderBoards(); renderMoment(); watchGenerations(); }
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
})();
