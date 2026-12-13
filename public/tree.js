/* The Light the Spark tree: one drawing used by the TV (screen.html) and the phones (index.html).
 *
 *   var t = CKCTree.create(svg, { id: "tv", names: true })
 *   t.setTree(treeMap, teams)     treeMap = { spot: {nick, team} }; new spots drop in and swing
 *   t.setLights(n)                how many bulbs are lit (0..CKCTree.BULBS)
 *   t.twinkle()                   a burst of fast twinkling (room cheers)
 *   t.setStar(lit)                lowers the star on to the tree when it goes from off to on
 *   t.hang(spot, nick, team, from)  a bauble settles from where it was let go (from = {x,y,scale} in tree units, or null)
 *   t.unhang(spot)                takes that bauble back off
 *   t.toLocal(clientX, clientY)   screen point -> tree units
 *   CKCTree.icon(kind, px, team)  drawn icons: star bauble bell tree snowman reindeer cheer sparkle
 *   t.setPick(on, onPick)         free spots you can hang on; onPick(spot) on tap or Enter
 *   t.setHolding(on)              the spots glow only while a bauble is held (dragged, or picked up with a tap)
 *   t.nearest(clientX, clientY)   nearest free spot for drag-to-hang, or -1
 *   t.highlight(spot)
 *   CKCTree.lights(state)         lit bulbs from the live state
 *   CKCTree.bauble(svg, id, team, colour)  a lone bauble (the phone's drag tray)
 *   CKCTree.COLOURS               the colours a guest can pick: [{id, name, hex}] (src/core.js checks the same ids)
 * A bauble is the guest's chosen colour, with their team's pattern on it as a small mark. Baubles hung before
 * colours existed have no colour and are drawn in their team's colour, as before.
 */
(function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var TEAM = ["#c8283d", "#1f8a4c", "#2563eb", "#d97706"]; // Bells, Trees, Snowmen, Reindeer
  var COLOURS = [
    { id: "red", name: "Red", hex: "#c8283d" }, { id: "gold", name: "Gold", hex: "#d4a23a" }, { id: "blue", name: "Blue", hex: "#2563eb" },
    { id: "silver", name: "Silver", hex: "#a7b1bf" }, { id: "green", name: "Green", hex: "#1f8a4c" }, { id: "purple", name: "Purple", hex: "#7c3aed" },
    { id: "white", name: "White", hex: "#efe9dc" }, { id: "pink", name: "Pink", hex: "#e8679f" }
  ];
  var LIGHT = { silver: 1, white: 1, gold: 1 }; // pale baubles: the team mark is drawn dark so it still shows
  function colourOf(id) { for (var i = 0; i < COLOURS.length; i++) if (COLOURS[i].id === id) return COLOURS[i]; return null; }
  var R = 14.5, DROP = 26, MARGIN_MAX = 12; // names in each margin of a busy tree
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
    TEAM.map(function (c, t) { return [t, c]; }).concat(COLOURS.map(function (c) { return [c.id, c.hex]; })).forEach(function (v) {
      var c = v[1], g = el("radialGradient", { id: "sph" + id + v[0], cx: ".38", cy: ".32", r: ".78", fx: ".32", fy: ".26" }, d);
      [["0", mix(c, "w", .55)], [".35", c], [".8", mix(c, "k", .35)], ["1", mix(c, "k", .6)]].forEach(function (s) { el("stop", { offset: s[0], "stop-color": s[1] }, g); });
    });
    var rim = el("radialGradient", { id: "rim" + id, cx: ".5", cy: ".5", r: ".5" }, d);
    el("stop", { offset: ".72", "stop-color": "#000", "stop-opacity": "0" }, rim); el("stop", { offset: "1", "stop-color": "#000", "stop-opacity": ".28" }, rim);
    var bn = el("radialGradient", { id: "bnc" + id, cx: ".5", cy: ".5", r: ".5" }, d);
    el("stop", { offset: "0", "stop-color": "#fff", "stop-opacity": ".55" }, bn); el("stop", { offset: "1", "stop-color": "#fff", "stop-opacity": "0" }, bn);
    var cap = el("linearGradient", { id: "cap" + id, x1: 0, x2: 1 }, d);
    [["0", "#7d5a14"], [".25", "#e9c768"], [".45", "#fff3c4"], [".7", "#b8872b"], ["1", "#6e4f12"]].forEach(function (s) { el("stop", { offset: s[0], "stop-color": s[1] }, cap); });
    var bk = el("linearGradient", { id: "bark" + id, x1: 0, x2: 1 }, d);
    [["0", "#9a6a3f"], [".5", "#7a4e2c"], ["1", "#4f3118"]].forEach(function (s) { el("stop", { offset: s[0], "stop-color": s[1] }, bk); });
    [["L", "#3f8f62", "#2a6c49"], ["R", "#2f7351", "#1f5238"]].forEach(function (v) {
      var bg = el("linearGradient", { id: "bough" + v[0] + id, x1: 0, y1: 0, x2: 0, y2: 1 }, d); el("stop", { offset: "0", "stop-color": v[1] }, bg); el("stop", { offset: "1", "stop-color": v[2] }, bg);
    });
    var sg = el("radialGradient", { id: "starglow" + id }, d); el("stop", { offset: "0", "stop-color": "#ffe27a", "stop-opacity": ".75" }, sg); el("stop", { offset: "1", "stop-color": "#ffe27a", "stop-opacity": "0" }, sg);
    var cl = el("clipPath", { id: "clip" + id }, d); el("circle", { r: R - .4 }, cl);
    var f = el("filter", { id: "soft" + id, x: "-50%", y: "-50%", width: "200%", height: "200%" }, d); el("feGaussianBlur", { stdDeviation: "2.2" }, f);
  }
  function pattern(g, team, dark) {
    var W = dark ? "#5b6676" : "#fff"; // the mark's ink: white on a coloured bauble, slate on a pale one
    if (team === 0) { el("rect", { x: -R, y: -3, width: 2 * R, height: 6, fill: "#f2cf6b", opacity: .9 }, g); el("rect", { x: -R, y: -3, width: 2 * R, height: 1, fill: "#fff6d2", opacity: .8 }, g); for (var x = -10; x <= 10; x += 5) el("circle", { cx: x, cy: 0, r: 1, fill: "#9b2033" }, g); }
    if (team === 1) for (var i = -3; i <= 3; i++) el("rect", { x: i * 7 - 1.6, y: -R - 4, width: 3.2, height: 2 * R + 8, fill: W, opacity: dark ? .32 : .28, transform: "rotate(28)" }, g);
    if (team === 2) { el("path", { d: "M0 -6V6M-5.2 -3 5.2 3M-5.2 3 5.2 -3", stroke: W, "stroke-width": 1.6, "stroke-linecap": "round", opacity: .9 }, g); [[0, -6], [0, 6], [-5.2, -3], [5.2, 3], [-5.2, 3], [5.2, -3]].forEach(function (p) { el("circle", { cx: p[0], cy: p[1], r: 1.1, fill: W }, g); }); }
    if (team === 3) { var s = 7; for (var k = 0; k < 26; k++) { s = s * 16807 % 2147483647; var a = (s % 628) / 100; s = s * 16807 % 2147483647; var r = (s % 1000) / 1000 * R; el("circle", { cx: (r * Math.cos(a)).toFixed(1), cy: (r * Math.sin(a)).toFixed(1), r: k % 4 ? .6 : 1.1, fill: dark ? (k % 3 ? "#8a6d1e" : W) : k % 3 ? "#fff1b8" : "#fff", opacity: .85 }, g); } }
  }
  function bauble(id, team, colour) {
    team = Math.max(0, Math.min(3, team | 0));
    var col = colourOf(colour);
    var sw = el("g", { "data-colour": col ? col.id : "team" });
    el("path", { d: "M0 0 C2 4 -2 8 0 " + (DROP - R - 6), stroke: "#d9b85c", "stroke-width": 1.1, fill: "none" }, sw);
    el("path", { d: "M-2.4 -0.2 A2.4 2.4 0 1 1 2.4 -0.2", stroke: "#c9962e", "stroke-width": 1.2, fill: "none" }, sw);
    var ball = el("g", { transform: "translate(0 " + DROP + ")" }, sw);
    el("ellipse", { cx: 3.5, cy: 5, rx: R, ry: R * .9, fill: "#0b2416", opacity: .35, filter: "url(#soft" + id + ")" }, ball);
    el("circle", { r: R, fill: "url(#sph" + id + (col ? col.id : team) + ")" }, ball);
    pattern(el("g", { "clip-path": "url(#clip" + id + ")" }, ball), team, !!(col && LIGHT[col.id]));
    el("circle", { r: R, fill: "url(#rim" + id + ")" }, ball);
    el("ellipse", { cx: 4, cy: 7, rx: 6, ry: 3.2, fill: "url(#bnc" + id + ")", transform: "rotate(-25 4 7)" }, ball);
    el("ellipse", { cx: -4.6, cy: -5.4, rx: 4.4, ry: 2.5, fill: "#fff", opacity: .9, transform: "rotate(-38 -4.6 -5.4)" }, ball);
    el("circle", { cx: -1.4, cy: -8.6, r: 1, fill: "#fff", opacity: .85 }, ball);
    el("rect", { x: -4.4, y: -R - 4.6, width: 8.8, height: 5.6, rx: 1.4, fill: "url(#cap" + id + ")" }, ball);
    for (var x = -2.8; x <= 2.8; x += 1.4) el("line", { x1: x, y1: -R - 4.2, x2: x, y2: -R + .6, stroke: "#7d5a14", "stroke-width": .35, opacity: .7 }, ball);
    el("circle", { cx: 0, cy: -R - 6.6, r: 2, fill: "none", stroke: "#c9962e", "stroke-width": 1 }, ball);
    return sw;
  }

  /* an afterglow bauble (hung after the event day): a gold ribbon round the middle and a bow at the cap */
  function ribbon(sw) {
    var gold = sw.getAttribute("data-colour") === "gold", fill = gold ? "#B3202F" : "#E9C768", edge = gold ? "#6E1019" : "#9C7420"; // on a gold bauble the ribbon is red, so it still shows
    var r = el("g", { transform: "translate(0 " + DROP + ")", "class": "ribbon" }, sw);
    el("path", { d: "M" + (-R + .6) + " 1 Q0 5.2 " + (R - .6) + " 1", stroke: fill, "stroke-width": 2.6, fill: "none" }, r);
    el("path", { d: "M" + (-R + .6) + " 1 Q0 5.2 " + (R - .6) + " 1", stroke: edge, "stroke-width": .5, fill: "none" }, r);
    el("path", { d: "M0 " + (-R - 1.4) + " L-5.2 " + (-R - 4.4) + " L-5.2 " + (-R + 1.2) + " Z M0 " + (-R - 1.4) + " L5.2 " + (-R - 4.4) + " L5.2 " + (-R + 1.2) + " Z", fill: fill, stroke: edge, "stroke-width": .5 }, r);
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
    if (window.CKCSound) { CKCSound.play("bauble"); return; } // the TV's soundscape decides when and how loud
    try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended") ac.resume(); var t = ac.currentTime;
      [1318.5, 1975.5, 2637].forEach(function (f, k) { var o = ac.createOscillator(), g = ac.createGain(); o.type = "sine"; o.frequency.value = f; g.gain.setValueAtTime(.0001, t + k * .05); g.gain.exponentialRampToValueAtTime(.12 / (k + 1), t + k * .05 + .01); g.gain.exponentialRampToValueAtTime(.0001, t + k * .05 + 1.1); o.connect(g); g.connect(ac.destination); o.start(t + k * .05); o.stop(t + k * .05 + 1.2); });
    } catch (e) {}
  }
  function spring(u) { return u >= 1 ? 1 : 1 - Math.exp(-4.6 * u) * Math.cos(6 * u); }
  function frame(now) {
    for (var i = 0; i < live.length; i++) {
      var r = live[i], t = (now - r.t0) / 1000, dx = 0, dy = 0, sc = 1, ang = 0, T0 = .75;
      if (r.from) {
        T0 = .75; var u = Math.min(1, t / T0), e = spring(u);
        dx = r.from.x * (1 - e); dy = r.from.y * (1 - e); sc = 1 + ((r.from.scale || 1) - 1) * (1 - e);
        ang = t < T0 ? Math.sin(t * 11) * 5 * (1 - u) : 0;
      } else if (t < T0) { dy = -(1 - easeOut(t / T0)) * Math.min(260, r.y + 40); ang = Math.sin(t * 9) * 4 * (1 - t / T0); }
      if (t >= T0) {
        var s = t - T0;
        if (!r.landed) { r.landed = true; if (r.tag) r.tag.classList.add("on"); burst(r.tree, r.x, r.y + DROP, 10, 26); if (r.tree.opts.sound) chime(); }
        // sine, not cosine: the swing starts from where the fall ended (zero) and builds in over the first moments
        var ramp = 1 - Math.exp(-s / .07);
        ang = (r.from ? 10 : 18) * Math.exp(-s / .85) * Math.sin(s * 2 * Math.PI / .9) * ramp + 1.3 * Math.sin(now / 1000 * 1.4 + r.phase) * ramp;
      }
      if (still) { ang = 0; dx = 0; dy = 0; sc = 1; }
      r.g.setAttribute("transform", "translate(" + (r.x + dx).toFixed(1) + " " + (r.y + dy).toFixed(1) + ")" + (sc !== 1 ? " scale(" + sc.toFixed(3) + ")" : ""));
      r.sw.setAttribute("transform", "rotate(" + ang.toFixed(2) + ")");
    }
    for (var j = 0; j < trees.length; j++) {
      var tr = trees[j], sf = tr.starFall;
      if (!sf || sf.done) continue;
      var st = (now - sf.t0) / 1000, D = 1.5;
      if (st >= D) { sf.done = true; sf.g.removeAttribute("transform"); sf.g.style.opacity = ""; burst(tr, 200, 52, 32, 84); if (tr.opts.sound) chime(); continue; }
      var q = st / D, fall = q < .78 ? easeOut(q / .78) : 1, bounce = q < .78 ? 0 : Math.sin((q - .78) / .22 * Math.PI) * 5;
      sf.g.style.opacity = Math.min(1, st / .25);
      sf.g.setAttribute("transform", "translate(0 " + (-170 * (1 - fall) - bounce).toFixed(1) + ") rotate(" + ((1 - fall) * -24).toFixed(1) + " 200 52)");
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

  /* ---- the tree: real drooping boughs, back to front, opaque so nothing shows through ---- */
  function bough(x0, y0, x1, y1, th, seed) {
    var cx = x0 + (x1 - x0) * .5, cy = y0 - 5 - Math.abs(x1 - x0) * .06, N = 16, up = [], dn = [];
    for (var i = 0; i <= N; i++) {
      var t = i / N, u = 1 - t;
      var px = u * u * x0 + 2 * u * t * cx + t * t * x1, py = u * u * y0 + 2 * u * t * cy + t * t * y1;
      var tx = 2 * u * (cx - x0) + 2 * t * (x1 - cx), ty = 2 * u * (cy - y0) + 2 * t * (y1 - cy), l = Math.hypot(tx, ty) || 1, nx = -ty / l, ny = tx / l;
      if (ny > 0) { nx = -nx; ny = -ny; } // normal points up
      var hw = th / 2 * Math.pow(1 - t, .85) + .4, serr = (i % 2 ? 1.9 : 0) * (1 - t * .5) * (1 + ((i * 7 + seed) % 3) / 6);
      up.push([px + nx * hw, py + ny * hw]);
      dn.push([px - nx * (hw * 1.15 + serr), py - ny * (hw * 1.15 + serr)]);
    }
    var pts = up.concat(dn.reverse());
    return "M" + pts.map(function (p) { return p[0].toFixed(1) + " " + p[1].toFixed(1); }).join("L") + "Z";
  }
  function drawTree(svg, id) {
    var g = el("g", { "class": "pinetree" }, svg);
    el("ellipse", { cx: 200, cy: 452, rx: 150, ry: 9, fill: "#d8c69c" }, g);
    el("path", { d: "M185 410 L183 456 Q200 462 217 456 L215 410Z", fill: "url(#bark" + id + ")" }, g);
    el("path", { d: "M190 414 L189 454", stroke: "#5a3a1f", "stroke-width": 1.2, opacity: .5, fill: "none" }, g);
    var order = TIERS.slice().reverse(); // bottom tier first; upper boughs droop over the one below
    function rnd(n) { var v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }
    order.forEach(function (t, ti) {
      var x = t[0], y = t[1], w = t[2], b = t[3], K = 6, tier = TIERS.length - 1 - ti;
      // dark core so gaps between boughs read as depth, not as background
      el("path", { d: "M" + x + " " + (y - 2) + " L" + (x + w * .8) + " " + (b - 8) + " Q" + x + " " + (b - 2) + " " + (x - w * .8) + " " + (b - 8) + "Z", fill: "#1d4f37" }, g);
      for (var k = K - 1; k >= 0; k--) {
        var f = (k + .5) / K, yk = y + (b - y) * (.14 + .8 * f);
        [-1, 1].forEach(function (s) {
          var sd = tier * 40 + k * 7 + (s < 0 ? 1 : 2), full = k === K - 1;
          var r = w * ((yk - y) / (b - y)) * (full ? 1.02 : .95 + rnd(sd) * .06), tipY = yk + 8 + 12 * f + rnd(sd + 3) * 7 + (full ? 1 : 0), th = 19 + 9 * f;
          var lit = mix("#4fa979", "w", .1 * (1 - f));
          el("path", { d: bough(x - s * 6, yk + 3.5, x + s * r, tipY + 3.5, th, sd), fill: s < 0 ? "#2d7351" : "#25613f" }, g);
          el("path", { d: bough(x - s * 6, yk, x + s * r * .985, tipY, th * .8, sd + 1), fill: s < 0 ? lit : mix(lit, "k", .1) }, g);
          // a lighter spine along the top of each bough
          el("path", { d: "M" + (x - s * 4) + " " + (yk - 2) + " Q" + (x + s * r * .5) + " " + (yk - 7 - Math.abs(r) * .05) + " " + (x + s * r * .9) + " " + (tipY - 2), stroke: s < 0 ? "#8fd2a8" : "#74bd90", "stroke-width": 1.2, "stroke-linecap": "round", fill: "none", opacity: .9 }, g);
        });
      }
      // a few short needle tufts and a bright rim on the left to read as light from the upper left
      for (var q = 0; q < 7; q++) { var qy = y + (b - y) * (.3 + q * .1), qx = x - w * ((qy - y) / (b - y)) * (.25 + (q * 37 % 60) / 100); el("path", { d: "M" + qx.toFixed(1) + " " + qy.toFixed(1) + " l-4 5 M" + qx.toFixed(1) + " " + qy.toFixed(1) + " l1 6", stroke: "#4f9b6c", "stroke-width": 1, "stroke-linecap": "round", opacity: .8, fill: "none" }, g); }
      // soft shadow this tier throws on the one below
      if (ti < TIERS.length - 1) el("ellipse", { cx: x, cy: b + 3, rx: w * .78, ry: 7, fill: "#0b2416", opacity: .22, filter: "url(#soft" + id + ")" }, g);
    });
  }

  function create(svg, opts) {
    opts = opts || {};
    var id = opts.id || "t" + Math.random().toString(36).slice(2, 7);
    var OX = opts.callouts ? (opts.big ? 170 : 120) : 0; // big: the TV, names in wide margins at a size the room can read
    svg.setAttribute("viewBox", (-OX) + " 0 " + (400 + 2 * OX) + " 470");
    svg.textContent = "";
    defs(svg, id);
    drawTree(svg, id);
    var lg = el("g", { "class": "garland" }, svg);
    GARLANDS.forEach(function (g) { el("path", { d: "M" + g[0] + " " + g[1] + " Q200 " + (g[1] + 26 * g[4]) + " " + g[2] + " " + g[3], fill: "none", stroke: "#f3dc8e", "stroke-width": 1.5, opacity: .85 }, lg); });
    var glows = [], bulbs = BULBS.map(function (b) {
      var gl = el("circle", { cx: b[0].toFixed(1), cy: b[1].toFixed(1), r: 3.4, fill: b[2], "class": "glow", opacity: 0 }, lg); gl.style.animationDelay = (b[3] * 1.4).toFixed(2) + "s"; glows.push(gl);
      var c = el("circle", { cx: b[0].toFixed(1), cy: b[1].toFixed(1), r: 3.4, fill: "#5d6b62", "class": "bulb" }, lg); c.style.animationDelay = b[3] + "s"; return c;
    });
    var tree = { svg: svg, id: id, opts: opts, lead: el("g", {}, svg), bb: el("g", {}, svg), star: el("g", {}, svg), spots: el("g", {}, svg), fx: el("g", {}, svg), have: {}, pickOn: false, lit: 0, ox: OX };

    function starShape(g) {
      el("circle", { cx: 200, cy: 52, r: 40, fill: "url(#starglow" + id + ")" }, g);
      var pts = starPts(200, 52, 30, 13);
      el("polygon", { points: pts, fill: "#e0a526", stroke: "#b8872b", "stroke-width": 1.6, "stroke-linejoin": "round" }, g);
      // faceted: each arm lit on one side
      for (var i = 0; i < 5; i++) {
        var a = -Math.PI / 2 + i * 2 * Math.PI / 5, a1 = a - Math.PI / 5, a2 = a + Math.PI / 5;
        var tip = [200 + 30 * Math.cos(a), 52 + 30 * Math.sin(a)], l = [200 + 13 * Math.cos(a1), 52 + 13 * Math.sin(a1)], r = [200 + 13 * Math.cos(a2), 52 + 13 * Math.sin(a2)];
        el("polygon", { points: "200,52 " + tip[0].toFixed(1) + "," + tip[1].toFixed(1) + " " + l[0].toFixed(1) + "," + l[1].toFixed(1), fill: "#ffd54a" }, g);
      }
      el("circle", { cx: 200, cy: 52, r: 4.2, fill: "#fff3c4" }, g);
    }
    function starOff(g) { el("polygon", { points: starPts(200, 52, 30, 13), fill: "none", stroke: "#c9962e", "stroke-width": 2.5, "stroke-dasharray": "5 4", "stroke-linejoin": "round" }, g); }
    var starNow = null;
    tree.setStar = function (lit, instant) {
      lit = !!lit;
      if (starNow === lit) return;
      var was = starNow; starNow = lit;
      tree.star.textContent = ""; tree.starLit = lit;
      tree.star.removeAttribute("transform"); tree.star.style.opacity = "";
      if (!lit) { starOff(tree.star); tree.starFall = null; return; }
      var g = el("g", { "class": "starlit" }, tree.star); starShape(g);
      if (was === false && !still && !instant) { tree.starFall = { g: tree.star, t0: performance.now(), done: false }; tree.star.setAttribute("transform", "translate(0 -170)"); tree.star.style.opacity = 0; }
    };
    tree.setStar(false);

    tree.setLights = function (n) {
      n = Math.max(0, Math.min(BULBS.length, n | 0));
      for (var i = 0; i < ORDER.length; i++) {
        var c = bulbs[ORDER[i]], on = i < n;
        c.setAttribute("fill", on ? BULBS[ORDER[i]][2] : "#5d6b62");
        c.classList.toggle("on", on); glows[ORDER[i]].classList.toggle("on", on);
        if (on && i >= tree.lit && tree.lit > 0 && !still) burst(tree, BULBS[ORDER[i]][0], BULBS[ORDER[i]][1], 4, 10);
      }
      tree.lit = n;
    };
    var twT;
    tree.twinkle = function () { svg.classList.add("sparkling"); clearTimeout(twT); twT = setTimeout(function () { svg.classList.remove("sparkling"); }, 2400); };

    /* ---- name labels: placed so none sits on another label or bauble; overflow goes to the margins ---- */
    var obst = [];
    function ballBox(spot) { var p = SPOTS[spot]; return { cx: p[0], cy: p[1], r: R + 1.5 }; }
    function hitsBall(rc, b) { var nx = Math.max(rc.x, Math.min(b.cx, rc.x + rc.w)), ny = Math.max(rc.y, Math.min(b.cy, rc.y + rc.h)); return Math.hypot(nx - b.cx, ny - b.cy) < b.r; }
    function hitsRect(a, b) { return a.x < b.x + b.w + 1 && a.x + a.w + 1 > b.x && a.y < b.y + b.h + 1 && a.y + a.h + 1 > b.y; }
    function freeAt(rc, self) {
      var lo = OX ? -2 : 2, hi = OX ? 402 : 398; if (rc.x < lo || rc.x + rc.w > hi || rc.y < 2 || rc.y + rc.h > 468) return false;
      for (var k in tree.have) { var r = tree.have[k]; if (r.spot !== self && hitsBall(rc, ballBox(r.spot))) return false; if (r.spot === self && hitsBall(rc, { cx: SPOTS[self][0], cy: SPOTS[self][1], r: R + 1.5 })) return false; }
      // the hook and string above each bauble
      for (var k2 in tree.have) { var q = SPOTS[tree.have[k2].spot], s = { x: q[0] - 2, y: q[1] - DROP - 2, w: 4, h: DROP - R + 2 }; if (hitsRect(rc, s)) return false; }
      for (var i = 0; i < obst.length; i++) if (obst[i].spot !== self && hitsRect(rc, obst[i])) return false;
      return true;
    }
    function placeLabel(rec) {
      var p = SPOTS[rec.spot], nick = rec.nick, words = nick.split(" "), two = [words[0], words.slice(1).join(" ")].filter(Boolean);
      var sizes = [12.5, 11, 9.6, 8.6, 7.8, 7];
      for (var si = 0; si < sizes.length; si++) {
        var f = sizes[si], forms = [[nick], two.length > 1 ? two : null];
        for (var fi = 0; fi < forms.length; fi++) {
          var lines = forms[fi]; if (!lines) continue;
          var w = Math.max.apply(null, lines.map(function (s) { return s.length; })) * f * .56 + 4, h = lines.length * f * 1.08 + 2;
          var c = [[p[0] - w / 2, p[1] + R + 1], [p[0] + R + 1, p[1] - h / 2], [p[0] - R - 1 - w, p[1] - h / 2], [p[0] - w / 2, p[1] - R - 1 - h], [p[0] + R - 3, p[1] + R - 2], [p[0] - R + 3 - w, p[1] + R - 2]];
          for (var ci = 0; ci < c.length; ci++) {
            var rc = { x: c[ci][0], y: c[ci][1], w: w, h: h, spot: rec.spot };
            if (freeAt(rc, rec.spot)) return { rc: rc, lines: lines, f: f, anchor: "middle", ax: rc.x + w / 2 };
          }
          // slide outward past the boughs, on a short leader line
          for (var di = 0; di < 6; di++) {
            var dx = [10, 24, 40, 60, 84, 110][di];
            for (var sd = 0; sd < 2; sd++) {
              var rx = sd ? p[0] - R - 1 - dx - w : p[0] + R + 1 + dx, rc2 = { x: rx, y: p[1] - h / 2, w: w, h: h, spot: rec.spot };
              if (freeAt(rc2, rec.spot)) return { rc: rc2, lines: lines, f: f, anchor: "middle", ax: rx + w / 2, leader: [sd ? p[0] - R - 1 : p[0] + R + 1, p[1], sd ? rx + w + 1 : rx - 1, p[1]] };
            }
          }
        }
      }
      return null;
    }
    function setLabel(rec, pl) {
      var t = rec.tag; if (!t) return; t.textContent = "";
      if (rec.mark) { rec.mark.remove(); rec.mark = null; }
      var o = obst.filter(function (r) { return r.spot === rec.spot; }); o.forEach(function (r) { obst.splice(obst.indexOf(r), 1); });
      if (!pl) { t.setAttribute("display", "none"); return; }
      t.removeAttribute("display");
      t.setAttribute("font-size", pl.f); t.setAttribute("text-anchor", pl.anchor);
      pl.lines.forEach(function (ln, i) { var s = el("tspan", { x: (pl.ax - rec.x).toFixed(1), y: (pl.rc.y - (rec.y) + pl.f * (.95 + i * 1.08)).toFixed(1) }, t); s.textContent = ln; });
      if (pl.rc) obst.push(pl.rc);
      if (pl.leader) el("path", { d: "M" + pl.leader[0] + " " + pl.leader[1] + " L" + pl.leader[2] + " " + pl.leader[3], stroke: "#b8872b", "stroke-width": .7, opacity: .6, fill: "none" }, tree.lead);
      rec.lab = pl;
    }
    function relayout() {
      obst = []; var recs = Object.keys(tree.have).map(function (k) { return tree.have[k]; }).sort(function (a, b) { return a.n - b.n; }), over = [];
      tree.lead.textContent = "";
      var all = opts.callouts && (recs.length > 9 || opts.big); // a busy tree reads best with every name in the margins, not a mix
      recs.forEach(function (r) { if (!r.tag) return; var pl = all ? null : placeLabel(r); if (pl) setLabel(r, pl); else { setLabel(r, null); over.push(r); } });
      if (!over.length) return;
      if (!opts.callouts) return;
      // margins: left half to the left, right half to the right, ordered by height so leaders do not cross
      var named = {};
      [-1, 1].forEach(function (side) {
        var list = over.filter(function (r) { return (SPOTS[r.spot][0] < 200) === (side < 0); });
        if (!list.length) return;
        // a full tree: the newest MARGIN_MAX names per side at a size a room can read; the rest keep their bauble only
        list = list.sort(function (a, b) { return b.n - a.n; }).filter(function (r) { if (named[r.nick]) return false; named[r.nick] = 1; return true; }).slice(0, MARGIN_MAX); // each name once, newest first
        list.sort(function (a, b) { return SPOTS[a.spot][1] - SPOTS[b.spot][1]; });
        var FS = opts.big ? 21 : list.length > 16 ? 10 : list.length > 12 ? 13 : 15, pitch = Math.min(FS * (opts.big ? 1.4 : 1.5), 440 / Math.max(list.length, 1));
        var y0 = 235 - (list.length - 1) * pitch / 2;
        list.forEach(function (r, i) {
          var ly = y0 + i * pitch, p = SPOTS[r.spot], t = r.tag, x = side < 0 ? -8 : 408;
          t.removeAttribute("display"); t.textContent = ""; t.setAttribute("font-size", FS); t.setAttribute("text-anchor", side < 0 ? "end" : "start");
          var s = el("tspan", { x: (x - r.x).toFixed(1), y: (ly + FS * .35 - r.y).toFixed(1) }, t); s.textContent = r.nick;
          var ex = side < 0 ? p[0] - R - 1 : p[0] + R + 1;
          el("path", { d: "M" + (x + (side < 0 ? 3 : -3)) + " " + ly.toFixed(1) + " L" + ex.toFixed(1) + " " + p[1], stroke: "#b8872b", "stroke-width": .6, opacity: .5, fill: "none" }, tree.lead);
          r.lab = { callout: true };
        });
      });
    }

    var seq = 0;
    function addBauble(spot, b, quiet, from) {
      var x = SPOTS[spot][0], yy = SPOTS[spot][1] - DROP;
      var g = el("g", { transform: "translate(" + x + " " + yy + ")" }, tree.bb), sw = bauble(id, b.team, b.colour);
      if (b.glow) ribbon(sw);
      g.appendChild(sw);
      var tag = null;
      if (opts.names) { tag = el("text", { "class": "tag" + (quiet ? " on" : ""), "font-weight": 800, fill: "#2B2118", "paint-order": "stroke", stroke: "#fff8e8", "stroke-width": 3, "stroke-linejoin": "round" }, g); tag.setAttribute("transform", ""); }
      var rec = { g: g, sw: sw, x: x, y: yy, spot: spot, n: seq++, nick: b.nick || "", t0: quiet || still ? -1e9 : performance.now(), phase: spot * 1.7, tag: tag, tree: tree, landed: !!quiet, from: from || null };
      if (still && tag) tag.classList.add("on");
      live.push(rec); tree.have[spot] = rec;
      return rec;
    }
    tree.setTree = function (map, quiet) {
      map = map || {}; var changed = false;
      Object.keys(map).forEach(function (k) {
        var spot = +k, b = map[k];
        if (!SPOTS[spot]) return;
        if (tree.have[spot]) { if (tree.have[spot].pending) { tree.have[spot].pending = false; tree.have[spot].nick = b.nick || tree.have[spot].nick; changed = true; } return; }
        addBauble(spot, b, quiet); changed = true;
      });
      Object.keys(tree.have).forEach(function (k) { if (!map[k] && !tree.have[k].pending) { removeRec(tree.have[k]); changed = true; } });
      if (changed && opts.names) relayout();
      if (tree.pickOn) drawSpots();
    };
    function removeRec(r) { r.g.remove(); live.splice(live.indexOf(r), 1); delete tree.have[r.spot]; }
    /* the phone: a bauble let go over a spot settles from there, before the server has answered */
    tree.hang = function (spot, nick, team, from, colour) {
      if (tree.have[spot] || !SPOTS[spot]) return null;
      var rec = addBauble(spot, { nick: nick || "", team: team, colour: colour }, false, from); rec.pending = true;
      rec.landed = false; if (tree.pickOn) drawSpots();
      setTimeout(function () { if (rec.pending && tree.have[spot] === rec) { removeRec(rec); if (tree.pickOn) drawSpots(); } }, 9000);
      return rec;
    };
    tree.unhang = function (spot) { var r = tree.have[spot]; if (r && r.pending) { removeRec(r); if (tree.pickOn) drawSpots(); } };
    tree.toLocal = function (cx, cy) {
      var m = svg.getScreenCTM(); if (!m) return null; var pt = svg.createSVGPoint(); pt.x = cx; pt.y = cy; var q = pt.matrixTransform(m.inverse()); return { x: q.x, y: q.y, ppu: m.a };
    };
    tree.spotAt = function (spot) { return SPOTS[spot] ? { x: SPOTS[spot][0], y: SPOTS[spot][1] - DROP } : null; };
    function drawSpots() {
      tree.spots.textContent = "";
      if (!tree.pickOn) return;
      SPOTS.forEach(function (p, i) {
        if (tree.have[i]) return;
        var g = el("g", { "class": "spot", "data-i": i, tabindex: 0, role: "button", "aria-label": "Hang it here, spot " + (i + 1) }, tree.spots);
        el("circle", { cx: p[0], cy: p[1], r: R + 2 }, g);
      });
    }
    tree.setHolding = function (on) { svg.classList.toggle("holding", !!on); if (!on) tree.highlight(-1); };
    tree.setPick = function (on, cb) { tree.pickOn = !!on; tree.onPick = cb || tree.onPick; drawSpots(); };
    svg.addEventListener("click", function (e) { var t = e.target.closest && e.target.closest(".spot"); if (t && tree.pickOn && tree.onPick) tree.onPick(+t.getAttribute("data-i")); });
    svg.addEventListener("keydown", function (e) { var t = e.target.closest && e.target.closest(".spot"); if (t && (e.key === "Enter" || e.key === " ") && tree.onPick) { e.preventDefault(); tree.onPick(+t.getAttribute("data-i")); } });
    tree.nearest = function (cx, cy) {
      var q = tree.toLocal(cx, cy); if (!q) return -1;
      var best = -1, bd = 1e9;
      SPOTS.forEach(function (p, i) { if (tree.have[i]) return; var d = Math.hypot(p[0] - q.x, p[1] - q.y); if (d < bd) { bd = d; best = i; } });
      return bd < 60 ? best : -1; // the magnet: a free spot within about one and a half spot widths
    };
    tree.highlight = function (spot) { [].forEach.call(tree.spots.querySelectorAll(".spot"), function (s) { s.classList.toggle("near", +s.getAttribute("data-i") === spot); }); };
    trees.push(tree);
    return tree;
  }


  /* ---- one drawn style for every icon: warm gold, red and green, no OS emoji ---- */
  var TEAMICON = ["bell", "tree", "snowman", "reindeer"];
  function icon(kind, px, team) {
    var s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("width", px || 20); s.setAttribute("height", px || 20); s.setAttribute("aria-hidden", "true"); s.setAttribute("class", "ico ico-" + kind);
    var K = "#7a5710", G = "#e0a526", Y = "#ffd54a";
    if (kind === "team") kind = TEAMICON[team | 0] || "bell";
    if (kind === "star") { el("polygon", { points: starPts(12, 12.6, 10.6, 4.6), fill: Y, stroke: G, "stroke-width": 1.4, "stroke-linejoin": "round" }, s); el("polygon", { points: starPts(12, 12.6, 5.6, 2.4), fill: "#fff3c4" }, s); }
    else if (kind === "bauble") { var c = TEAM[team | 0] || TEAM[0]; el("rect", { x: 9.6, y: 1.6, width: 4.8, height: 3.6, rx: 1, fill: G }, s); el("circle", { cx: 12, cy: 14, r: 8.2, fill: c }, s); el("circle", { cx: 12, cy: 14, r: 8.2, fill: "none", stroke: mix(c, "k", .35), "stroke-width": 1 }, s); el("ellipse", { cx: 8.8, cy: 10.4, rx: 2.6, ry: 1.5, fill: "#fff", opacity: .85, transform: "rotate(-35 8.8 10.4)" }, s); }
    else if (kind === "bell") { el("path", { d: "M12 3a1.4 1.4 0 0 1 1.4 1.4C16.6 5.3 18 8 18 11.2c0 3.3 1.4 4.5 2.6 5.8H3.4C4.6 15.7 6 14.5 6 11.2 6 8 7.4 5.3 10.6 4.400A1.4 1.4 0 0 1 12 3Z", fill: Y, stroke: G, "stroke-width": 1.3, "stroke-linejoin": "round" }, s); el("circle", { cx: 12, cy: 19.4, r: 2.2, fill: G }, s); }
    else if (kind === "tree") { el("rect", { x: 10.4, y: 18.6, width: 3.2, height: 3.6, fill: "#7a4e2c" }, s); [[12, 2.2, 6.2, 9], [12, 6.2, 8, 13], [12, 10.4, 10, 19]].forEach(function (t) { el("path", { d: "M" + t[0] + " " + t[1] + "L" + (t[0] + t[2]) + " " + t[3] + "Q12 " + (t[3] + 1.6) + " " + (t[0] - t[2]) + " " + t[3] + "Z", fill: "#2f7351", stroke: "#1f4d36", "stroke-width": 1, "stroke-linejoin": "round" }, s); }); }
    else if (kind === "snowman") { el("circle", { cx: 12, cy: 17, r: 5.4, fill: "#fff", stroke: "#8aa0b8", "stroke-width": 1.2 }, s); el("circle", { cx: 12, cy: 8.8, r: 3.9, fill: "#fff", stroke: "#8aa0b8", "stroke-width": 1.2 }, s); el("rect", { x: 8.6, y: 2.6, width: 6.8, height: 2.8, rx: .8, fill: "#2B2118" }, s); el("rect", { x: 7.2, y: 5, width: 9.6, height: 1.2, rx: .6, fill: "#2B2118" }, s); el("path", { d: "M8.4 12.200h7.2", stroke: "#c8283d", "stroke-width": 1.8, "stroke-linecap": "round" }, s); el("circle", { cx: 10.7, cy: 8.6, r: .6, fill: "#2B2118" }, s); el("circle", { cx: 13.3, cy: 8.6, r: .6, fill: "#2B2118" }, s); el("path", { d: "M12 9.600l2.2.8-2.2.5Z", fill: "#d97706" }, s); }
    else if (kind === "reindeer") { el("path", { d: "M8.6 8C7 6.6 6 4.4 6.2 2.400M6.7 5.2 4.4 4.800M15.4 8C17 6.6 18 4.4 17.8 2.400M17.3 5.200l2.3-.4", stroke: "#7a4e2c", "stroke-width": 1.5, fill: "none", "stroke-linecap": "round" }, s); el("path", { d: "M7.6 8.600C7.6 7.8 9.4 7.4 12 7.400s4.4.4 4.4 1.200c0 3.8-1.6 8.2-4.4 12.400C9.2 16.8 7.6 12.4 7.6 8.600Z", fill: "#a8703c", stroke: "#7a4e2c", "stroke-width": 1, "stroke-linejoin": "round" }, s); el("circle", { cx: 10, cy: 11.4, r: .9, fill: "#2B2118" }, s); el("circle", { cx: 14, cy: 11.4, r: .9, fill: "#2B2118" }, s); el("circle", { cx: 12, cy: 19.2, r: 1.9, fill: "#c8283d" }, s); }
    else if (kind === "piano") { el("rect", { x: 2.5, y: 5, width: 19, height: 14, rx: 2, fill: "#fffdf6", stroke: "#2B2118", "stroke-width": 1.4 }, s); [8.8, 15.2].forEach(function (x) { el("line", { x1: x, y1: 12, x2: x, y2: 19, stroke: "#2B2118", "stroke-width": 1 }, s); }); [6.4, 11.6, 14.2, 19].forEach(function (x) { el("rect", { x: x - 1.5, y: 5.7, width: 3, height: 7, rx: .6, fill: "#2B2118" }, s); }); }
    else if (kind === "notes") { el("path", { d: "M9 17V5.5l10-2V15", stroke: "#1f4d36", "stroke-width": 1.6, fill: "none", "stroke-linejoin": "round" }, s); el("ellipse", { cx: 6.8, cy: 17.4, rx: 3, ry: 2.4, fill: "#1f4d36" }, s); el("ellipse", { cx: 16.8, cy: 15.4, rx: 3, ry: 2.4, fill: "#1f4d36" }, s); }
    else if (kind === "dice") { el("rect", { x: 3.5, y: 3.5, width: 17, height: 17, rx: 3.4, fill: "#fffdf6", stroke: "#c8283d", "stroke-width": 1.6 }, s); [[8.4, 8.4], [15.6, 8.4], [12, 12], [8.4, 15.6], [15.6, 15.6]].forEach(function (p) { el("circle", { cx: p[0], cy: p[1], r: 1.4, fill: "#c8283d" }, s); }); }
    else if (kind === "letter") { el("rect", { x: 2.5, y: 5, width: 19, height: 14, rx: 2, fill: "#fffdf6", stroke: "#7e1717", "stroke-width": 1.5 }, s); el("path", { d: "M3 6.5l9 7 9-7", stroke: "#7e1717", "stroke-width": 1.5, fill: "none", "stroke-linejoin": "round" }, s); }
    else if (kind === "cheer") { for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4; el("path", { d: "M" + (12 + 5 * Math.cos(a)).toFixed(1) + " " + (12 + 5 * Math.sin(a)).toFixed(1) + "L" + (12 + 10 * Math.cos(a)).toFixed(1) + " " + (12 + 10 * Math.sin(a)).toFixed(1), stroke: i % 2 ? G : "#c8283d", "stroke-width": 2.2, "stroke-linecap": "round" }, s); } el("circle", { cx: 12, cy: 12, r: 3, fill: Y }, s); }
    else /* sparkle */ el("path", { d: "M12 1.600C12.8 8 16 11.2 22.4 12 16 12.8 12.8 16 12 22.4 11.2 16 8 12.8 1.6 12 8 11.2 11.2 8 12 1.600Z", fill: Y, stroke: G, "stroke-width": 1, "stroke-linejoin": "round" }, s);
    return s;
  }

  function lone(svg, id, team, colour) {
    svg.setAttribute("viewBox", "-20 -10 40 52"); svg.textContent = ""; defs(svg, id); svg.appendChild(bauble(id, team, colour)); return svg;
  }
  function lights(s) {
    if (!s) return 0;
    var sp = s.spark || {};
    var pts = 4 + (sp.joins || 0) * 2 + (sp.stations || 0) * 2 + (sp.answers || 0) + Math.floor((s.cheers || 0) / 15);
    var need = Math.max(BULBS.length, 4 + (sp.joins || 0) * 6); // the goal grows with the party, so the bar still means something at 100 phones
    return Math.min(BULBS.length, need === BULBS.length ? pts : Math.floor(pts / need * BULBS.length));
  }
  /* A keepsake picture of the tree: every bauble with its nickname, the lights, the star.
   * opts.mine = this phone's nickname (its baubles get a gold ring); opts.family = optional name typed on this phone only.
   * Resolves to a PNG Blob. Nothing is sent anywhere. */
  function picture(s, opts) {
    opts = opts || {};
    var W = 1080, H = 1350, TW = 1000, TH = Math.round(TW * 470 / 640);
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("xmlns", NS); svg.setAttribute("width", TW); svg.setAttribute("height", TH);
    var t = create(svg, { id: "snap", names: true, callouts: true });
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
  window.CKCTree = { create: create, bauble: lone, lights: lights, picture: picture, icon: icon, TEAMICON: TEAMICON, SPOTS: SPOTS, BULBS: BULBS.length, TEAM: TEAM, COLOURS: COLOURS, chime: chime };
})();
