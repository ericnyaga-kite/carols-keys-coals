/* Christmas spirit meter: a snow globe with a Christmas tree inside; the string of lights on the tree is the meter.
 * The tree's own green is the level: it drains from the top down (a soft wavy level line), and the bulbs light
 * from the bottom up in step. Light only, SVG + CSS, no libraries. The top-up is the "Fill it up" animation from the options page, as is:
 * squash-and-stretch pop, sparkle burst, count-up over 0.9 s, the full-meter celebration, the music-box run plus
 * fanfare, and the Android vibrate pattern; the bulbs also light one by one with a soft tick.
 *   var g = CKCGlobe.mount(el, { pct: pctEl, word: wordEl }); g.set(60); g.topUp(40, 65, { card: cardEl });
 *   CKCGlobe.sound / CKCGlobe.vibrate (persisted switches), CKCGlobe.unlock() from a tap, CKCGlobe.locked() */
(function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg", BULBS = 13, seq = 0;
  var RM = window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  function word(v) { return v >= 90 ? "Full" : v >= 25 ? "Good" : v > 0 ? "Running low" : "Empty"; }
  function cls(v) { return v >= 90 ? "full" : v >= 25 ? (v < 60 ? "mid" : "good") : v > 0 ? "low" : "empty"; }
  function lit(v) { return v <= 0 ? 0 : Math.max(1, Math.min(BULBS, Math.round(v / 100 * BULBS))); }

  /* ---------- the drawing ---------- */
  var CX = 120, GY = 104, GR = 88;               // glass centre and radius
  var SY = 50;                                    // the star's centre; the tree stands on a snow mound inside the glass
  function rnd(i) { var x = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x); } // fixed jitter, same every time
  function hw(y) { return 4 + (y - 56) / 102 * 47; } // half width of the tree at height y
  function tierPath(yt, yb, w, seed) {           // one bough: notched sides and an irregular scalloped hem
    var h = yb - yt, j = function (k, a) { return (rnd(seed * 7 + k) - .5) * a; };
    var d = "M" + CX + " " + yt;
    d += " Q" + (CX + w * .3 + j(1, 2)) + " " + (yt + h * .38) + " " + (CX + w * .58) + " " + (yt + h * .6 + j(2, 2));
    d += " L" + (CX + w * .52) + " " + (yt + h * .64);
    d += " Q" + (CX + w * .8) + " " + (yt + h * .82) + " " + (CX + w) + " " + yb;
    var n = 5 + (w > 30 ? 1 : 0) + (w > 45 ? 1 : 0), step = 2 * w / n;
    for (var i = 0; i < n; i++) {
      var x0 = CX + w - i * step, x1 = x0 - step, dip = 3.6 + rnd(seed * 13 + i) * 3.4, lift = i < n - 1 ? rnd(seed * 5 + i) * 2.2 : 0;
      d += " Q" + ((x0 + x1) / 2 + j(10 + i, 2)).toFixed(1) + " " + (yb + dip).toFixed(1) + " " + x1.toFixed(1) + " " + (yb - lift).toFixed(1);
    }
    d += " Q" + (CX - w * .8) + " " + (yt + h * .82) + " " + (CX - w * .52) + " " + (yt + h * .64);
    d += " L" + (CX - w * .58) + " " + (yt + h * .6 + j(3, 2));
    return d + " Q" + (CX - w * .3 + j(4, 2)) + " " + (yt + h * .38) + " " + CX + " " + yt + "Z";
  }
  function star(cx, cy, r) { var p = []; for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .44 : r; p.push((cx + Math.cos(a) * rr).toFixed(1) + "," + (cy + Math.sin(a) * rr).toFixed(1)); } return p.join(" "); }
  var TIERS = [[56, 80, 15], [68, 100, 24], [84, 120, 33], [102, 140, 42], [120, 158, 51]];
  var ORN = [[114, 74, "r"], [128, 90, "g"], [108, 94, "w"], [136, 110, "r"], [101, 114, "g"], [120, 128, "b"], [146, 134, "g"], [92, 136, "r"], [108, 150, "w"], [138, 152, "r"], [160, 155, "b"], [80, 154, "g"]];
  var ORN_FILL = { r: "#B3262D", g: "#D4A534", b: "#3E6FB8", w: "#F4F1EA" }, ORN_PALE = { r: "#B7C0B9", g: "#C2CAC3", b: "#AEB8B2", w: "#D3DAD4" };
  var BULB_ON = ["#FFC93A", "#FF5A4A", "#5BB8FF", "#7DD66A", "#FFA43A"];
  var OFF = "#BFC9C3";
  function bulbPts() {
    var pts = [];
    for (var t = 0; t < BULBS; t++) {
      var y = 66 + t * 7.3, ph = t * 1.32 + .4, dep = Math.cos(ph);
      pts.push([CX + Math.sin(ph) * hw(y) * .86, y, .8 + .2 * (dep + 1) / 2, dep]);
    }
    return pts;
  }
  function el(tag, attrs, parent) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
  function grad(defs, kind, id, attrs, stops) {
    var g = el(kind, attrs, defs); g.setAttribute("id", id);
    stops.forEach(function (s) { el("stop", { offset: s[0], "stop-color": s[1], "stop-opacity": s[2] == null ? 1 : s[2] }, g); });
    return "url(#" + id + ")";
  }
  function draw(L, id) {
    var svg = L.front, defs = el("defs", {}, L.tree), cp = el("clipPath", { id: id }, defs); el("circle", { cx: CX, cy: GY, r: GR - 1 }, cp);
    var lc = el("clipPath", { id: id + "l" }, defs), lvl = el("path", { d: "", class: "gl-lvl" }, lc); // the green level
    var G = {
      inside: grad(defs, "radialGradient", id + "in", { cx: .5, cy: .42, r: .62 }, [[0, "#F8FBFB"], [.7, "#ECF2F4"], [1, "#D5E1E5"]]),
      glow: grad(defs, "radialGradient", id + "gw", { cx: .5, cy: .5, r: .5 }, [[0, "#FFE9A8", .95], [.45, "#FFE9A8", .5], [1, "#FFE9A8", 0]]),
      rim: grad(defs, "radialGradient", id + "rm", { cx: .5, cy: .5, r: .5 }, [[0, "#9FB6BE", 0], [.8, "#9FB6BE", 0], [.94, "#86A1AA", .28], [1, "#5F7F8A", .5]]),
      snow: grad(defs, "linearGradient", id + "sn", { x1: 0, y1: 0, x2: 0, y2: 1 }, [[0, "#FFFFFF"], [.6, "#F1F6F7"], [1, "#D9E4E8"]]),
      bough: grad(defs, "linearGradient", id + "bg", { x1: 0, y1: 0, x2: .75, y2: 1 }, [[0, "#5A9E68"], [.42, "#317449"], [1, "#1B472E"]]),
      pale: grad(defs, "linearGradient", id + "pg", { x1: 0, y1: 0, x2: .75, y2: 1 }, [[0, "#D7DED8"], [.5, "#C3CCC5"], [1, "#A9B5AD"]]),
      trunk: grad(defs, "linearGradient", id + "tk", { x1: 0, y1: 0, x2: 1, y2: 0 }, [[0, "#5A3519"], [.35, "#8A5A31"], [1, "#4A2B14"]]),
      pot: grad(defs, "linearGradient", id + "pt", { x1: 0, y1: 0, x2: 1, y2: 0 }, [[0, "#6E1418"], [.3, "#B0313A"], [.55, "#8A1B1F"], [1, "#5E1014"]]),
      gold: grad(defs, "linearGradient", id + "gd", { x1: 0, y1: 0, x2: 1, y2: 0 }, [[0, "#8E6E26"], [.3, "#F3D57E"], [.5, "#C09A45"], [.78, "#E8C76A"], [1, "#8E6E26"]]),
      body: grad(defs, "linearGradient", id + "bd", { x1: 0, y1: 0, x2: 0, y2: 1 }, [[0, "#AA2A30"], [.45, "#8A1B1F"], [1, "#641115"]]),
      wood: grad(defs, "linearGradient", id + "wd", { x1: 0, y1: 0, x2: 0, y2: 1 }, [[0, "#9A6438"], [1, "#55301A"]]),
      plate: grad(defs, "linearGradient", id + "pl", { x1: 0, y1: 0, x2: 0, y2: 1 }, [[0, "#FFFCF2"], [1, "#F1E5C6"]]),
      shadow: grad(defs, "radialGradient", id + "sh", { cx: .5, cy: .5, r: .5 }, [[0, "#3B2A1A", .28], [1, "#3B2A1A", 0]]),
      star: grad(defs, "linearGradient", id + "st", { x1: .2, y1: 0, x2: .8, y2: 1 }, [[0, "#FFF0A6"], [.45, "#F2C640"], [1, "#C8920F"]]),
      shalo: grad(defs, "radialGradient", id + "sg", { cx: .5, cy: .5, r: .5 }, [[0, "#FFE58A", 1], [.5, "#FFE58A", .45], [1, "#FFE58A", 0]]),
      flake: grad(defs, "radialGradient", id + "fk", { cx: .5, cy: .5, r: .5 }, [[0, "#FFFFFF", 1], [.55, "#FFFFFF", .8], [1, "#FFFFFF", 0]])
    };
    var BLOOM = BULB_ON.map(function (c, k) { return grad(defs, "radialGradient", id + "h" + k, { cx: .5, cy: .5, r: .5 }, [[0, c, .85], [.35, c, .4], [1, c, 0]]); });
    // contact shadow, then the base: wooden neck, red body with bevels, gold trim, an embossed cream plate for the reading
    var base = el("g", { class: "gl-b" }, L.back);
    el("ellipse", { cx: CX, cy: 247, rx: 104, ry: 6, fill: G.shadow }, base);
    el("path", { d: "M42 194 H198 L216 244 Q120 252 24 244 Z", fill: G.body }, base);
    el("path", { d: "M43 196.5 H197", stroke: "#FFFFFF", "stroke-opacity": .28, "stroke-width": 1.4 }, base);
    el("path", { d: "M41 199 L27 241", stroke: "#FFFFFF", "stroke-opacity": .16, "stroke-width": 2.4, "stroke-linecap": "round" }, base);
    el("path", { d: "M199 199 L213 241", stroke: "#3A080A", "stroke-opacity": .25, "stroke-width": 2.4, "stroke-linecap": "round" }, base);
    el("path", { d: "M37 208 H203", stroke: G.gold, "stroke-width": 3.2 }, base);
    el("path", { d: "M37 206.9 H203", stroke: "#FFF4CF", "stroke-opacity": .55, "stroke-width": .7 }, base);
    el("path", { d: "M29 234 Q120 241 211 234", stroke: "#4E0C0F", "stroke-width": 2, fill: "none", opacity: .7 }, base);
    el("path", { d: "M27 238 Q120 245.5 213 238", stroke: G.gold, "stroke-width": 1.6, fill: "none" }, base);
    el("rect", { x: 64, y: 199, width: 112, height: 42, rx: 6, fill: "#5E1014", opacity: .35, transform: "translate(0 1.4)" }, base);
    el("rect", { x: 64, y: 199, width: 112, height: 42, rx: 6, fill: G.plate, stroke: G.gold, "stroke-width": 2 }, base);
    el("rect", { x: 66.6, y: 201.6, width: 106.8, height: 36.8, rx: 4.4, fill: "none", stroke: "#FFFFFF", "stroke-opacity": .8, "stroke-width": 1 }, base);
    el("path", { d: "M68 237.6 H172", stroke: "#C7B48A", "stroke-opacity": .55, "stroke-width": .9 }, base);
    el("ellipse", { cx: CX, cy: 192, rx: 80, ry: 11, fill: G.wood }, base);
    el("path", { d: "M44 190 Q120 177 196 190", stroke: "#C38E5C", "stroke-opacity": .7, "stroke-width": 1.2, fill: "none" }, base);
    var g = el("g", { "clip-path": "url(#" + id + ")", class: "gl-in" }, L.back), fg = el("g", { "clip-path": "url(#" + id + ")" }, L.front);
    el("circle", { cx: CX, cy: GY, r: GR, fill: G.inside, class: "gl-g" }, g);           // inside the glass, darker toward the rim
    var glow = el("circle", { cx: CX, cy: 102, r: 82, fill: G.glow, class: "gl-glow" }, g);  // a soft warm glow, no edge
    el("path", { d: "M18 186 Q120 156 222 186 L222 200 L18 200 Z", fill: G.snow, class: "gl-g" }, g); // the snow mound
    el("path", { d: "M18 186 Q120 156 222 186", stroke: "#FFFFFF", "stroke-width": 1.6, fill: "none", class: "gl-g" }, g);
    el("path", { d: "M40 190 Q78 178 112 184", stroke: "#C9D7DC", "stroke-width": 1.2, fill: "none", opacity: .8, class: "gl-g" }, g);
    el("path", { d: "M136 186 Q170 178 204 190", stroke: "#C9D7DC", "stroke-width": 1.2, fill: "none", opacity: .8, class: "gl-g" }, g);
    el("ellipse", { cx: CX, cy: 177.5, rx: 24, ry: 3.2, fill: "#9DB2B9", opacity: .45, class: "gl-g" }, g); // the pot's shadow on the snow
    var sway = el("g", {}, L.tree);
    el("rect", { x: 114.5, y: 154, width: 11, height: 11, rx: 1.5, fill: G.trunk }, sway);  // trunk
    el("path", { d: "M114.5 157 H125.5", stroke: "#2E1A0B", "stroke-opacity": .35, "stroke-width": 2 }, sway);
    el("path", { d: "M104 165 H136 L132 178 Q120 180 108 178 Z", fill: G.pot }, sway);        // pot
    el("rect", { x: 101.5, y: 162, width: 37, height: 5, rx: 2, fill: G.gold }, sway);
    el("path", { d: "M103 162.9 H137", stroke: "#FFF4CF", "stroke-opacity": .6, "stroke-width": .7 }, sway);
    el("path", { d: "M108 169 L110 176", stroke: "#FFFFFF", "stroke-opacity": .25, "stroke-width": 1.6, "stroke-linecap": "round" }, sway);
    // the tree's own green is the level: a cool sage tree underneath, the green tree on top, cut at the level line
    var pale = el("g", { class: "gl-pale" }, sway), green = el("g", { class: "gl-green", "clip-path": "url(#" + id + "l)" }, sway);
    function needles(t, i, parent, light, dark) {
      var w = t[2], n = Math.round(w / 3.2);
      for (var k = 0; k <= n; k++) {
        var x = CX - w * .92 + (2 * w * .92) * k / n, yb = t[1] + 1 + rnd(i * 31 + k) * 2.5, lean = (x - CX) * .07;
        el("path", { d: "M" + x.toFixed(1) + " " + yb.toFixed(1) + " l" + (-lean).toFixed(1) + " " + (-4 - rnd(k + i) * 3).toFixed(1), stroke: k % 3 ? light : dark, "stroke-width": .75, "stroke-linecap": "round", opacity: .6 }, parent);
      }
      for (var m = 0; m < 4; m++) { // a few strokes inside the bough
        var yy = t[0] + (t[1] - t[0]) * (.45 + m * .12), xx = CX + (m % 2 ? 1 : -1) * w * (.25 + rnd(i * 3 + m) * .3);
        el("path", { d: "M" + xx.toFixed(1) + " " + yy.toFixed(1) + " l" + ((xx - CX) * .12).toFixed(1) + " 4", stroke: light, "stroke-width": .7, "stroke-linecap": "round", opacity: .45 }, parent);
      }
    }
    function garland(t, i, parent, bead, hi) {
      if (!i) return; var h = t[1] - t[0], w = t[2];
      var x0 = CX - w * .56, y0 = t[0] + h * .64, x1 = CX + w * .56, y1 = t[0] + h * .74, cy = Math.max(y0, y1) + 7;
      for (var k = 1, n = Math.round(w / 3.6); k < n; k++) {
        var u = k / n, x = (1 - u) * (1 - u) * x0 + 2 * u * (1 - u) * CX + u * u * x1, y = (1 - u) * (1 - u) * y0 + 2 * u * (1 - u) * cy + u * u * y1;
        el("circle", { cx: x.toFixed(1), cy: y.toFixed(1), r: 1.15, fill: bead }, parent);
        if (hi) el("circle", { cx: (x - .4).toFixed(1), cy: (y - .45).toFixed(1), r: .4, fill: hi }, parent);
      }
    }
    function ornaments(parent, fills, shine) {
      ORN.forEach(function (o) {
        el("rect", { x: o[0] - 1.1, y: o[1] - 5.6, width: 2.2, height: 1.6, rx: .4, fill: shine ? "#B08A36" : "#A3AEA6" }, parent);
        el("circle", { cx: o[0], cy: o[1], r: 3.7, fill: fills[o[2]], stroke: o[2] === "w" ? (shine ? "#C9C2B2" : "#AAB5AD") : "none", "stroke-width": .7 }, parent);
        el("circle", { cx: o[0] + 1, cy: o[1] + 1.1, r: 2.6, fill: "#000000", opacity: shine ? .12 : .05 }, parent);
        el("circle", { cx: o[0] - 1.2, cy: o[1] - 1.3, r: 1, fill: "#FFFFFF", opacity: shine ? .9 : .6 }, parent);
      });
    }
    TIERS.forEach(function (t, i) {
      el("path", { d: tierPath(t[0] + 2.5, t[1] + 2.5, t[2] + 2.5, i + 9), fill: "#9AA79E" }, pale);
      el("path", { d: tierPath(t[0], t[1], t[2], i), fill: G.pale, stroke: "#93A298", "stroke-width": .9, "stroke-linejoin": "round" }, pale);
      needles(t, i, pale, "#E2E8E3", "#97A59B");
      garland(t, i, pale, "#A8B4AC", "#E6ECE7");
      el("path", { d: tierPath(t[0] + 2.5, t[1] + 2.5, t[2] + 2.5, i + 9), fill: "#123622" }, green);  // the darker layer behind
      el("path", { d: tierPath(t[0], t[1], t[2], i), fill: G.bough }, green);
      el("path", { d: "M" + CX + " " + (t[0] + 1) + " Q" + (CX - t[2] * .3) + " " + (t[0] + (t[1] - t[0]) * .38) + " " + (CX - t[2] * .56) + " " + (t[0] + (t[1] - t[0]) * .6), stroke: "#86BC8C", "stroke-width": 1.5, fill: "none", "stroke-linecap": "round", opacity: .85 }, green); // light edge, top left
      needles(t, i, green, "#7DB585", "#133A25");
      garland(t, i, green, "#E2BE4E", "#FFF4C8");
    });
    ornaments(pale, ORN_PALE, false); ornaments(green, ORN_FILL, true);
    var tc = el("clipPath", { id: id + "t" }, defs); TIERS.forEach(function (t, i) { el("path", { d: tierPath(t[0], t[1], t[2], i) }, tc); });
    var lineG = el("g", { "clip-path": "url(#" + id + "t)" }, sway);                            // the level line, on the tree only
    var lineSoft = el("path", { d: "", fill: "none", stroke: "#FFF1BF", "stroke-width": 3.4, "stroke-linecap": "round", opacity: .45 }, lineG);
    var line = el("path", { d: "", class: "gl-line", fill: "none", stroke: "#E7BE4F", "stroke-width": 1.1, "stroke-linecap": "round" }, lineG);
    TIERS.forEach(function (t, i) { // snow resting on the tips, with a soft shadow beneath
      [[-1, 0], [1, 0], [-.48, 3], [.52, 3.4]].forEach(function (s, k) {
        var cx = CX + s[0] * t[2] * (k < 2 ? .95 : 1), cy = t[1] - 1 + s[1], rx = k < 2 ? 4.6 : 3.4;
        el("ellipse", { cx: cx + .6, cy: cy + 1.7, rx: rx, ry: 1.7, fill: "#5F7F72", opacity: .28 }, sway);
        el("path", { d: "M" + (cx - rx) + " " + (cy + .8) + " Q" + (cx - rx * .4) + " " + (cy - 2.6) + " " + cx + " " + (cy - 2) + " Q" + (cx + rx * .6) + " " + (cy - 2.4) + " " + (cx + rx) + " " + (cy + .8) + " Z", fill: "#FFFFFF" }, sway);
      });
    });
    var pts = bulbPts(), wire = "M" + pts[0][0].toFixed(1) + " " + (pts[0][1] - 3.6).toFixed(1);
    for (var i = 1; i < pts.length; i++) wire += " Q" + ((pts[i - 1][0] + pts[i][0]) / 2).toFixed(1) + " " + ((pts[i - 1][1] + pts[i][1]) / 2 + 2).toFixed(1) + " " + pts[i][0].toFixed(1) + " " + (pts[i][1] - 3.6 * pts[i][2]).toFixed(1);
    el("path", { d: wire, stroke: "#3F4A3A", "stroke-width": .7, fill: "none", opacity: .55 }, sway);
    var bulbs = pts.map(function (p, k) {
      var b = el("g", { class: "gl-bulb" + (p[3] < -.3 ? " back" : ""), transform: "translate(" + p[0].toFixed(1) + " " + p[1].toFixed(1) + ") scale(" + p[2].toFixed(2) + ")" }, sway);
      el("circle", { r: 9, cy: 1.4, class: "gl-halo", fill: BLOOM[k % 5] }, b);
      el("rect", { x: -1.7, y: -4.4, width: 3.4, height: 2.5, rx: .6, fill: "#6E6347" }, b);
      b.glass = el("path", { d: "M0 -2.2 C2.9 -2.2 3.4 1.6 0 5.2 C-3.4 1.6 -2.9 -2.2 0 -2.2Z", class: "gl-glass", "data-c": BULB_ON[k % 5], fill: OFF, stroke: "#93A198", "stroke-width": .5 }, b);
      el("ellipse", { cx: -1, cy: .3, rx: .7, ry: 1.3, fill: "#FFFFFF", opacity: .75 }, b);
      return b;
    });
    var dusk = el("circle", { cx: CX, cy: GY, r: GR, fill: "#22303D", class: "gl-dusk" }, fg);   // empty: the glass dims a little
    var halo = document.createElement("i"); halo.className = "gl-shalo"; // the star's glow: an HTML layer, so its pulse costs no repaint
    var st = el("polygon", { points: star(CX, SY, 10), fill: G.star, stroke: "#A97A0A", "stroke-width": .9, "stroke-linejoin": "round", class: "gl-star" }, sway);
    var ringS = el("g", { class: "gl-sring" }, L.tree);                                             // a ring of sparkles around the star, for Full
    for (var r = 0; r < 10; r++) {
      var arm = el("g", { transform: "translate(" + CX + " " + SY + ") rotate(" + r * 36 + ")" }, ringS);
      var sp = el("path", { d: "M0 -3.6 L.9 -.9 L3.6 0 L.9 .9 L0 3.6 L-.9 .9 L-3.6 0 L-.9 -.9 Z", fill: r % 2 ? "#FFFFFF" : "#F2C640", stroke: r % 2 ? "#E2B640" : "none", "stroke-width": .5, class: "gl-sp", transform: "translate(0 -16)" }, arm);
      sp.style.setProperty("--sd", (r % 2 ? .06 : 0) + "s");
    }
    var snow = el("g", { class: "gl-snow gl-g", "clip-path": "url(#" + id + ")" }, L.snow);
    for (var f = 0; f < 22; f++) {
      var depth = f % 3, fx = 34 + ((f * 53) % 172), fl = el("g", { class: "gl-fl" }, snow), fw = el("g", { class: "gl-fw" }, fl);
      if (depth === 2) el("circle", { cx: fx, cy: GY - 40 + ((f * 37) % 80), r: 2.6, fill: G.flake }, fw);   // near: bigger, soft edge
      else el("circle", { cx: fx, cy: GY - 40 + ((f * 37) % 80), r: depth ? 1.5 : .9, fill: "#FFFFFF", stroke: "#B5C7CE", "stroke-width": depth ? .45 : .3, opacity: depth ? .9 : .6 }, fw);
      fl.style.setProperty("--dl", (-(f * .47) % 7).toFixed(2) + "s"); fl.style.setProperty("--dx", ((f % 2 ? 1 : -1) * (6 + f % 5 * 2)) + "px");
      fl.style.setProperty("--fd", [9, 7, 5.5][depth] + "s");
      fw.style.setProperty("--sx", ((f % 2 ? 1 : -1) * (10 + (f * 7) % 16)) + "px"); fw.style.setProperty("--sy", (-10 - (f * 5) % 18) + "px");
      fw.style.setProperty("--sd", (1.05 + (f % 5) * .1).toFixed(2) + "s");
    }
    el("circle", { cx: CX, cy: GY, r: GR, fill: G.rim, class: "gl-g" }, fg);                      // the glass gets darker at the edge
    el("path", { d: "M62 176 Q120 198 178 176", stroke: "#8A1B1F", "stroke-width": 7, fill: "none", opacity: .08, "stroke-linecap": "round", class: "gl-g" }, fg); // the base, reflected in the bottom curve
    var ring = document.createElement("i"); ring.className = "gl-ring"; // the low-spirit rim pulse: an HTML layer too
    var glass = el("g", { class: "gl-g" }, svg);
    el("circle", { cx: CX, cy: GY, r: GR, fill: "none", stroke: "#97AEB6", "stroke-width": 2 }, glass);          // the glass
    el("circle", { cx: CX, cy: GY, r: GR - 2.4, fill: "none", stroke: "#FFFFFF", "stroke-width": 1, opacity: .45 }, glass);
    el("path", { d: "M44 96 A77 77 0 0 1 94 31", stroke: "#FFFFFF", "stroke-width": 10, fill: "none", "stroke-linecap": "round", opacity: .22 }, glass); // long soft highlight
    el("path", { d: "M47 90 A74 74 0 0 1 90 35", stroke: "#FFFFFF", "stroke-width": 3.4, fill: "none", "stroke-linecap": "round", opacity: .7 }, glass);
    el("ellipse", { cx: 104, cy: 27.5, rx: 4.4, ry: 2.2, transform: "rotate(-16 104 27.5)", fill: "#FFFFFF", opacity: .95 }, glass); // one small hot highlight
    el("path", { d: "M197 124 A80 80 0 0 1 170 172", stroke: "#FFFFFF", "stroke-width": 2, fill: "none", "stroke-linecap": "round", opacity: .55 }, glass);
    return { bulbs: bulbs, glow: glow, dusk: dusk, star: st, halo: halo, snow: snow, ring: ring, lvl: lvl, line: line, lineSoft: lineSoft };
  }

  /* ---------- sound: copied from the options page (voices from the app's TV sound engine) ---------- */
  var ac = null, master = null;
  var store = function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v === "1"; } catch (e) { return d; } };
  var API = { sound: store("ckc-snd", true), vibrate: store("ckc-vib", true) };
  function save() { try { localStorage.setItem("ckc-snd", API.sound ? "1" : "0"); localStorage.setItem("ckc-vib", API.vibrate ? "1" : "0"); } catch (e) {} }
  function audio(make) {
    if (!API.sound) return null;
    try {
      if (!ac) { if (!make) return null; ac = new (window.AudioContext || window.webkitAudioContext)(); var lim = ac.createDynamicsCompressor(); master = ac.createGain(); master.gain.value = .5; master.connect(lim); lim.connect(ac.destination); }
      if (ac.state === "suspended") ac.resume();
    } catch (e) { return null; }
    return ac.state === "running" ? ac : null;
  }
  function tone(f, t, dur, peak, type) { var o = ac.createOscillator(), g = ac.createGain(); o.type = type || "sine"; o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + .05); }
  function box(f, t, peak) { tone(f, t, .9, peak); tone(f * 2, t, .35, peak * .3); tone(f * 3, t, .15, peak * .12, "triangle"); }
  function popS(t, big) { var o = ac.createOscillator(), g = ac.createGain(); o.type = "sine"; o.frequency.setValueAtTime(big ? 1100 : 900, t); o.frequency.exponentialRampToValueAtTime(big ? 160 : 220, t + .12); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.35, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + .16); o.connect(g); g.connect(master); o.start(t); o.stop(t + .2); }
  var N = { C5: 523.25, E5: 659.25, G5: 783.99, C6: 1046.5, E6: 1318.51, G6: 1567.98 };
  function sound(full) {
    var a = audio(false); if (!a) return false; var t = a.currentTime + .02; popS(t, full);
    if (!full) [N.C5, N.E5, N.G5, N.C6, N.E6].forEach(function (f, k) { tone(f, t + .06 + k * .09, .9, .07, "triangle"); tone(f * 2, t + .06 + k * .09, .4, .02); });
    else { [N.G5, N.C6, N.E6, N.G6].forEach(function (f, k) { box(f, t + .08 + k * .11, .1); }); [[N.C5, .6], [N.E5, .76], [N.G5, .92], [N.C6, 1.12]].forEach(function (x) { tone(x[0], t + x[1], .9, .09, "triangle"); tone(x[0] * 2, t + x[1], .5, .025); }); }
    return true;
  }
  var TICK = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760, 2093, 2349.32, 2637.02]; // C major pentatonic, in tune with the chime
  function tick(k) { var a = audio(false); if (!a) return; var f = TICK[Math.min(k, TICK.length - 1)], t = a.currentTime + .01; tone(f, t, .16, .04, "triangle"); tone(f * 2, t, .06, .012); }
  function buzz(full) { if (!API.vibrate || !navigator.vibrate) return; try { navigator.vibrate(full ? [30, 40, 30, 40, 120] : [25, 30, 40]); } catch (e) {} }
  var SPK = ["#C09A45", "#E9B530", "#C4161C", "#4E8C5E", "#FFFFFF", "#4A7FD4"];
  function burst(card, full) {
    if (RM.matches || !card) return;
    card.classList.remove("pop1", "pop2"); void card.offsetWidth; card.classList.add(full ? "pop2" : "pop1");
    if (full) return; // Full gets its ring of sparkles around the star instead of a random burst
    var n = 12;
    for (var i = 0; i < n; i++) {
      var e = document.createElement("i"), a = Math.random() * Math.PI * 2, d = (full ? 90 : 60) + Math.random() * (full ? 90 : 50);
      e.className = "spk" + (i % 3 === 0 ? " st" : ""); e.style.background = SPK[i % (full ? 6 : 2)];
      e.style.setProperty("--x", Math.cos(a) * d + "px"); e.style.setProperty("--y", Math.sin(a) * d * .8 - 20 + "px"); e.style.setProperty("--r", (Math.random() * 360 | 0) + "deg"); e.style.setProperty("--d", (full ? 1.1 : .8) + Math.random() * .3 + "s");
      card.appendChild(e); setTimeout(function (x) { return function () { x.remove(); }; }(e), 1600);
    }
  }
  function fullMsg(host) { // "Full of spirit!" sits on the plate in place of the word, never over the drawing
    var plate = host.querySelector(".gl-plate"); if (!plate) return;
    var old = plate.querySelector(".full-msg"); if (old) old.remove();
    var m = document.createElement("span"); m.className = "full-msg"; m.textContent = "Full of spirit!"; plate.appendChild(m); host.classList.add("gl-fm");
    setTimeout(function () { m.remove(); if (!plate.querySelector(".full-msg")) host.classList.remove("gl-fm"); }, 1900);
  }

  /* ---------- one globe ---------- */
  function mount(host, o) {
    o = o || {};
    var lights = o.style === "lights";
    /* Layers: the still parts (base, glass) never repaint; the tree sways as one composited layer; only the snow repaints. */
    var id = "glclip" + (++seq), vb = lights ? [58, 26, 124, 160] : [0, 0, 240, 250], svg = document.createElement("div");
    svg.className = "gl-svg"; svg.setAttribute("aria-hidden", "true");
    var L = {};
    ["back", "tree", "snow", "front"].forEach(function (k) { L[k] = el("svg", { viewBox: vb.join(" "), class: "gl-l gl-" + k + "l", focusable: "false" }, svg); });
    host.classList.add("globe"); host.classList.toggle("gl-lights", lights); host.insertBefore(svg, host.firstChild);
    var d = draw(L, id), dd = d, shown = -1, anim = 0, V = 0, timers = [];
    function at(e, x, y, w, h) { e.style.setProperty("left", (x - vb[0]) / vb[2] * 100 + "%"); e.style.setProperty("top", (y - vb[1]) / vb[3] * 100 + "%"); e.style.setProperty("width", w / vb[2] * 100 + "%"); e.style.setProperty("height", h / vb[3] * 100 + "%"); }
    at(d.halo, CX - 22, SY - 22, 44, 44); at(d.ring, CX - GR + 2, GY - GR + 2, 2 * GR - 4, 2 * GR - 4);
    svg.insertBefore(d.halo, L.tree); svg.appendChild(d.ring);
    function bulbsTo(n, flick) {
      d.bulbs.forEach(function (b, k) { var on = k >= BULBS - n, gl = b.glass; gl.setAttribute("fill", on ? gl.getAttribute("data-c") : OFF); gl.setAttribute("stroke", on ? "#8A6A2A" : "#93A198"); b.classList.toggle("on", on); b.classList.toggle("flick", on && !!flick); });
      shown = n;
    }
    function state(v) {
      var c = cls(v); host.className = host.className.replace(/\bgl-(full|good|mid|low|empty)\b/g, "").trim() + " gl-" + c;
      bulbsTo(lit(v), v > 0 && v < 25);
    }
    var TOP = 46, BOT = 163; // the tree's green runs from the hem of the lowest bough (0%) to the tip (100%)
    /* The level eases to its new height on a soft spring (a small overshoot, never a jump). */
    var Lc = null, Lv = 0, Lt = 0, Lraf = 0, Lprev = 0;
    function drawLevel(v) {
      var y = BOT - (BOT - TOP) * Math.max(-2, Math.min(102, v)) / 100, a = Lt > 0 && Lt < 100 ? 2.4 : 0, d = "M20 " + y.toFixed(1), w = "";
      for (var x = 20; x < 220; x += 20) { var q = "Q" + (x + 10) + " " + (y + ((x / 20) % 2 ? a : -a)).toFixed(1) + " " + (x + 20) + " " + y.toFixed(1); d += " " + q; w += " " + q; }
      dd.lvl.setAttribute("d", d + " L220 260 L20 260 Z");
      var ln = Lt > 0 && Lt < 100 ? "M20 " + y.toFixed(1) + w : ""; dd.line.setAttribute("d", ln); dd.lineSoft.setAttribute("d", ln);
    }
    function spring(t) {
      var dt = Math.min(.05, (t - Lprev) / 1000 || .016); Lprev = t;
      Lv += ((Lt - Lc) * 140 - Lv * 15) * dt; Lc += Lv * dt;
      if (Math.abs(Lt - Lc) < .05 && Math.abs(Lv) < .05) { Lc = Lt; Lv = 0; Lraf = 0; drawLevel(Lc); return; }
      drawLevel(Lc); Lraf = requestAnimationFrame(spring);
    }
    function level(v, now) {
      Lt = Math.max(0, Math.min(100, v));
      if (Lc == null || now || RM.matches || document.hidden) { cancelAnimationFrame(Lraf); Lraf = 0; Lc = Lt; Lv = 0; drawLevel(Lc); return; }
      if (!Lraf) { Lprev = performance.now(); Lraf = requestAnimationFrame(spring); }
    }
    function read(v, now) { if (o.pct) o.pct.textContent = Math.round(v) + "%"; if (o.word) o.word.textContent = word(v); level(v, now); }
    function set(v, now) { cancelAnimationFrame(anim); timers.forEach(clearTimeout); timers = []; V = Math.max(0, Math.min(100, v)); state(V); read(V, now); }
    function topUp(was, to, opt) {
      opt = opt || {}; was = Math.max(0, Math.min(100, was)); to = Math.max(0, Math.min(100, to));
      var full = to >= 100, card = opt.card || host;
      set(was, true);
      var played = opt.quiet ? false : sound(full); if (!opt.quiet) buzz(full);
      if (RM.matches) { set(to); return played; }
      burst(card, full);
      host.classList.remove("gl-shake", "gl-swirl", "gl-flash", "gl-blast", "gl-twinkle"); void host.offsetWidth; host.classList.add("gl-swirl", "gl-shake", "gl-twinkle");
      timers.push(setTimeout(function () { host.classList.remove("gl-swirl", "gl-shake", "gl-twinkle"); }, 1600));
      var from = lit(was), goal = lit(to), STAG = 50; // bulbs 50 ms apart
      for (var k = from; k < goal; k++) (function (k) { timers.push(setTimeout(function () { bulbsTo(k + 1, false); if (played) tick(k); }, 120 + (k - from) * STAG)); })(k);
      var t0 = performance.now();
      (function cnt(t) { var p = Math.min(1, (t - t0) / 900), e = 1 - Math.pow(1 - p, 3); V = was + (to - was) * e; read(V); if (p < 1) anim = requestAnimationFrame(cnt); else { V = to; timers.push(setTimeout(function () { state(to); read(to); }, Math.max(0, 120 + (goal - from) * STAG - 900))); } })(t0);
      if (full) { fullMsg(host); timers.push(setTimeout(function () { host.classList.add("gl-flash", "gl-blast"); }, 120 + (goal - from) * STAG)); timers.push(setTimeout(function () { host.classList.remove("gl-flash", "gl-blast"); }, 1900 + (goal - from) * STAG)); }
      return played;
    }
    function hide() { host.classList.toggle("gl-paused", !!document.hidden); }
    document.addEventListener("visibilitychange", hide); hide();
    function destroy() { set(V, true); document.removeEventListener("visibilitychange", hide); svg.remove(); host.className = host.className.replace(/\b(globe|gl-[a-z]+)\b/g, "").trim(); }
    set(o.value || 0, true);
    return { set: set, topUp: topUp, destroy: destroy, style: lights ? "lights" : "globe", get value() { return V; }, get lit() { return shown; } };
  }
  /* Which look this phone shows: picked at random the first time, kept on the phone so it never switches mid-party. */
  API.look = function (set) {
    var k = "ckc-meter", v = null;
    try { if (set) localStorage.setItem(k, set); v = localStorage.getItem(k); } catch (e) {}
    if (v !== "globe" && v !== "lights") { v = set || (Math.random() < .5 ? "globe" : "lights"); try { localStorage.setItem(k, v); } catch (e) {} }
    return v;
  };
  API.mount = mount; API.word = word; API.BULBS = BULBS; API.lit = lit;
  API.unlock = function () { var a = audio(true); return !!a; };
  API.locked = function () { return API.sound && !(ac && ac.state === "running"); };
  API.setSound = function (on) { API.sound = !!on; save(); if (on) audio(true); };
  API.setVibrate = function (on) { API.vibrate = !!on; save(); };
  API.burst = burst; API.chime = sound; API.buzz = buzz;
  window.CKCGlobe = API;
})();
