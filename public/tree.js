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
    var bk = el("linearGradient", { id: "bark" + id, x1: 0, x2: 1 }, d);
    [["0", "#8e5d36"], [".5", "#7a4e2c"], ["1", "#563418"]].forEach(function (s) { el("stop", { offset: s[0], "stop-color": s[1] }, bk); });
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
  var live = [], fx = [], trees = [];
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function burst(tree, x, y, n, spread) {
    if (still) return;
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
      var r = live[i], t = (now - r.t0) / 1000, dy = 0, ang, idle = 1.3 * Math.sin(now / 1000 * 1.4 + r.phase);
      if (r.settle) { // placed by hand: it is already at its spot, so it just swings in
        if (!r.landed) { r.landed = true; if (r.tag) r.tag.classList.add("on"); burst(r.tree, r.x, r.y + DROP, 8, 20); if (r.tree.opts.sound) chime(); }
        ang = t < 0 ? 0 : 9 * Math.exp(-t / .8) * Math.sin(t * 2 * Math.PI / .9) + idle * Math.min(1, t / 1.2);
      } else if (t < .75) { dy = -(1 - easeOut(t / .75)) * Math.min(120, r.y + 40); ang = Math.sin(t * 9) * 4 * (1 - t / .75); }
      else {
        var s = t - .75;
        if (!r.landed) { r.landed = true; if (r.tag) r.tag.classList.add("on"); burst(r.tree, r.x, r.y + DROP, 10, 26); if (r.tree.opts.sound) chime(); }
        // sin starts at zero, so the swing begins exactly where the fall ended
        ang = 26 * Math.exp(-s / .95) * Math.sin(s * 2 * Math.PI / .9) + idle * Math.min(1, s / 1.2);
      }
      if (still) { ang = 0; dy = 0; }
      r.g.setAttribute("transform", "translate(" + r.x + " " + (r.y + dy).toFixed(1) + ")");
      r.sw.setAttribute("transform", "rotate(" + ang.toFixed(2) + ")");
    }
    for (var q = 0; q < trees.length; q++) trees[q].glide(now);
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

  /* ---- the tree itself: trunk, then layered boughs (dark behind, lighter in front) so it has real depth ---- */
  function half(x, y, len, dir, droop, th) { // one side of a bough row, from the spine out to the tip and back along the underside
    var tx = x + dir * len, ty = y + droop;
    return ["C" + (x + dir * len * .35) + " " + (y - th - 4) + " " + (x + dir * len * .78) + " " + (y - th * .3) + " " + tx + " " + ty,
      "C" + (x + dir * len * .8) + " " + (y + th * .8) + " " + (x + dir * len * .55) + " " + (y + th * 1.5) + " " + (x + dir * len * .3) + " " + (y + th * 1.4) +
      "C" + (x + dir * len * .15) + " " + (y + th * 1.7) + " " + (x + dir * len * .05) + " " + (y + th * 1.2) + " " + x + " " + (y + th)];
  }
  function boughRow(x, y, lL, lR, dL, dR, th) { // one single shape across the spine, so there is no seam down the middle
    var L = half(x, y, lL, -1, dL, th), R2 = half(x, y, lR, 1, dR, th);
    return "M" + x + " " + (y - th) + R2[0] + R2[1].replace(/^C[^C]*/, function (m) { return m; }) + "L" + x + " " + (y + th) + "Z" + "M" + x + " " + (y - th) + L[0] + L[1] + "Z";
  }
  function drawTree(svg, id) {
    var g = el("g", {}, svg), seed = 11, d = svg.querySelector("defs");
    function rnd() { seed = seed * 16807 % 2147483647; return seed / 2147483647; }
    function lin(name, stops) { var l = el("linearGradient", { id: name + id, x1: 0, y1: 0, x2: 0, y2: 1 }, d); stops.forEach(function (st) { el("stop", { offset: st[0], "stop-color": st[1] }, l); }); }
    lin("bm", [[0, "#2f7552"], [.55, "#1f5a3c"], [1, "#143a27"]]);
    lin("bf", [[0, "#4a9a70"], [.5, "#2d6f4c"], [1, "#1b4a31"]]);
    el("ellipse", { cx: 200, cy: 459, rx: 154, ry: 8, fill: "#d8c69c" }, g);
    el("ellipse", { cx: 200, cy: 458, rx: 80, ry: 4.5, fill: "#c8b383" }, g);
    el("path", { d: "M184 400L181 459L219 459L216 400Z", fill: "url(#bark" + id + ")" }, g);
    el("path", { d: "M181 456Q200 462 219 456L219 459L181 459Z", fill: "#5a3820" }, g);
    [2, 1, 0].forEach(function (ti) { // lowest tier first, so each upper tier hangs over the one below
      var t = TIERS[ti], x = t[0], y = t[1], w = t[2], b = t[3], rows = 7 + ti * 2;
      el("path", { d: "M" + x + " " + (y - 4) + "L" + (x + w * .9) + " " + (b - 8) + "L" + (x - w * .9) + " " + (b - 8) + "Z", fill: "#0d2a1b" }, g);
      [[0, "#12301f", 1.14, 0], [1, "url(#bm" + id + ")", 1, .5], [2, "url(#bf" + id + ")", .8, 0]].forEach(function (L) {
        var grp = el("g", {}, g);
        for (var k = 0; k < rows; k++) {
          var f = (k + L[3] + .6) / (rows + .2), yy = y + (b - y) * f - 6, reach = w * f * L[2] + 4;
          var lL = Math.max(14, reach * (.8 + rnd() * .22)), lR = Math.max(14, reach * (.8 + rnd() * .22)), th = 6 + f * 3.6, dr = 11 + f * 9, dd = boughRow(x, yy + rnd() * 3, lL, lR, dr + rnd() * 4, dr + rnd() * 4, th);
          el("path", { d: dd, fill: L[1] }, grp);
          if (L[0] === 2) [-1, 1].forEach(function (dir) { var len = dir < 0 ? lL : lR; for (var n = 0; n < 3; n++) { var u = .3 + n * .22 + rnd() * .05, nx = x + dir * len * u, ny = yy - th * (1 - u * .6) + 2; el("path", { d: "M" + nx.toFixed(1) + " " + ny.toFixed(1) + "l" + (dir * 3) + " " + (-3.2), stroke: "#8fd0a8", "stroke-width": .9, "stroke-linecap": "round", opacity: .5, fill: "none" }, grp); } });
        }
      });
    });
  }
  function starShape(g, cx, cy, lit) {
    var P = CKCArt.star5(cx, cy, 30, 13), C = [cx, cy], parts = el("g", {}, g);
    el("polygon", { points: CKCArt.pts(P), fill: "#F2B431", stroke: "#8C6414", "stroke-width": 2.2, "stroke-linejoin": "round" }, parts);
    for (var k = 0; k < 10; k += 2) { el("polygon", { points: CKCArt.pts([C, P[(k + 9) % 10], P[k]]), fill: lit ? "#FFE27A" : "#e6c777" }, parts); el("polygon", { points: CKCArt.pts([C, P[k], P[(k + 1) % 10]]), fill: lit ? "#D99A1F" : "#c79d44" }, parts); }
    el("polygon", { points: CKCArt.pts(P), fill: "none", stroke: "#8C6414", "stroke-width": 2, "stroke-linejoin": "round" }, parts);
    return parts;
  }

  function create(svg, opts) {
    opts = opts || {};
    var id = opts.id || "t" + Math.random().toString(36).slice(2, 7);
    var GUT = opts.names ? 130 : 0;
    svg.setAttribute("viewBox", (-GUT) + " 0 " + (400 + 2 * GUT) + " 470");
    svg.textContent = ""; if (opts.names) svg.style.overflow = "visible"; // the star is lowered in from above the tree
    defs(svg, id);
    drawTree(svg, id);
    var lg = el("g", { "class": "garland" }, svg);
    GARLANDS.forEach(function (g) { el("path", { d: "M" + g[0] + " " + g[1] + " Q200 " + (g[1] + 26 * g[4]) + " " + g[2] + " " + g[3], fill: "none", stroke: "#e9cf7a", "stroke-width": 1.4, opacity: .8 }, lg); });
    var bulbs = BULBS.map(function (b) { var c = el("circle", { cx: b[0].toFixed(1), cy: b[1].toFixed(1), r: 3.4, fill: "#b8ad8c", stroke: "#e9dfc4", "stroke-width": .7, "class": "bulb" }, lg); c.style.animationDelay = b[3] + "s"; return c; });
    var tree = { svg: svg, id: id, opts: opts, star: el("g", {}, svg), lead: el("g", { "class": "leaders" }, svg), bb: el("g", {}, svg), labels: el("g", {}, svg), spots: el("g", {}, svg), fx: el("g", {}, svg), have: {}, pickOn: false, lit: 0, settle: {}, gut: GUT };
    trees.push(tree);

    /* the star: a dashed place for it, then it is lowered on and lights */
    tree.setStar = function (lit, instant) {
      lit = !!lit;
      if (tree.starLit === lit && tree.star.firstChild) return;
      var was = tree.starLit, first = !tree.star.firstChild;
      tree.star.textContent = "";
      if (!lit) { el("polygon", { points: starPts(200, 52, 30, 13), fill: "none", stroke: "#c9962e", "stroke-width": 2.5, "stroke-dasharray": "5 4" }, tree.star); tree.starLit = false; return; }
      var glow = el("g", { opacity: 0 }, tree.star);
      el("circle", { cx: 200, cy: 52, r: 38, fill: "#ffe27a", opacity: .4, filter: "url(#soft" + id + ")" }, glow);
      for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4 + Math.PI / 8; el("line", { x1: (200 + 36 * Math.cos(a)).toFixed(1), y1: (52 + 36 * Math.sin(a)).toFixed(1), x2: (200 + 46 * Math.cos(a)).toFixed(1), y2: (52 + 46 * Math.sin(a)).toFixed(1), stroke: "#F2B431", "stroke-width": 2, "stroke-linecap": "round", opacity: .7 }, glow); }
      var body = el("g", { "class": "starlit" }, tree.star), shape = starShape(body, 200, 52, true);
      tree.starLit = true;
      var lower = was === false && !first && !instant && !still && body.animate;
      function lightUp() { glow.setAttribute("opacity", 1); if (glow.animate && !still) glow.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, easing: "ease-out" }); if (was === false && !first && !instant) { burst(tree, 200, 52, 16, 48); if (opts.sound) chime(); } }
      if (!lower) { lightUp(); return; }
      el("polygon", { points: starPts(200, 52, 30, 13), fill: "none", stroke: "#c9962e", "stroke-width": 2.5, "stroke-dasharray": "5 4" }, tree.star).setAttribute("opacity", .6);
      shape.style.transformOrigin = "200px 52px"; shape.style.transformBox = "view-box";
      var a2 = shape.animate([
        { transform: "translateY(-170px) rotate(-16deg)", opacity: 0, offset: 0 },
        { transform: "translateY(-120px) rotate(-8deg)", opacity: 1, offset: .12 },
        { transform: "translateY(7px) rotate(5deg)", opacity: 1, offset: .74 },
        { transform: "translateY(-2px) rotate(-2deg)", opacity: 1, offset: .88 },
        { transform: "translateY(0) rotate(0)", opacity: 1, offset: 1 }
      ], { duration: 2300, easing: "cubic-bezier(.3,.1,.3,1)", fill: "both" });
      a2.onfinish = lightUp;
    };
    tree.setStar(false);

    tree.setLights = function (n) {
      n = Math.max(0, Math.min(BULBS.length, n | 0));
      for (var i = 0; i < ORDER.length; i++) {
        var c = bulbs[ORDER[i]], on = i < n;
        c.setAttribute("fill", on ? BULBS[ORDER[i]][2] : "#b8ad8c");
        c.classList.toggle("on", on);
        if (on && i >= tree.lit && tree.lit > 0 && !still) burst(tree, BULBS[ORDER[i]][0], BULBS[ORDER[i]][1], 4, 10);
      }
      tree.lit = n;
    };
    /* a cheer adds glints that come and go; the bulbs themselves keep their own steady twinkle (no speed change, so nothing jumps) */
    var glintT = 0;
    tree.twinkle = function () {
      if (still) return;
      var now = performance.now(); if (now - glintT < 600) return; glintT = now;
      var on = []; for (var i = 0; i < tree.lit; i++) on.push(ORDER[i]);
      for (var k = 0; k < Math.min(12, on.length); k++) {
        var b = BULBS[on[(Math.random() * on.length) | 0]], r = 6 + Math.random() * 5, cx = b[0].toFixed(1), cy = b[1].toFixed(1);
        var g = el("g", { transform: "translate(" + cx + " " + cy + ")", opacity: 0 }, tree.fx);
        el("circle", { r: r * 1.5, fill: "#fff6c8", opacity: .55, filter: "url(#soft" + id + ")" }, g);
        el("path", { d: "M0 " + -r * 2.6 + "Q" + r * .22 + " " + -r * .22 + " " + r * 2.6 + " 0Q" + r * .22 + " " + r * .22 + " 0 " + r * 2.6 + "Q" + -r * .22 + " " + r * .22 + " " + -r * 2.6 + " 0Q" + -r * .22 + " " + -r * .22 + " 0 " + -r * 2.6 + "Z", fill: "#fffdf0", stroke: "#e9b83a", "stroke-width": .6 }, g);
        g.style.transformBox = "fill-box"; g.style.transformOrigin = "center";
        var an = g.animate ? g.animate([{ opacity: 0, transform: "translate(" + cx + "px," + cy + "px) scale(.2) rotate(0deg)" }, { opacity: 1, transform: "translate(" + cx + "px," + cy + "px) scale(1.15) rotate(25deg)", offset: .45 }, { opacity: 0, transform: "translate(" + cx + "px," + cy + "px) scale(.3) rotate(50deg)" }], { duration: 1000, delay: Math.random() * 1600, easing: "ease-in-out", fill: "backwards" }) : null;
        (function (gg, a) { if (a) a.onfinish = function () { gg.remove(); }; else gg.remove(); })(g, an);
      }
    };

    /* ---- names: next to the bauble while there is room, else in tidy columns either side with fine leader lines ---- */
    var EST = .6;
    function box(cx, cy, w, h, anchor) { return anchor === "start" ? [cx, cy - h, cx + w, cy + 2] : anchor === "end" ? [cx - w, cy - h, cx, cy + 2] : [cx - w / 2, cy - h, cx + w / 2, cy + 2]; }
    function hit(a, b) { return a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]; }
    function layoutLabels() {
      if (!opts.names) return;
      var ks = Object.keys(tree.have).map(Number).sort(function (a, b) { return a - b; }), recs = ks.map(function (k) { return tree.have[k]; });
      var disc = recs.map(function (r) { return [r.x - R - 1.5, r.y + DROP - R - 1.5, r.x + R + 1.5, r.y + DROP + R + 1.5]; });
      var f = 12, placed = [], ok = true;
      for (var i = 0; i < recs.length && ok; i++) {
        var r = recs[i], w = r.nick.length * f * EST, cx = r.x, cy = r.y + DROP, cands = [
          [cx, cy + R + f + 1, "middle"], [cx, cy - R - 3, "middle"], [cx + R + 3, cy + f * .35, "start"], [cx - R - 3, cy + f * .35, "end"]], found = null;
        for (var c = 0; c < cands.length && !found; c++) {
          var bx = box(cands[c][0], cands[c][1], w, f, cands[c][2]), clash = false;
          if (bx[0] < 16 || bx[2] > 384 || bx[3] > 468 || bx[1] < 4) clash = true;
          for (var j = 0; j < disc.length && !clash; j++) if (j !== i && hit(bx, disc[j])) clash = true;
          for (var j2 = 0; j2 < placed.length && !clash; j2++) if (hit(bx, placed[j2])) clash = true;
          if (!clash) found = { c: cands[c], b: bx };
        }
        if (!found) ok = false; else { placed.push(found.b); r.lab = { x: found.c[0], y: found.c[1], anchor: found.c[2], f: f, lead: false }; }
      }
      if (!ok) { // columns
        var left = [], right = [];
        recs.slice().sort(function (a, b) { return a.y - b.y || a.x - b.x; }).forEach(function (r, i) { (r.x < 200 || (r.x === 200 && i % 2) ? left : right).push(r); });
        var half = Math.max(left.length, right.length), pitch = Math.min(18, 430 / Math.max(1, half)), fs = Math.max(7.2, Math.min(15, pitch * .82, (GUT - 18) / (Math.max.apply(null, recs.map(function (r) { return r.nick.length; })) * EST)));
        [[left, "end", -12], [right, "start", 412]].forEach(function (S) {
          var arr = S[0], ys = arr.map(function (r) { return r.y + DROP; }), lo = 26, hi = 452;
          for (var i = 0; i < ys.length; i++) ys[i] = Math.max(ys[i], i ? ys[i - 1] + pitch : lo);
          for (var i2 = ys.length - 1; i2 >= 0; i2--) ys[i2] = Math.min(ys[i2], i2 < ys.length - 1 ? ys[i2 + 1] - pitch : hi);
          arr.forEach(function (r, i) { r.lab = { x: S[2], y: ys[i] + fs * .35, anchor: S[1], f: fs, lead: true, ly: ys[i], side: S[1] === "end" ? -1 : 1 }; });
        });
      }
      recs.forEach(function (r) {
        var L = r.lab, t = r.tag; t.setAttribute("text-anchor", L.anchor); t.setAttribute("font-size", L.f.toFixed(1)); t.setAttribute("stroke-width", L.lead ? 2.6 : 3);
        if (!r.cur || tree.instant) r.cur = { x: L.x, y: L.y }; r.tgt = L;
        if (r.ld) r.ld.style.display = L.lead ? "" : "none";
      });
      tree.moving = true; if (tree.instant) tree.glide(0);
    }
    tree.glide = function (now) {
      if (!tree.moving) return;
      var still2 = true;
      Object.keys(tree.have).forEach(function (k) {
        var r = tree.have[k]; if (!r.tgt || !r.cur) return;
        var dx = r.tgt.x - r.cur.x, dy = r.tgt.y - r.cur.y;
        if (Math.abs(dx) + Math.abs(dy) > .05 && !tree.instant && !still) { r.cur.x += dx * .16; r.cur.y += dy * .16; still2 = false; } else { r.cur.x = r.tgt.x; r.cur.y = r.tgt.y; }
        r.tag.setAttribute("x", r.cur.x.toFixed(1)); r.tag.setAttribute("y", r.cur.y.toFixed(1));
        if (r.tgt.lead) {
          var ax = r.tgt.side < 0 ? r.cur.x + 3 : r.cur.x - 3, ay = r.cur.y - r.tgt.f * .35, bx = r.x + (r.cur.x < 200 ? -R * .6 : R * .6), by = r.y + DROP;
          r.ld.setAttribute("d", "M" + bx.toFixed(1) + " " + by.toFixed(1) + "L" + (ax + (r.tgt.side < 0 ? 7 : -7)).toFixed(1) + " " + ay.toFixed(1) + "L" + ax.toFixed(1) + " " + ay.toFixed(1));
        }
      });
      if (still2) tree.moving = false;
    };

    var twT;
    tree.setTree = function (map, quiet) {
      map = map || {}; var changed = false;
      Object.keys(map).forEach(function (k) {
        var spot = +k, b = map[k];
        if (tree.have[spot] || !SPOTS[spot]) return;
        changed = true;
        var x = SPOTS[spot][0], yy = SPOTS[spot][1] - DROP;
        var g = el("g", { transform: "translate(" + x + " " + yy + ")" }, tree.bb), sw = bauble(id, b.team);
        g.appendChild(sw);
        var tag = null, ld = null;
        if (opts.names) {
          ld = el("path", { "class": "lead", fill: "none", stroke: "#8a7a52", "stroke-width": .5, opacity: .5 }, tree.lead); ld.style.display = "none";
          tag = el("text", { "class": "tag" + (quiet ? " on" : ""), x: x, y: yy + DROP + R + 11, "text-anchor": "middle", "font-size": 9.5, "font-weight": 800, fill: "#2B2118", "paint-order": "stroke", stroke: "#fff8e8", "stroke-width": 3, "stroke-linejoin": "round" }, tree.labels); tag.textContent = b.nick;
        }
        var st = !!tree.settle[spot]; delete tree.settle[spot];
        var rec = { g: g, sw: sw, x: x, y: yy, t0: quiet || still ? -1e9 : performance.now(), phase: spot * 1.7, tag: tag, ld: ld, nick: b.nick, tree: tree, landed: !!quiet, settle: st && !quiet };
        if (still && tag) tag.classList.add("on");
        live.push(rec); tree.have[spot] = rec;
      });
      Object.keys(tree.have).forEach(function (k) { if (!map[k]) { var r = tree.have[k]; r.g.remove(); if (r.tag) r.tag.remove(); if (r.ld) r.ld.remove(); live.splice(live.indexOf(r), 1); delete tree.have[k]; changed = true; } });
      if (changed) { tree.instant = !!quiet; layoutLabels(); tree.instant = false; }
      if (tree.pickOn) drawSpots();
    };
    /* the next bauble placed at this spot was put there by hand: it settles in place instead of dropping from above */
    tree.expect = function (spot) { tree.settle[spot] = true; };
    tree.spotPoint = function (spot) { // where the bauble's centre is on screen, and screen pixels per tree unit
      var m = svg.getScreenCTM(), p = SPOTS[spot]; if (!m || !p) return null;
      return { x: m.a * p[0] + m.c * p[1] + m.e, y: m.b * p[0] + m.d * p[1] + m.f, k: m.a };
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
    tree.vb = { w: 400 + 2 * GUT, h: 470 };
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
    var W = 1080, H = 1350, TW = 960, TH = Math.round(TW * 470 / 660);
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("xmlns", NS); svg.setAttribute("width", TW); svg.setAttribute("height", TH);
    var t = create(svg, { id: "snap", names: true });
    t.setTree(s.tree || {}, true); t.setLights(lights(s)); t.setStar(!!s.star, true);
    fx.filter(function (f) { return f.s.ownerSVGElement === svg; }).forEach(function (f) { f.s.remove(); fx.splice(fx.indexOf(f), 1); });
    var mineN = 0;
    Object.keys(s.tree || {}).forEach(function (k) {
      var b = s.tree[k], p = SPOTS[+k];
      if (!p || !opts.mine || b.nick !== opts.mine) return;
      mineN++;
      el("circle", { cx: p[0], cy: p[1], r: R + 4.5, fill: "none", stroke: "#e0b043", "stroke-width": 2.6 }, t.fx);
    });
    var xml = new XMLSerializer().serializeToString(svg);
    t.setTree({}, true); trees.splice(trees.indexOf(t), 1); // drop the snapshot from the animation lists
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
        c.fillText(n + (n === 1 ? " bauble" : " baubles") + " hung by the family" + (s.star ? " · star by " + s.star.nick : ""), W / 2, y);
        c.font = "26px " + sans; c.fillStyle = "#5E5242";
        if (opts.mine) c.fillText(mineN ? "Ours are ringed in gold: " + opts.mine : "We were " + opts.mine, W / 2, y + 44);
        c.font = "italic 28px " + serif; c.fillStyle = "#7E1717"; c.fillText("Merry Christmas from the Kyakas!", W / 2, y + 90);
        if (cv.toBlob) cv.toBlob(function (b) { b ? resolve(b) : reject(new Error("blob")); }, "image/png"); else reject(new Error("toBlob"));
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("svg")); };
      img.src = url;
    });
  }
  window.CKCTree = { create: create, bauble: lone, lights: lights, picture: picture, SPOTS: SPOTS, BULBS: BULBS.length, TEAM: TEAM, chime: chime, TIERS: TIERS };
})();
