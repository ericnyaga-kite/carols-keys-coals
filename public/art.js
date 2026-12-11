/* Drawn art for Light the Spark: the five spark objects (spark, candle, lantern, bonfire, star) and the small icons
 * that replace emoji, so the whole app has one drawn style.
 *
 *   CKCArt.GEN                      [{name, plural}] for generations 1..5 (index 0 unused)
 *   CKCArt.object(parent, gen, o)   draws the object standing on (0,0), about 100 units tall; returns {g, body, glow}
 *                                   o.live = false stops the gentle flicker
 *   CKCArt.grow(obj, delay)         catch + grow in: ignites, scales up with a little overshoot
 *   CKCArt.icon(name, px)           small inline <svg>: star bauble cheer bell tree snowman reindeer spark
 *                                   piano music dice mail print sound
 *   CKCArt.hydrate(root)            fills every <i class="ico" data-ico="star"> inside root
 *   CKCArt.TEAM_ICON                team index -> icon name
 */
(function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  function el(tag, attrs, parent) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
  var GEN = [null, { name: "First Spark", plural: "First Sparks" }, { name: "Candle", plural: "Candles" }, { name: "Lantern", plural: "Lanterns" }, { name: "Bonfire", plural: "Bonfires" }, { name: "Star", plural: "Stars" }];
  var uid = 0;

  function grads(g) {
    var id = "a" + (++uid), d = el("defs", {}, g);
    function lin(n, stops, x2, y2) { var l = el("linearGradient", { id: id + n, x1: 0, y1: 0, x2: x2 || 0, y2: y2 == null ? 1 : y2 }, d); stops.forEach(function (s) { el("stop", { offset: s[0], "stop-color": s[1] }, l); }); }
    function rad(n, stops) { var r = el("radialGradient", { id: id + n, cx: ".5", cy: ".5", r: ".5" }, d); stops.forEach(function (s) { el("stop", { offset: s[0], "stop-color": s[1], "stop-opacity": s[2] == null ? 1 : s[2] }, r); }); }
    rad("glow", [[0, "#FFD34D", .55], [1, "#FFD34D", 0]]);
    rad("hot", [[0, "#FF9A3C", .5], [1, "#FF9A3C", 0]]);
    lin("wax", [[0, "#FFF9E6"], [1, "#EBD9A8"]], 1, 0);
    lin("gold", [[0, "#FFE9A0"], [.5, "#F2B431"], [1, "#B8872B"]], .3, 1);
    lin("glass", [[0, "#FFD98A", .9], [1, "#E8892B", .75]]);
    lin("log", [[0, "#8A5A32"], [1, "#4E2F17"]]);
    return id;
  }
  function tear(cx, base, h, w) { // a teardrop flame, tip up
    var t = base - h;
    return "M" + cx + " " + t + "C" + (cx + w * .2) + " " + (t + h * .35) + " " + (cx + w) + " " + (base - h * .42) + " " + (cx + w) + " " + (base - h * .2) + "C" + (cx + w) + " " + (base + h * .02) + " " + (cx + w * .5) + " " + base + " " + cx + " " + base + "C" + (cx - w * .5) + " " + base + " " + (cx - w) + " " + (base + h * .02) + " " + (cx - w) + " " + (base - h * .2) + "C" + (cx - w) + " " + (base - h * .42) + " " + (cx - w * .2) + " " + (t + h * .35) + " " + cx + " " + t + "Z";
  }
  function star5(cx, cy, Ro, ri, rot) { var p = []; for (var i = 0; i < 10; i++) { var a = (rot || -Math.PI / 2) + i * Math.PI / 5, d = i % 2 ? ri : Ro; p.push([cx + d * Math.cos(a), cy + d * Math.sin(a)]); } return p; }
  function pts(p) { return p.map(function (q) { return q[0].toFixed(1) + "," + q[1].toFixed(1); }).join(" "); }
  function shadow(g, w) { el("ellipse", { cx: 0, cy: 1, rx: w, ry: w * .2, fill: "#2B2118", opacity: .16 }, g); }

  var DRAW = {
    1: function (b, id) { // First Spark: a bright four-point spark with its own little sparks
      shadow(b, 20);
      el("circle", { cx: 0, cy: -42, r: 46, fill: "url(#" + id + "glow)" }, b);
      el("path", { d: "M0 -92C5 -62 14 -50 44 -44C14 -38 5 -26 0 4C-5 -26 -14 -38 -44 -44C-14 -50 -5 -62 0 -92Z", fill: "url(#" + id + "gold)", stroke: "#B8872B", "stroke-width": 2.4, "stroke-linejoin": "round" }, b);
      el("path", { d: "M0 -70C3 -54 8 -48 22 -44C8 -40 3 -34 0 -18C-3 -34 -8 -40 -22 -44C-8 -48 -3 -54 0 -70Z", fill: "#FFF6CC" }, b);
      el("circle", { cx: 0, cy: -44, r: 6, fill: "#fff" }, b);
      [[-34, -78, 9], [34, -12, 7], [38, -76, 5]].forEach(function (s) { el("path", { d: "M" + s[0] + " " + (s[1] - s[2]) + "Q" + s[0] + " " + s[1] + " " + (s[0] + s[2]) + " " + s[1] + "Q" + s[0] + " " + s[1] + " " + s[0] + " " + (s[1] + s[2]) + "Q" + s[0] + " " + s[1] + " " + (s[0] - s[2]) + " " + s[1] + "Q" + s[0] + " " + s[1] + " " + s[0] + " " + (s[1] - s[2]) + "Z", fill: "#F2B431", stroke: "#B8872B", "stroke-width": 1 }, b); });
    },
    2: function (b, id) { // Candle
      shadow(b, 28);
      el("ellipse", { cx: 0, cy: -5, rx: 27, ry: 7, fill: "#8C6414" }, b);
      el("path", { d: "M-27 -5C-27 -14 27 -14 27 -5C27 4 -27 4 -27 -5Z", fill: "url(#" + id + "gold)", stroke: "#8C6414", "stroke-width": 1.6 }, b);
      el("rect", { x: -13, y: -66, width: 26, height: 58, rx: 4, fill: "url(#" + id + "wax)", stroke: "#CDB57C", "stroke-width": 1.4 }, b);
      el("path", { d: "M-13 -62C-13 -57 -9 -56 -7 -52C-5 -48 -9 -44 -7 -42C-5 -40 -2 -44 0 -56L0 -66Z", fill: "#FFFDF2", opacity: .9 }, b);
      el("path", { d: "M7 -66L13 -66L13 -48C13 -44 9 -44 9 -48Z", fill: "#EBD9A8" }, b);
      el("rect", { x: -13, y: -66, width: 6, height: 58, rx: 3, fill: "#fff", opacity: .55 }, b);
      el("line", { x1: 0, y1: -66, x2: 0, y2: -74, stroke: "#4E2F17", "stroke-width": 2.4, "stroke-linecap": "round" }, b);
      var f = el("g", { "class": "flame" }, b);
      el("circle", { cx: 0, cy: -88, r: 34, fill: "url(#" + id + "glow)" }, f);
      el("path", { d: tear(0, -72, 34, 11), fill: "#EE8A1F" }, f);
      el("path", { d: tear(0, -73, 24, 7), fill: "#FFD34D" }, f);
      el("path", { d: tear(0, -73, 12, 3.6), fill: "#FFF8D8" }, f);
      return f;
    },
    3: function (b, id) { // Lantern
      shadow(b, 28);
      el("path", { d: "M-9 -100C-9 -112 9 -112 9 -100", fill: "none", stroke: "#4E2F17", "stroke-width": 3.4, "stroke-linecap": "round" }, b);
      el("path", { d: "M-12 -90L-6 -100L6 -100L12 -90Z", fill: "#7E1717" }, b);
      el("path", { d: "M-30 -78C-30 -84 -16 -90 0 -90C16 -90 30 -84 30 -78Z", fill: "#7E1717", stroke: "#4E1010", "stroke-width": 1.6, "stroke-linejoin": "round" }, b);
      el("path", { d: "M-25 -78L-28 -22C-28 -16 28 -16 28 -22L25 -78Z", fill: "url(#" + id + "glass)", stroke: "#4E2F17", "stroke-width": 2.6, "stroke-linejoin": "round" }, b);
      el("circle", { cx: 0, cy: -48, r: 34, fill: "url(#" + id + "glow)" }, b);
      [-9, 9].forEach(function (x) { el("line", { x1: x * 1.15, y1: -78, x2: x * 1.2, y2: -19, stroke: "#4E2F17", "stroke-width": 2.2 }, b); });
      var f = el("g", { "class": "flame" }, b);
      el("path", { d: tear(0, -34, 36, 10), fill: "#E36A1B" }, f);
      el("path", { d: tear(0, -35, 24, 6.4), fill: "#FFD34D" }, f);
      el("path", { d: tear(0, -35, 11, 3), fill: "#FFF8D8" }, f);
      el("path", { d: "M-30 -18L30 -18L26 -8C26 -3 -26 -3 -26 -8Z", fill: "#7E1717", stroke: "#4E1010", "stroke-width": 1.6, "stroke-linejoin": "round" }, b);
      el("rect", { x: -22, y: -76, width: 5, height: 52, rx: 2.5, fill: "#fff", opacity: .3 }, b);
      return f;
    },
    4: function (b, id) { // Bonfire
      el("ellipse", { cx: 0, cy: 0, rx: 46, ry: 10, fill: "url(#" + id + "hot)" }, b);
      shadow(b, 40);
      [[-1, 0], [1, 0]].forEach(function (s) { var gg = el("g", { transform: "translate(0 -9) rotate(" + (s[0] * 16) + ")" }, b); el("rect", { x: -38, y: -7, width: 76, height: 15, rx: 7, fill: "url(#" + id + "log)", stroke: "#3A2210", "stroke-width": 1.4 }, gg); [-38, 38].forEach(function (x) { el("ellipse", { cx: x, cy: .5, rx: 4.2, ry: 7.5, fill: "#C79A63", stroke: "#3A2210", "stroke-width": 1 }, gg); el("ellipse", { cx: x, cy: .5, rx: 1.6, ry: 3.4, fill: "none", stroke: "#8A5A32", "stroke-width": .9 }, gg); }); });
      var f = el("g", { "class": "flame" }, b);
      el("circle", { cx: 0, cy: -48, r: 52, fill: "url(#" + id + "glow)" }, f);
      el("path", { d: "M0 -104C8 -84 34 -70 34 -42C34 -22 20 -12 0 -12C-20 -12 -34 -22 -34 -42C-34 -58 -20 -64 -18 -78C-8 -72 -4 -62 -4 -54C6 -66 8 -86 0 -104Z", fill: "#B8331C" }, f);
      el("path", { d: "M-22 -34C-22 -52 -10 -58 -12 -72C-2 -62 -2 -54 -2 -48C6 -54 8 -62 6 -70C18 -58 26 -50 24 -34C24 -20 12 -12 0 -12C-12 -12 -22 -20 -22 -34Z", fill: "#EE7A1F" }, f);
      el("path", { d: "M0 -58C4 -46 14 -42 14 -28C14 -18 8 -12 0 -12C-8 -12 -14 -18 -14 -28C-14 -40 -4 -46 0 -58Z", fill: "#FFD34D" }, f);
      el("path", { d: "M0 -34C3 -27 7 -24 7 -18C7 -14 4 -12 0 -12C-4 -12 -7 -14 -7 -18C-7 -24 -3 -27 0 -34Z", fill: "#FFF8D8" }, f);
      [[-28, -84, 2.4], [26, -92, 2], [36, -66, 1.6]].forEach(function (e) { el("circle", { cx: e[0], cy: e[1], r: e[2], fill: "#FFB347" }, f); });
      return f;
    },
    5: function (b, id) { // Star
      shadow(b, 30);
      el("circle", { cx: 0, cy: -54, r: 62, fill: "url(#" + id + "glow)" }, b);
      for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4 + Math.PI / 8; el("line", { x1: (54 * Math.cos(a)).toFixed(1), y1: (-54 + 54 * Math.sin(a)).toFixed(1), x2: (66 * Math.cos(a)).toFixed(1), y2: (-54 + 66 * Math.sin(a)).toFixed(1), stroke: "#F2B431", "stroke-width": 3, "stroke-linecap": "round", opacity: .8 }, b); }
      var P = star5(0, -54, 46, 20), C = [0, -54];
      el("polygon", { points: pts(P), fill: "#F2B431", stroke: "#8C6414", "stroke-width": 3, "stroke-linejoin": "round" }, b);
      for (var k = 0; k < 10; k += 2) { // facets: each point split light / dark
        var o = P[k], l = P[(k + 9) % 10], r = P[(k + 1) % 10];
        el("polygon", { points: pts([C, l, o]), fill: "#FFE27A" }, b);
        el("polygon", { points: pts([C, o, r]), fill: "#D99A1F" }, b);
      }
      el("polygon", { points: pts(P), fill: "none", stroke: "#8C6414", "stroke-width": 2.6, "stroke-linejoin": "round" }, b);
      el("circle", { cx: 0, cy: -54, r: 5, fill: "#FFF8D8" }, b);
      [[-50, -96, 7], [52, -30, 6]].forEach(function (s) { el("path", { d: "M" + s[0] + " " + (s[1] - s[2]) + "L" + (s[0] + s[2] * .3) + " " + (s[1] - s[2] * .3) + "L" + (s[0] + s[2]) + " " + s[1] + "L" + (s[0] + s[2] * .3) + " " + (s[1] + s[2] * .3) + "L" + s[0] + " " + (s[1] + s[2]) + "L" + (s[0] - s[2] * .3) + " " + (s[1] + s[2] * .3) + "L" + (s[0] - s[2]) + " " + s[1] + "L" + (s[0] - s[2] * .3) + " " + (s[1] - s[2] * .3) + "Z", fill: "#FFE27A", stroke: "#B8872B", "stroke-width": 1 }, b); });
    }
  };

  function object(parent, gen, o) {
    o = o || {}; gen = Math.max(1, Math.min(5, gen | 0 || 1));
    var g = el("g", {}, parent), body = el("g", {}, g), id = grads(body);
    var flame = DRAW[gen](body, id);
    if (flame && o.live !== false && !still) { flame.setAttribute("class", "flame flick"); flame.style.animationDelay = "-" + (Math.random() * 2).toFixed(2) + "s"; }
    return { g: g, body: body, flame: flame, gen: gen };
  }
  /* catches and grows in: a flash where the spark lands, then the object scales up with a little overshoot */
  function grow(obj, delay, done) {
    delay = delay || 0;
    if (still || !obj.body.animate) { if (done) done(); return; }
    obj.body.style.opacity = 0;
    var a = obj.body.animate([
      { transform: "scale(.05)", opacity: 0, offset: 0 },
      { transform: "scale(.3)", opacity: 1, offset: .15 },
      { transform: "scale(1.16)", opacity: 1, offset: .62 },
      { transform: "scale(.96)", opacity: 1, offset: .82 },
      { transform: "scale(1)", opacity: 1, offset: 1 }
    ], { duration: 720, delay: delay, easing: "cubic-bezier(.22,.8,.3,1)", fill: "both" });
    a.onfinish = function () { obj.body.style.opacity = ""; try { a.commitStyles(); a.cancel(); } catch (e) {} if (done) done(); };
    if (obj.flame && obj.flame.animate) obj.flame.animate([{ transform: "scaleY(.1)" }, { transform: "scaleY(1.25)", offset: .6 }, { transform: "scaleY(1)" }], { duration: 760, delay: delay + 140, easing: "ease-out", fill: "backwards" });
  }
  var flicker = false;

  /* ---------- small icons: 24 x 24 ---------- */
  var ICONS = {
    star: function (s) { var P = star5(12, 12.6, 10.4, 4.6), C = [12, 12.6]; el("polygon", { points: pts(P), fill: "#F2B431", stroke: "#8C6414", "stroke-width": 1.2, "stroke-linejoin": "round" }, s); for (var k = 0; k < 10; k += 2) el("polygon", { points: pts([C, P[(k + 9) % 10], P[k]]), fill: "#FFE27A" }, s); el("polygon", { points: pts(P), fill: "none", stroke: "#8C6414", "stroke-width": 1.2, "stroke-linejoin": "round" }, s); },
    bauble: function (s) { el("rect", { x: 9.6, y: 1.6, width: 4.8, height: 3.4, rx: 1, fill: "#C9962E" }, s); el("circle", { cx: 12, cy: 14, r: 8.4, fill: "#C8283D", stroke: "#7E1717", "stroke-width": 1 }, s); el("ellipse", { cx: 8.6, cy: 10.6, rx: 2.6, ry: 1.5, fill: "#fff", opacity: .85, transform: "rotate(-38 8.6 10.6)" }, s); },
    cheer: function (s) { el("path", { d: "M12 2.5C12.8 7.5 14.5 9.2 20 10C14.5 10.8 12.8 12.5 12 17.5C11.2 12.5 9.5 10.8 4 10C9.5 9.2 11.2 7.5 12 2.5Z", fill: "#F2B431", stroke: "#B8872B", "stroke-width": 1.1, "stroke-linejoin": "round" }, s); el("path", { d: "M19 15.6C19.3 17.6 19.9 18.2 21.8 18.5C19.9 18.8 19.3 19.4 19 21.4C18.7 19.4 18.1 18.8 16.2 18.5C18.1 18.2 18.7 17.6 19 15.6Z", fill: "#F2B431" }, s); el("path", { d: "M5 15.4C5.2 16.8 5.6 17.2 7 17.4C5.6 17.6 5.2 18 5 19.4C4.8 18 4.4 17.6 3 17.4C4.4 17.2 4.8 16.8 5 15.4Z", fill: "#F2B431" }, s); },
    bell: function (s) { el("path", { d: "M12 3C8.4 3 6.4 5.8 6.4 9.4L6.4 13.4L4.2 17.4L19.8 17.4L17.6 13.4L17.6 9.4C17.6 5.8 15.6 3 12 3Z", fill: "#E9B94A", stroke: "#8C6414", "stroke-width": 1.2, "stroke-linejoin": "round" }, s); el("path", { d: "M8.4 8.2C8.8 6.6 9.8 5.4 11 5", stroke: "#fff", "stroke-width": 1.2, "stroke-linecap": "round", fill: "none", opacity: .85 }, s); el("circle", { cx: 12, cy: 19.8, r: 2, fill: "#8C6414" }, s); el("circle", { cx: 12, cy: 2.4, r: 1.2, fill: "#8C6414" }, s); },
    tree: function (s) { el("rect", { x: 10.4, y: 17.6, width: 3.2, height: 4.2, fill: "#7A4E2C" }, s); [[2.2, 9.6, 6.4], [6.6, 14.2, 5.2], [10.8, 18.6, 3.8]].forEach(function (t) { el("path", { d: "M12 " + t[0] + "L" + (12 + t[2] + 1.4) + " " + t[1] + "L" + (12 - t[2] - 1.4) + " " + t[1] + "Z", fill: "#1F8A4C", stroke: "#14573A", "stroke-width": .9, "stroke-linejoin": "round" }, s); }); el("circle", { cx: 12, cy: 2.8, r: 1.3, fill: "#F2B431" }, s); },
    snowman: function (s) { el("circle", { cx: 12, cy: 16.4, r: 6, fill: "#fff", stroke: "#6E86A6", "stroke-width": 1.1 }, s); el("circle", { cx: 12, cy: 8, r: 4.2, fill: "#fff", stroke: "#6E86A6", "stroke-width": 1.1 }, s); el("rect", { x: 8.6, y: 1.8, width: 6.8, height: 3.4, rx: .8, fill: "#2B2118" }, s); el("rect", { x: 7.2, y: 4.6, width: 9.6, height: 1.4, rx: .7, fill: "#2B2118" }, s); el("circle", { cx: 10.6, cy: 7.6, r: .7, fill: "#2B2118" }, s); el("circle", { cx: 13.4, cy: 7.6, r: .7, fill: "#2B2118" }, s); el("path", { d: "M12 8.6L14.8 9.4L12 10Z", fill: "#E8892B" }, s); },
    reindeer: function (s) { el("path", { d: "M8 8C6 7 5 5.4 4.8 3M6.6 5.6L4 5.6M16 8C18 7 19 5.4 19.2 3M17.4 5.6L20 5.6", stroke: "#7A4E2C", "stroke-width": 1.5, "stroke-linecap": "round", fill: "none" }, s); el("path", { d: "M7.4 8C7.4 8 8.6 7.4 12 7.4C15.4 7.4 16.6 8 16.6 8L15.4 15C15 18 13.8 20 12 20C10.2 20 9 18 8.6 15Z", fill: "#B97A45", stroke: "#7A4E2C", "stroke-width": 1.1, "stroke-linejoin": "round" }, s); el("circle", { cx: 12, cy: 18.4, r: 2.1, fill: "#C8283D" }, s); el("circle", { cx: 9.8, cy: 12, r: .85, fill: "#2B2118" }, s); el("circle", { cx: 14.2, cy: 12, r: .85, fill: "#2B2118" }, s); },
    spark: function (s) { el("path", { d: "M12 1.6C12.8 8 14.6 10 22 12C14.6 14 12.8 16 12 22.4C11.2 16 9.4 14 2 12C9.4 10 11.2 8 12 1.6Z", fill: "#F2B431", stroke: "#B8872B", "stroke-width": 1.1, "stroke-linejoin": "round" }, s); el("circle", { cx: 12, cy: 12, r: 1.8, fill: "#fff" }, s); },
    piano: function (s) { el("rect", { x: 2.4, y: 5, width: 19.2, height: 14, rx: 2, fill: "#fff", stroke: "#2B2118", "stroke-width": 1.4 }, s); [7.2, 12, 16.8].forEach(function (x) { el("line", { x1: x, y1: 12, x2: x, y2: 19, stroke: "#2B2118", "stroke-width": 1 }, s); }); [[5.4], [10.2], [13.8], [18.6]].forEach(function (k) { el("rect", { x: k[0] - 1.3, y: 5, width: 2.6, height: 8, rx: .6, fill: "#2B2118" }, s); }); },
    music: function (s) { el("path", { d: "M9 17.6V5L19 3V15.6", fill: "none", stroke: "#1F4D36", "stroke-width": 1.8, "stroke-linejoin": "round", "stroke-linecap": "round" }, s); el("ellipse", { cx: 6.6, cy: 17.8, rx: 3.2, ry: 2.5, fill: "#1F4D36", transform: "rotate(-18 6.6 17.8)" }, s); el("ellipse", { cx: 16.6, cy: 15.8, rx: 3.2, ry: 2.5, fill: "#1F4D36", transform: "rotate(-18 16.6 15.8)" }, s); },
    dice: function (s) { el("rect", { x: 3.2, y: 3.2, width: 17.6, height: 17.6, rx: 4, fill: "#fff", stroke: "#7E1717", "stroke-width": 1.6 }, s); [[8, 8], [16, 8], [12, 12], [8, 16], [16, 16]].forEach(function (p) { el("circle", { cx: p[0], cy: p[1], r: 1.5, fill: "#7E1717" }, s); }); },
    mail: function (s) { el("rect", { x: 2.6, y: 5, width: 18.8, height: 14, rx: 2.4, fill: "#FFF6DC", stroke: "#7E1717", "stroke-width": 1.5 }, s); el("path", { d: "M3.4 6.6L12 13L20.6 6.6", fill: "none", stroke: "#7E1717", "stroke-width": 1.5, "stroke-linejoin": "round" }, s); },
    print: function (s) { el("rect", { x: 3.6, y: 3.6, width: 16.8, height: 16.8, rx: 2.4, fill: "#fff", stroke: "#1F4D36", "stroke-width": 1.6 }, s); el("circle", { cx: 9, cy: 9.4, r: 2, fill: "#F2B431" }, s); el("path", { d: "M4.6 18.4L10 13L13.4 16.4L15.6 14.2L19.4 18.4", fill: "none", stroke: "#1F4D36", "stroke-width": 1.6, "stroke-linejoin": "round", "stroke-linecap": "round" }, s); },
    sound: function (s) { ICONS.bell(s); }
  };
  function icon(name, px) {
    var s = el("svg", { viewBox: "0 0 24 24", width: px || 20, height: px || 20, "aria-hidden": "true", focusable: "false", "class": "ico-svg" });
    (ICONS[name] || ICONS.spark)(s); return s;
  }
  function hydrate(root) {
    [].forEach.call((root || document).querySelectorAll("i.ico[data-ico]"), function (i) { if (i.firstChild) return; i.appendChild(icon(i.getAttribute("data-ico"), +i.getAttribute("data-size") || 20)); });
  }
  window.CKCArt = { GEN: GEN, object: object, grow: grow, icon: icon, hydrate: hydrate, el: el, TEAM_ICON: ["bell", "tree", "snowman", "reindeer"], star5: star5, pts: pts };
})();
