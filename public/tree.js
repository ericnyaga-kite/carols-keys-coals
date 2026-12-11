/* The Light the Spark tree: one drawing used by the TV (screen.html) and the phones (index.html).
 *
 *   var t = CKCTree.create(svg, { id: "tv", names: true })
 *   t.setTree(treeMap, teams)     treeMap = { spot: {nick, team} }; new spots drop in and swing
 *   t.setLights(n)                how many bulbs are lit (0..CKCTree.BULBS)
 *   t.twinkle()                   a burst of fast twinkling (room cheers)
 *   t.setStar(lit)
 *   t.setPick(on, onPick)         glowing free spots; onPick(spot) on tap or Enter
 *   t.nearest(clientX, clientY)   nearest free spot for drag-to-hang, or -1
 *   t.highlight(spot)
 *   CKCTree.lights(state)         lit bulbs from the live state
 *   CKCTree.bauble(svg, id, team) a lone bauble (the phone's drag tray)
 */
(function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var TEAM = ["#c8283d", "#1f8a4c", "#2563eb", "#d97706"]; // Bells, Trees, Snowmen, Reindeer
  var R = 13, DROP = 26;
  var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  function el(tag, attrs, parent) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
  function mix(hex, to, k) { var a = parseInt(hex.slice(1), 16), b = to === "w" ? 0xffffff : 0; return "#" + [16, 8, 0].map(function (s) { return Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k).toString(16).padStart(2, "0"); }).join(""); }
  function starPts(cx, cy, Ro, ri) { var p = []; for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, d = i % 2 ? ri : Ro; p.push((cx + d * Math.cos(a)).toFixed(1) + "," + (cy + d * Math.sin(a)).toFixed(1)); } return p.join(" "); }

  /* bauble spots, row by row inside the three tiers */
  var TIERS = [[200, 70, 120, 205], [200, 130, 165, 300], [200, 200, 205, 420]];
  function halfWidth(y) { var w = 0; TIERS.forEach(function (t) { if (y >= t[1] && y <= t[3]) w = Math.max(w, t[2] * (y - t[1]) / (t[3] - t[1])); }); return w; }
  var SPOTS = [];
  for (var row = 0, y = 112; y <= 402 && SPOTS.length < 60; y += 29, row++) {
    var hw = halfWidth(y) - 24, step = 37, off = row % 2 ? step / 2 : 0;
    for (var x = 200 - Math.floor((hw + off) / step) * step + off; x <= 200 + hw; x += step) if (x >= 200 - hw && SPOTS.length < 60) SPOTS.push([Math.round(x), y]);
  }
  /* garland bulbs */
  var GARLANDS = [[130, 168, 270, 176, .8], [104, 228, 296, 236, .9], [90, 286, 310, 294, 1], [64, 350, 336, 360, 1.1], [44, 404, 356, 412, 1.1]];
  var BULBS = [];
  GARLANDS.forEach(function (g, r) {
    var n = 6 + r * 2;
    for (var i = 0; i <= n; i++) { var t = i / n, cy = g[1] + 26 * g[4], bx = (1 - t) * (1 - t) * g[0] + 2 * (1 - t) * t * 200 + t * t * g[2], by = (1 - t) * (1 - t) * g[1] + 2 * (1 - t) * t * cy + t * t * g[3]; BULBS.push([bx, by, ["#ffd54a", "#ff8a8a", "#9fe0ff"][(i + r) % 3], (i * 37 + r * 11) % 10 / 10]); }
  });
  // light them in a pleasing order: spread around the tree rather than left to right
  var ORDER = BULBS.map(function (_, i) { return i; }).sort(function (a, b) { return ((a * 7919) % 97) - ((b * 7919) % 97); });

  function defs(svg, id) {
    var d = el("defs", {}, svg);
    var lg = el("linearGradient", { id: "pine" + id, x1: 0, x2: 1 }, d);
    [["0", "#2E6B4B"], [".55", "#1F4D36"], ["1", "#143524"]].forEach(function (s) { el("stop", { offset: s[0], "stop-color": s[1] }, lg); });
    TEAM.forEach(function (c, t) {
      var g = el("radialGradient", { id: "sph" + id + t, cx: ".38", cy: ".32", r: ".78", fx: ".32", fy: ".26" }, d);
      [["0", mix(c, "w", .55)], [".35", c], [".8", mix(c, "k", .35)], ["1", mix(c, "k", .6)]].forEach(function (s) { el("stop", { offset: s[0], "stop-color": s[1] }, g); });
    });
    var rim = el("radialGradient", { id: "rim" + id, cx: ".5", cy: ".5", r: ".5" }, d);
    el("stop", { offset: ".72", "stop-color": "#000", "stop-opacity": "0" }, rim); el("stop", { offset: "1", "stop-color": "#000", "stop-opacity": ".28" }, rim);
    var bn = el("radialGradient", { id: "bnc" + id, cx: ".5", cy: ".5", r: ".5" }, d);
    el("stop", { offset: "0", "stop-color": "#fff", "stop-opacity": ".55" }, bn); el("stop", { offset: "1", "stop-color": "#fff", "stop-opacity": "0" }, bn);
    var cap = el("linearGradient", { id: "cap" + id, x1: 0, x2: 1 }, d);
    [["0", "#7d5a14"], [".25", "#e9c768"], [".45", "#fff3c4"], [".7", "#b8872b"], ["1", "#6e4f12"]].forEach(function (s) { el("stop", { offset: s[0], "stop-color": s[1] }, cap); });
    var cl = el("clipPath", { id: "clip" + id }, d); el("circle", { r: R - .4 }, cl);
    var f = el("filter", { id: "soft" + id, x: "-50%", y: "-50%", width: "200%", height: "200%" }, d); el("feGaussianBlur", { stdDeviation: "2.2" }, f);
  }
  function pattern(g, team) {
    if (team === 0) { el("rect", { x: -R, y: -3, width: 2 * R, height: 6, fill: "#f2cf6b", opacity: .9 }, g); el("rect", { x: -R, y: -3, width: 2 * R, height: 1, fill: "#fff6d2", opacity: .8 }, g); for (var x = -10; x <= 10; x += 5) el("circle", { cx: x, cy: 0, r: 1, fill: "#9b2033" }, g); }
    if (team === 1) for (var i = -3; i <= 3; i++) el("rect", { x: i * 7 - 1.6, y: -R - 4, width: 3.2, height: 2 * R + 8, fill: "#fff", opacity: .28, transform: "rotate(28)" }, g);
    if (team === 2) { el("path", { d: "M0 -6V6M-5.2 -3 5.2 3M-5.2 3 5.2 -3", stroke: "#fff", "stroke-width": 1.6, "stroke-linecap": "round", opacity: .9 }, g); [[0, -6], [0, 6], [-5.2, -3], [5.2, 3], [-5.2, 3], [5.2, -3]].forEach(function (p) { el("circle", { cx: p[0], cy: p[1], r: 1.1, fill: "#fff" }, g); }); }
    if (team === 3) { var s = 7; for (var k = 0; k < 26; k++) { s = s * 16807 % 2147483647; var a = (s % 628) / 100; s = s * 16807 % 2147483647; var r = (s % 1000) / 1000 * R; el("circle", { cx: (r * Math.cos(a)).toFixed(1), cy: (r * Math.sin(a)).toFixed(1), r: k % 4 ? .6 : 1.1, fill: k % 3 ? "#fff1b8" : "#fff", opacity: .85 }, g); } }
  }
  function bauble(id, team) {
    team = Math.max(0, Math.min(3, team | 0));
    var sw = el("g", {});
    el("path", { d: "M0 0 C2 4 -2 8 0 " + (DROP - R - 6), stroke: "#d9b85c", "stroke-width": 1.1, fill: "none" }, sw);
    el("path", { d: "M-2.4 -0.2 A2.4 2.4 0 1 1 2.4 -0.2", stroke: "#c9962e", "stroke-width": 1.2, fill: "none" }, sw);
    var ball = el("g", { transform: "translate(0 " + DROP + ")" }, sw);
    el("ellipse", { cx: 3.5, cy: 5, rx: R, ry: R * .9, fill: "#0b2416", opacity: .35, filter: "url(#soft" + id + ")" }, ball);
    el("circle", { r: R, fill: "url(#sph" + id + team + ")" }, ball);
    pattern(el("g", { "clip-path": "url(#clip" + id + ")" }, ball), team);
    el("circle", { r: R, fill: "url(#rim" + id + ")" }, ball);
    el("ellipse", { cx: 4, cy: 7, rx: 6, ry: 3.2, fill: "url(#bnc" + id + ")", transform: "rotate(-25 4 7)" }, ball);
    el("ellipse", { cx: -4.6, cy: -5.4, rx: 4.4, ry: 2.5, fill: "#fff", opacity: .9, transform: "rotate(-38 -4.6 -5.4)" }, ball);
    el("circle", { cx: -1.4, cy: -8.6, r: 1, fill: "#fff", opacity: .85 }, ball);
    el("rect", { x: -4.4, y: -R - 4.6, width: 8.8, height: 5.6, rx: 1.4, fill: "url(#cap" + id + ")" }, ball);
    for (var x = -2.8; x <= 2.8; x += 1.4) el("line", { x1: x, y1: -R - 4.2, x2: x, y2: -R + .6, stroke: "#7d5a14", "stroke-width": .35, opacity: .7 }, ball);
    el("circle", { cx: 0, cy: -R - 6.6, r: 2, fill: "none", stroke: "#c9962e", "stroke-width": 1 }, ball);
    return sw;
  }

  /* one animation loop for every tree on the page */
  var live = [], fx = [];
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function burst(tree, x, y, n, spread) {
    for (var k = 0; k < n; k++) {
      var a = k / n * Math.PI * 2 + Math.random() * .4, s = el("polygon", { points: starPts(0, 0, 4, 1.6), fill: k % 2 ? "#ffe27a" : "#fff" }, tree.fx);
      fx.push({ s: s, x: x, y: y, dx: Math.cos(a) * spread * (.6 + Math.random() * .6), dy: Math.sin(a) * spread * (.6 + Math.random() * .6), t0: performance.now() });
    }
  }
  var ac = null;
  function chime() {
    try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended") ac.resume(); var t = ac.currentTime;
      [1318.5, 1975.5, 2637].forEach(function (f, k) { var o = ac.createOscillator(), g = ac.createGain(); o.type = "sine"; o.frequency.value = f; g.gain.setValueAtTime(.0001, t + k * .05); g.gain.exponentialRampToValueAtTime(.12 / (k + 1), t + k * .05 + .01); g.gain.exponentialRampToValueAtTime(.0001, t + k * .05 + 1.1); o.connect(g); g.connect(ac.destination); o.start(t + k * .05); o.stop(t + k * .05 + 1.2); });
    } catch (e) {}
  }
  function frame(now) {
    for (var i = 0; i < live.length; i++) {
      var r = live[i], t = (now - r.t0) / 1000, dy = 0, ang;
      if (t < .75) { dy = -(1 - easeOut(t / .75)) * Math.min(260, r.y + 40); ang = Math.sin(t * 9) * 4 * (1 - t / .75); }
      else {
        var s = t - .75;
        if (!r.landed) { r.landed = true; if (r.tag) r.tag.classList.add("on"); burst(r.tree, r.x, r.y + DROP, 10, 26); if (r.tree.opts.sound) chime(); }
        ang = 22 * Math.exp(-s / .85) * Math.cos(s * 2 * Math.PI / .9) + 1.3 * Math.sin(now / 1000 * 1.4 + r.phase);
      }
      if (still) { ang = 0; dy = 0; }
      r.g.setAttribute("transform", "translate(" + r.x + " " + (r.y + dy).toFixed(1) + ")");
      r.sw.setAttribute("transform", "rotate(" + ang.toFixed(2) + ")");
    }
    for (var k = fx.length - 1; k >= 0; k--) {
      var f = fx[k], tt = (now - f.t0) / 700;
      if (tt >= 1) { f.s.remove(); fx.splice(k, 1); continue; }
      var e = easeOut(tt);
      f.s.setAttribute("transform", "translate(" + (f.x + f.dx * e).toFixed(1) + " " + (f.y + f.dy * e + 6 * tt * tt).toFixed(1) + ") rotate(" + tt * 120 + ") scale(" + (1 - tt * .6) + ")");
      f.s.setAttribute("opacity", (1 - tt).toFixed(2));
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  function create(svg, opts) {
    opts = opts || {};
    var id = opts.id || "t" + Math.random().toString(36).slice(2, 7);
    svg.setAttribute("viewBox", "0 0 400 470");
    svg.textContent = "";
    defs(svg, id);
    el("ellipse", { cx: 200, cy: 458, rx: 150, ry: 9, fill: "#d8c69c" }, svg);
    el("rect", { x: 182, y: 416, width: 36, height: 44, rx: 4, fill: "#7a4e2c" }, svg); el("rect", { x: 182, y: 416, width: 12, height: 44, fill: "#8e5d36" }, svg);
    TIERS.forEach(function (t) {
      var x = t[0], y = t[1], w = t[2], b = t[3];
      el("path", { d: "M" + x + " " + y + " L" + (x + w) + " " + b + " Q" + x + " " + (b + 18) + " " + (x - w) + " " + b + " Z", fill: "url(#pine" + id + ")" }, svg);
      el("path", { d: "M" + x + " " + y + " L" + (x - w) + " " + b + " Q" + (x - w / 2) + " " + (b + 9) + " " + (x - w * .25) + " " + (b + 12) + " Z", fill: "#3b7d58", opacity: .5 }, svg);
      el("path", { d: "M" + (x - w) + " " + b + " Q" + x + " " + (b + 18) + " " + (x + w) + " " + b, stroke: "#143524", "stroke-width": 3, fill: "none", opacity: .5 }, svg);
    });
    var lg = el("g", { "class": "garland" }, svg);
    GARLANDS.forEach(function (g) { el("path", { d: "M" + g[0] + " " + g[1] + " Q200 " + (g[1] + 26 * g[4]) + " " + g[2] + " " + g[3], fill: "none", stroke: "#e9cf7a", "stroke-width": 1.4, opacity: .7 }, lg); });
    var bulbs = BULBS.map(function (b) { var c = el("circle", { cx: b[0].toFixed(1), cy: b[1].toFixed(1), r: 3.4, fill: "#5d6b62", "class": "bulb" }, lg); c.style.animationDelay = b[3] + "s"; return c; });
    var tree = { svg: svg, id: id, opts: opts, star: el("g", {}, svg), bb: el("g", {}, svg), spots: el("g", {}, svg), fx: el("g", {}, svg), have: {}, pickOn: false, lit: 0 };

    tree.setStar = function (lit) {
      if (tree.star.firstChild && tree.starLit === !!lit) return;
      tree.star.textContent = "";
      if (lit) { el("circle", { cx: 200, cy: 52, r: 34, fill: "#ffe27a", opacity: .35, filter: "url(#soft" + id + ")" }, tree.star); el("polygon", { "class": "starlit", points: starPts(200, 52, 30, 13), fill: "#ffd54a", stroke: "#c9962e", "stroke-width": 2 }, tree.star); }
      else el("polygon", { points: starPts(200, 52, 30, 13), fill: "none", stroke: "#c9962e", "stroke-width": 2.5, "stroke-dasharray": "5 4" }, tree.star);
      if (lit && tree.starLit === false) burst(tree, 200, 52, 16, 48);
      tree.starLit = !!lit;
    };
    tree.setStar(false); tree.starLit = false;

    tree.setLights = function (n) {
      n = Math.max(0, Math.min(BULBS.length, n | 0));
      for (var i = 0; i < ORDER.length; i++) {
        var c = bulbs[ORDER[i]], on = i < n;
        c.setAttribute("fill", on ? BULBS[ORDER[i]][2] : "#5d6b62");
        c.classList.toggle("on", on);
        if (on && i >= tree.lit && tree.lit > 0 && !still) burst(tree, BULBS[ORDER[i]][0], BULBS[ORDER[i]][1], 4, 10);
      }
      tree.lit = n;
    };
    var twT;
    tree.twinkle = function () { svg.classList.add("cheer"); clearTimeout(twT); twT = setTimeout(function () { svg.classList.remove("cheer"); }, 2200); };

    tree.setTree = function (map, quiet) {
      map = map || {};
      Object.keys(map).forEach(function (k) {
        var spot = +k, b = map[k];
        if (tree.have[spot] || !SPOTS[spot]) return;
        var x = SPOTS[spot][0], yy = SPOTS[spot][1] - DROP;
        var g = el("g", { transform: "translate(" + x + " " + yy + ")" }, tree.bb), sw = bauble(id, b.team);
        g.appendChild(sw);
        var tag = null;
        if (opts.names) { tag = el("text", { "class": "tag" + (quiet ? " on" : ""), x: 0, y: DROP + R + 11, "text-anchor": "middle", "font-size": 8.5, "font-weight": 800, fill: "#2B2118", "paint-order": "stroke", stroke: "#fff8e8", "stroke-width": 3 }, g); tag.textContent = b.nick; }
        var rec = { g: g, sw: sw, x: x, y: yy, t0: quiet || still ? -1e9 : performance.now(), phase: spot * 1.7, tag: tag, tree: tree, landed: !!quiet };
        if (still && tag) tag.classList.add("on");
        live.push(rec); tree.have[spot] = rec;
      });
      Object.keys(tree.have).forEach(function (k) { if (!map[k]) { var r = tree.have[k]; r.g.remove(); live.splice(live.indexOf(r), 1); delete tree.have[k]; } });
      if (tree.pickOn) drawSpots();
    };
    function drawSpots() {
      tree.spots.textContent = "";
      if (!tree.pickOn) return;
      SPOTS.forEach(function (p, i) {
        if (tree.have[i]) return;
        var g = el("g", { "class": "spot", "data-i": i, tabindex: 0, role: "button", "aria-label": "Hang it here, spot " + (i + 1) }, tree.spots);
        el("circle", { cx: p[0], cy: p[1], r: R + 2 }, g);
      });
    }
    tree.setPick = function (on, cb) { tree.pickOn = !!on; tree.onPick = cb || tree.onPick; drawSpots(); };
    svg.addEventListener("click", function (e) { var t = e.target.closest && e.target.closest(".spot"); if (t && tree.pickOn && tree.onPick) tree.onPick(+t.getAttribute("data-i")); });
    svg.addEventListener("keydown", function (e) { var t = e.target.closest && e.target.closest(".spot"); if (t && (e.key === "Enter" || e.key === " ") && tree.onPick) { e.preventDefault(); tree.onPick(+t.getAttribute("data-i")); } });
    tree.nearest = function (cx, cy) {
      var pt = svg.createSVGPoint(); pt.x = cx; pt.y = cy;
      var m = svg.getScreenCTM(); if (!m) return -1;
      var q = pt.matrixTransform(m.inverse()), best = -1, bd = 1e9;
      SPOTS.forEach(function (p, i) { if (tree.have[i]) return; var d = Math.hypot(p[0] - q.x, p[1] - q.y); if (d < bd) { bd = d; best = i; } });
      return bd < 40 ? best : -1;
    };
    tree.highlight = function (spot) { [].forEach.call(tree.spots.querySelectorAll(".spot"), function (s) { s.classList.toggle("near", +s.getAttribute("data-i") === spot); }); };
    return tree;
  }

  function lone(svg, id, team) {
    svg.setAttribute("viewBox", "-20 -10 40 52"); svg.textContent = ""; defs(svg, id); svg.appendChild(bauble(id, team)); return svg;
  }
  function lights(s) {
    if (!s) return 0;
    var sp = s.spark || {};
    return Math.min(BULBS.length, 4 + (sp.joins || 0) * 2 + (sp.stations || 0) * 2 + (sp.answers || 0) + Math.floor((s.cheers || 0) / 15));
  }
  /* A keepsake picture of the tree: every bauble with its nickname, the lights, the star.
   * opts.mine = this phone's nickname (its baubles get a gold ring); opts.family = optional name typed on this phone only.
   * Resolves to a PNG Blob. Nothing is sent anywhere. */
  function picture(s, opts) {
    opts = opts || {};
    var W = 1080, H = 1350, TW = 860, TH = Math.round(TW * 470 / 400);
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("xmlns", NS); svg.setAttribute("width", TW); svg.setAttribute("height", TH);
    var t = create(svg, { id: "snap", names: true });
    t.setTree(s.tree || {}, true); t.setLights(lights(s)); t.setStar(!!s.star);
    fx.filter(function (f) { return f.s.ownerSVGElement === svg; }).forEach(function (f) { f.s.remove(); fx.splice(fx.indexOf(f), 1); });
    var mineN = 0;
    Object.keys(s.tree || {}).forEach(function (k) {
      var b = s.tree[k], p = SPOTS[+k];
      if (!p || !opts.mine || b.nick !== opts.mine) return;
      mineN++;
      el("circle", { cx: p[0], cy: p[1], r: R + 4.5, fill: "none", stroke: "#e0b043", "stroke-width": 2.6 }, t.fx);
    });
    var xml = new XMLSerializer().serializeToString(svg);
    t.setTree({}, true); // drop the snapshot's baubles from the animation list
    return new Promise(function (resolve, reject) {
      var img = new Image(), url = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml" }));
      img.onload = function () {
        var cv = document.createElement("canvas"); cv.width = W; cv.height = H;
        var c = cv.getContext("2d"), serif = 'Georgia,"Times New Roman",serif', sans = 'system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif';
        var g = c.createRadialGradient(W / 2, H * .45, 80, W / 2, H * .45, H * .75); g.addColorStop(0, "#FFFDF6"); g.addColorStop(1, "#F1E4C3");
        c.fillStyle = g; c.fillRect(0, 0, W, H);
        c.strokeStyle = "#B8872B"; c.lineWidth = 6; c.strokeRect(28, 28, W - 56, H - 56);
        c.lineWidth = 1.5; c.strokeRect(42, 42, W - 84, H - 84);
        c.textAlign = "center"; c.fillStyle = "#7A5710"; c.font = "600 26px " + sans;
        c.fillText("SATURDAY 12 DECEMBER 2026", W / 2, 104);
        c.fillStyle = "#7E1717"; c.font = "bold 64px " + serif; c.fillText("Carols, Keys & Coals", W / 2, 176);
        var top = 196;
        if (opts.family) { c.fillStyle = "#1F4D36"; c.font = "italic 40px " + serif; c.fillText(String(opts.family).slice(0, 40), W / 2, 240); top = 252; }
        var avail = H - top - 190, sc = Math.min(1, avail / TH), dw = TW * sc, dh = TH * sc;
        c.drawImage(img, (W - dw) / 2, top, dw, dh);
        URL.revokeObjectURL(url);
        var n = Object.keys(s.tree || {}).length, y = H - 150;
        c.fillStyle = "#1F4D36"; c.font = "bold 32px " + sans;
        c.fillText(n + (n === 1 ? " bauble" : " baubles") + " hung by the family" + (s.star ? " · ⭐ star by " + s.star.nick : ""), W / 2, y);
        c.font = "26px " + sans; c.fillStyle = "#5E5242";
        if (opts.mine) c.fillText(mineN ? "Ours are ringed in gold: " + opts.mine : "We were " + opts.mine, W / 2, y + 44);
        c.font = "italic 28px " + serif; c.fillStyle = "#7E1717"; c.fillText("Merry Christmas from the Kyakas!", W / 2, y + 90);
        if (cv.toBlob) cv.toBlob(function (b) { b ? resolve(b) : reject(new Error("blob")); }, "image/png"); else reject(new Error("toBlob"));
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("svg")); };
      img.src = url;
    });
  }
  window.CKCTree = { create: create, bauble: lone, lights: lights, picture: picture, SPOTS: SPOTS, BULBS: BULBS.length, TEAM: TEAM, chime: chime };
})();
