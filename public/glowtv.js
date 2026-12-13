/* The TV in the afterglow (after the event day, until the end date): the tree stays on the left and the right side
 * becomes a slow loop of scenes, about 24 s each with a crossfade, never the same one twice in a row:
 *   counts (baubles, guests, photos) · memory wall (most-loved and latest photos) · notes to the players (words only
 *   once the hosts have opened them) · favourite moments of the day · carol of the day · today's bauble challenge ·
 *   on the last day, a thank-you from the Kyakas.
 * A new photo or note interrupts with a "Just in" card for 8 s. A small rotating join code sits in the corner.
 * No controls on screen. The scene survives a reload (kept in this browser for 2 minutes).
 * Reads /api/state and /api/photos with the TV's host key every 20 s; nothing here changes anything. */
(function () {
  "use strict";
  var C = window.CKC, $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  var KEY = ""; try { KEY = localStorage.getItem("ckc-host") || ""; } catch (e) {}
  var H = KEY ? { "X-Host-Key": KEY } : {};
  var SCENE_MS = 24000, JUST_MS = 8000, calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var st = null, photos = [], seenPhoto = null, seenNotes = null, on = false, idx = -1, sceneT = 0, justT = 0, qrT = 0;
  var CHALLENGES = [
    "Pick your favourite moment of Saturday",
    "Leave a kind note for one of the players",
    "Add a photo from Saturday to the gallery",
    "Write a short review: what did you like most?",
    "Give a heart to the photos you love",
    "Hang your gold-ribbon bauble on the tree",
    "Save a picture of our tree to keep"
  ];
  function today() { return (C.testClock || C.clock)().day; }
  function dayIndex() { var a = Date.parse(C.EVENT_DAY + "T12:00:00Z"), b = Date.parse(today() + "T12:00:00Z"); return Math.max(0, Math.round((b - a) / 86400000) - 1); }
  function perfName(n) { return n >= 0 && n < C.PERF.length ? C.PERF[n].name : n === C.PERF.length ? "The carol sing-along" : ""; }
  function likes() { return (st && st.glow && st.glow.likes) || {}; }

  /* ---------- the scenes: each returns a node, or null when it has nothing to show ---------- */
  var SCENES = {
    counts: function () {
      var hung = Object.keys((st && st.tree) || {}).length, g = (st && st.guests) | 0, p = photos.length;
      var box = el("div", "gscene gcounts");
      box.appendChild(el("span", "lbl", "Encore until " + C.shortDay(C.afterEnd())));
      [[hung, hung === 1 ? "bauble hung" : "baubles hung"], [g, g === 1 ? "guest" : "guests"], [p, p === 1 ? "photo shared" : "photos shared"]].forEach(function (r) {
        var row = el("p", "gnum"); row.appendChild(el("b", null, String(r[0]))); row.appendChild(el("span", null, r[1])); box.appendChild(row);
      });
      return box;
    },
    wall: function () {
      var L = likes(), pics = photos.filter(function (it) { return it.kind !== "video"; });
      if (!pics.length) return null;
      var loved = pics.slice().sort(function (a, b) { return (L[b.id] | 0) - (L[a.id] | 0) || b.at - a.at; });
      var pick = [], seen = {};
      loved.slice(0, 3).concat(pics.slice(0, 6)).forEach(function (it) { if (!seen[it.id] && pick.length < 4) { seen[it.id] = 1; pick.push(it); } });
      var box = el("div", "gscene gwall"); box.appendChild(el("span", "lbl", "Memory wall"));
      var grid = el("div", "gwgrid n" + pick.length);
      pick.forEach(function (it, i) {
        var f = el("figure", "gwf"), im = el("img"); im.alt = ""; im.decoding = "async"; im.src = "/api/photos/" + it.id + (i && it.thumb ? "/thumb" : "");
        if (!calm) im.style.animationDelay = (-i * 3) + "s";
        f.appendChild(im);
        var cap = el("figcaption", null, it.nick || "A guest"); if (it.perf >= 0) cap.appendChild(el("i", null, " · " + perfName(it.perf)));
        if (L[it.id]) cap.appendChild(el("b", null, " ♥ " + L[it.id]));
        f.appendChild(cap); grid.appendChild(f);
      });
      box.appendChild(grid);
      return box;
    },
    notes: function () {
      var n = st && st.notes ? st.notes.count | 0 : 0;
      if (!n) return null;
      var box = el("div", "gscene gnotes"); box.appendChild(el("span", "lbl", "Kind words for the players"));
      var open = st.notes.open && st.messages && st.messages.length;
      if (!open) { box.appendChild(el("p", "gbig", n + (n === 1 ? " kind note is" : " kind notes are") + " waiting for the players")); box.appendChild(el("p", "gsub", "Sealed until the hosts open them. Write one on your phone: More, then Write a note.")); return box; }
      var list = st.messages.slice().sort(function (a, b) { return b.at - a.at; }), m = list[Math.floor(Date.now() / SCENE_MS) % list.length];
      var q = el("blockquote", "gquote"); q.appendChild(el("span", "gto", "For " + perfName(m.to) + ":")); q.appendChild(el("p", null, m.text)); q.appendChild(el("cite", null, m.by));
      box.appendChild(q);
      return box;
    },
    fav: function () {
      var f = (st && st.glow && st.glow.fav) || [], tot = f.reduce(function (a, b) { return a + b; }, 0);
      if (!tot) return null;
      var box = el("div", "gscene gfav"); box.appendChild(el("span", "lbl", "Favourite moments"));
      var max = Math.max.apply(null, f) || 1;
      C.MOMENTS.map(function (m, i) { return { m: m, v: f[i] | 0 }; }).sort(function (a, b) { return b.v - a.v; }).forEach(function (r) {
        var row = el("div", "gbar"); row.appendChild(el("span", "gbl", r.m));
        var tr = el("span", "gbt"), fill = el("i"); fill.style.width = (r.v / max * 100).toFixed(1) + "%"; tr.appendChild(fill); row.appendChild(tr);
        row.appendChild(el("b", null, String(r.v))); box.appendChild(row);
      });
      box.appendChild(el("p", "gsub", tot + (tot === 1 ? " pick" : " picks") + " so far. Pick yours on the Now tab."));
      return box;
    },
    carol: function () {
      var L = C.LYR; if (!L || !L.length) return null;
      var c = L[(dayIndex() * 5) % L.length], title = C.PIECE[c[0]].t, verse = c[1][0][0];
      var box = el("div", "gscene gcarol"); box.appendChild(el("span", "lbl", "Carol of the day"));
      box.appendChild(el("h2", null, title));
      var w = el("div", "gwords"), inner = el("p", calm ? "" : "roll", verse); w.appendChild(inner); box.appendChild(w);
      box.appendChild(el("p", "gsub", "Sing along at home: every word is on the Sing tab."));
      return box;
    },
    challenge: function () {
      var box = el("div", "gscene gchal"); box.appendChild(el("span", "lbl", "Today’s bauble challenge"));
      box.appendChild(el("p", "gbig", CHALLENGES[dayIndex() % CHALLENGES.length]));
      box.appendChild(el("p", "gsub", "Earn a gold-ribbon bauble on your phone, up to five a day, until the end of " + C.dayName(C.afterEnd()) + "."));
      return box;
    },
    thanks: function () {
      if (today() !== C.afterEnd()) return null;
      var box = el("div", "gscene gthanks"); box.appendChild(el("span", "lbl", "The last day of the Encore"));
      box.appendChild(el("p", "gbig", "Thank you for a wonderful week of cheer."));
      box.appendChild(el("p", "gsub", "Merry Christmas from the Kyakas! The app closes tonight at midnight."));
      return box;
    }
  };
  var ORDER = ["counts", "wall", "notes", "fav", "carol", "challenge", "thanks"];

  function show(node, cls) {
    var box = $("glowScene"), old = box.firstElementChild;
    node.classList.add("in"); if (cls) node.classList.add(cls);
    box.appendChild(node);
    requestAnimationFrame(function () { node.classList.add("on"); if (old) old.classList.remove("on"); });
    if (old) setTimeout(function () { old.remove(); }, 1000);
  }
  function next(force) {
    clearTimeout(sceneT);
    if (!on) return;
    var tries = 0, prev = idx, node = null;
    while (!node && tries < ORDER.length) { idx = (idx + 1) % ORDER.length; tries++; if (ORDER[idx] === ORDER[prev] && !force) continue; node = SCENES[ORDER[idx]](); }
    if (!node) { idx = 0; node = SCENES.counts(); }
    $("glowScene").dataset.scene = ORDER[idx];
    show(node);
    try { localStorage.setItem("ckc-tv-scene", JSON.stringify({ i: idx, at: Date.now() })); } catch (e) {}
    sceneT = setTimeout(next, SCENE_MS);
  }
  function justIn(what, node) {
    clearTimeout(justT); clearTimeout(sceneT);
    var box = el("div", "gscene gjust"); box.appendChild(el("span", "lbl", "Just in"));
    box.appendChild(el("p", "gwhat", what)); if (node) box.appendChild(node);
    $("glowScene").dataset.scene = "just";
    show(box);
    justT = setTimeout(function () { next(); }, JUST_MS);
  }

  /* ---------- data ---------- */
  function load() {
    return Promise.all([
      fetch("/api/state", { credentials: "same-origin", headers: H, cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }),
      fetch("/api/photos", { credentials: "same-origin", headers: H, cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
    ]).then(function (r) {
      if (r[0]) st = r[0];
      if (r[1] && r[1].items) photos = r[1].items;
      var newest = photos.filter(function (it) { return it.kind !== "video"; })[0], nc = st && st.notes ? st.notes.count | 0 : 0;
      if (on && seenPhoto !== null && newest && newest.id !== seenPhoto) {
        var im = el("img", "gjimg"); im.alt = ""; im.src = "/api/photos/" + newest.id; justIn("A new photo from " + (newest.nick || "a guest") + (newest.perf >= 0 ? " · " + perfName(newest.perf) : ""), im);
      } else if (on && seenNotes !== null && nc > seenNotes) justIn(nc - seenNotes === 1 ? "A new kind note for the players" : (nc - seenNotes) + " new kind notes for the players");
      seenPhoto = newest ? newest.id : ""; seenNotes = nc;
    }).catch(function () {});
  }

  /* ---------- the join code in the corner (a TV join credits nobody; it changes every 45 s) ---------- */
  function drawQr(url) {
    if (typeof qrcode !== "function") return;
    var q = qrcode(0, "M"); q.addData(url); q.make();
    var n = q.getModuleCount(), m = 2, d = "";
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) d += "M" + (c + m) + " " + (r + m) + "h1v1h-1z";
    $("glowQr").innerHTML = '<svg viewBox="0 0 ' + (n + 2 * m) + " " + (n + 2 * m) + '" shape-rendering="crispEdges" aria-hidden="true"><rect width="100%" height="100%" fill="#fff"/><path d="' + d + '" fill="#2B2118"/></svg>';
  }
  function refreshQr() {
    clearTimeout(qrT); if (!on || !KEY) return;
    fetch("/api/qr", { credentials: "same-origin", headers: H, cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j) { qrT = setTimeout(refreshQr, 15000); return; }
      drawQr(j.url); $("glowJoin").hidden = false;
      qrT = setTimeout(refreshQr, Math.max(5000, j.expires - j.now - 3000));
    }, function () { qrT = setTimeout(refreshQr, 15000); });
  }

  /* ---------- on and off with the stage ---------- */
  function check() {
    var want = C.stage(-1).kind === "glow";
    if (want === on) return;
    on = want; document.body.classList.toggle("glowtv", on);
    $("glowSide").hidden = !on; $("glowJoin").hidden = true;
    if (on) {
      var saved = null; try { saved = JSON.parse(localStorage.getItem("ckc-tv-scene") || "null"); } catch (e) {}
      idx = saved && Date.now() - saved.at < 120000 ? saved.i - 1 : -1; // back to the scene it was on before a reload
      load().then(function () { next(true); }); refreshQr();
    } else { clearTimeout(sceneT); clearTimeout(justT); clearTimeout(qrT); $("glowScene").textContent = ""; }
  }
  setInterval(function () { check(); if (on && !document.hidden) load(); }, 20000);
  check();
  window.CKCGlowTV = { next: function () { next(true); }, scene: function () { return $("glowScene").dataset.scene || ""; }, load: load, justIn: justIn, on: function () { return on; } };
})();
