/* The spark family: five drawn objects (spark, candle, lantern, bonfire, star), the family layout and the TV slides.
 * Pure layout (build, layout, stats, me) needs no page, so it can be tested in Node. Drawing needs the DOM.
 *
 *   CKCSpark.build(family)            family = [[nick, whoLitThem], ...] in the order they joined
 *   CKCSpark.layout(tree, W, H, x0)   places every person without overlap, with branches that avoid names
 *   CKCSpark.slide.family(svg, fam)   -> { stop(), dur }   the family grows, spark by spark
 *   CKCSpark.slide.cheer(svg, info)   -> { stop(), dur }   a new generation is reached
 *   CKCSpark.slide.awards(svg, fam)   -> { stop(), dur }   longest chain and biggest family
 *   CKCSpark.icon(parent, gen, P)     one drawn object
 *   CKCSpark.me(fam, nick)            for the phone card
 */
(function (root) {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var GEN = [null, "First Spark", "Candle", "Lantern", "Bonfire", "Star"];
  var GA = [null, "a First Spark", "a Candle", "a Lantern", "a Bonfire", "a Star"];
  function genName(g) { return GEN[Math.min(5, Math.max(1, g))]; }
  function stillNow() { return !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches); }
  var ICON_H = [0, 82, 90, 106, 100, 108], ICON_HW = [0, 30, 26, 22, 36, 50], GROW = [0, .82, .9, .96, 1.04, 1.14];

  /* ================= the family, as a tree ================= */
  function build(fam) {
    var N = {}, order = [], roots = [];
    (fam || []).forEach(function (f) {
      if (!f || !f[0] || N[f[0]]) return;
      var p = f[1] && N[f[1]] ? N[f[1]] : null;
      var n = { nick: f[0], p: p, kids: [], g: p ? p.g + 1 : 1, i: order.length };
      N[n.nick] = n; order.push(n); (p ? p.kids : roots).push(n);
    });
    var leaf = 0;
    (function lay(list) { list.forEach(function (n) { if (!n.kids.length) n.u = leaf++; else { lay(n.kids); n.u = (n.kids[0].u + n.kids[n.kids.length - 1].u) / 2; } }); })(roots);
    var maxG = 0; order.forEach(function (n) { if (n.g > maxG) maxG = n.g; });
    return { N: N, order: order, roots: roots, leaves: Math.max(1, leaf), maxG: maxG };
  }
  function size(n) { return n.kids.reduce(function (a, k) { return a + 1 + size(k); }, 0); }
  function stats(T) {
    var deep = null, big = null;
    T.order.forEach(function (n) { if (!deep || n.g > deep.g) deep = n; });
    T.roots.forEach(function (r) { if (!big || size(r) > size(big)) big = r; });
    return { deep: deep, big: big, bigSize: big ? size(big) + 1 : 0 };
  }
  function me(fam, nick) {
    var T = build(fam), n = T.N[nick];
    if (!n) return null;
    return { g: n.g, gen: genName(n.g), by: n.p ? n.p.nick : "", kids: n.kids.map(function (k) { return { nick: k.nick, g: k.g }; }), reached: size(n) };
  }

  /* ================= layout: 1 to 60 people, no overlaps ================= */
  var CW = 1600, CH = 780, TOP = 150, BOT = 770, LEFT = 300, RIGHT = 1570;
  function textLines(n, mode) {
    var w = n.nick.split(" ");
    return mode === "one" || w.length < 2 ? [n.nick] : [w[0], w.slice(1).join(" ")];
  }
  function tryFit(T, s, F, mode, W, H, x0) {
    var rows = [], g, i;
    for (g = 1; g <= T.maxG; g++) rows.push(T.order.filter(function (n) { return n.g === g; }));
    var out = { s: s, mode: mode, F: F, rows: [], nodes: [] }, total = 0, gapH = 26 * Math.min(1, s + .15) + 12;
    for (g = 0; g < rows.length; g++) {
      var list = rows[g], gen = Math.min(5, g + 1), k = s * GROW[gen] * .8, iconH = ICON_H[gen] * k, iconW = ICON_HW[gen] * 2 * k;
      list.forEach(function (n) {
        n.lines = textLines(n, mode); n.F = F; n.k = k; n.iconH = iconH;
        var tw = Math.max.apply(null, n.lines.map(function (t) { return t.length; })) * F * .56;
        n.w = Math.max(iconW, tw) + 12; n.nameH = n.lines.length * F * 1.14 + 2; n.h = iconH + 6 + 6 * s + n.nameH;
        n.des = x0 + (n.u + .5) / T.leaves * W; n.conn = !!(n.p || n.kids.length); n.lane = 0;
      });
      var nodeH = iconH + 6 + 6 * s + (mode === "one" ? 1 : 2) * F * 1.14 + 2 + 4;
      // connected people share lane 0 (so branches run clear of names); lone sparks fill the gaps, then upper lanes
      var conn = list.filter(function (n) { return n.conn; }).sort(function (a, b) { return a.des - b.des; }), lanes = [[]], need = 0;
      conn.forEach(function (n) { need += n.w + 8; });
      if (need > W + 1) return null;
      var prev = null;
      conn.forEach(function (n) { n.x = prev ? Math.max(n.des, prev.x + (prev.w + n.w) / 2 + 8) : Math.max(n.des, x0 + n.w / 2); prev = n; });
      var over = prev ? prev.x + prev.w / 2 - (x0 + W) : 0;
      if (over > 0) { for (i = conn.length - 1; i >= 0; i--) { var lim = i === conn.length - 1 ? x0 + W - conn[i].w / 2 : conn[i + 1].x - (conn[i].w + conn[i + 1].w) / 2 - 8; if (conn[i].x > lim) conn[i].x = lim; else break; } }
      conn.forEach(function (n) { lanes[0].push(n); });
      var stubs = conn.filter(function (n) { return n.kids.length; }).map(function (n) { return [n.x - 12, n.x + 12]; });
      var lone = list.filter(function (n) { return !n.conn; }).sort(function (a, b) { return a.des - b.des; }), LMAX = 5;
      for (i = 0; i < lone.length; i++) {
        var n = lone[i], best = null;
        for (var l = 0; l < LMAX; l++) {
          var blocked = (lanes[l] || []).map(function (m) { return [m.x - m.w / 2 - 8, m.x + m.w / 2 + 8]; });
          if (l > 0) blocked = blocked.concat(stubs.map(function (b) { return [b[0] - 0, b[1] + 0]; }));
          var cands = [n.des]; blocked.forEach(function (b) { cands.push(b[0] - n.w / 2, b[1] + n.w / 2); });
          cands.push(x0 + n.w / 2, x0 + W - n.w / 2);
          cands.forEach(function (cx) {
            if (cx - n.w / 2 < x0 - 1 || cx + n.w / 2 > x0 + W + 1) return;
            for (var q = 0; q < blocked.length; q++) if (cx + n.w / 2 > blocked[q][0] && cx - n.w / 2 < blocked[q][1]) return;
            var cost = Math.abs(cx - n.des) + 70 * l;
            if (!best || cost < best.cost) best = { x: cx, lane: l, cost: cost };
          });
          if (best && best.lane === l && best.cost < 70 * l + 1) break;
        }
        if (!best) return null;
        n.x = best.x; n.lane = best.lane; (lanes[best.lane] = lanes[best.lane] || []).push(n);
      }
      var L = Math.max(1, lanes.length), hr = L * nodeH;
      out.rows.push({ g: g + 1, list: list, lanes: L, h: hr, nodeH: nodeH, iconH: iconH, k: k, gen: gen });
      total += hr + (g ? gapH : 0);
    }
    if (total > H) return null;
    out.total = total; out.gapH = gapH; return out;
  }
  function layout(T, W, H, x0) {
    W = W || RIGHT - LEFT; H = H || BOT - TOP; x0 = x0 == null ? LEFT : x0;
    var steps = [1.3, 1.2, 1.1, 1, .92, .85, .78, .72, .66, .6, .55, .5, .45, .4, .34], fs = [24, 22, 20, 18, 16.5, 15, 13.5, 12, 10.5, 9.2, 8], res = null, si, mi, fi;
    if (!T.order.length) return { nodes: [], edges: [], rows: [], s: 1, empty: true };
    for (fi = 0; fi < fs.length && !res; fi++) for (si = 0; si < steps.length && !res; si++) for (mi = 0; mi < 2 && !res; mi++) res = tryFit(T, steps[si], fs[fi], mi ? "two" : "one", W, H, x0);
    if (!res) return { nodes: T.order, edges: [], rows: [], s: .3, failed: true };
    // vertical placement, bottom row at the bottom; spare height becomes extra gap, capped, the block centred
    var extra = Math.max(0, H - res.total), rowsN = res.rows.length, add = rowsN > 1 ? Math.min(extra / (rowsN - 1), 70) : 0, used = res.total + add * (rowsN - 1), pad = Math.max(0, (H - used) / 2);
    var yb = TOP + H - pad, s = res.s, F = res.F;
    res.rows.forEach(function (r, ri) {
      r.bottom = yb; r.top = yb - r.h;
      r.list.forEach(function (n) {
        var laneBottom = yb - n.lane * r.nodeH - 2;
        n.nameBottom = laneBottom; n.y = laneBottom - n.nameH - 6 * s; // icon base
        n.top = n.y - n.iconH - 6; n.labelY = n.y + 6 * s;
        n.rect = { x: n.x - n.w / 2, y: n.top, w: n.w, h: laneBottom - n.top };
      });
      yb = r.top - res.gapH - add;
    });
    var edges = [], rowOf = {}; res.rows.forEach(function (r) { r.list.forEach(function (n) { rowOf[n.nick] = r; }); });
    res.rows.forEach(function (r) {
      r.list.forEach(function (c) {
        if (!c.p) return;
        var p = c.p, pr = rowOf[p.nick], bow = (c.i % 2 ? 1 : -1) * Math.min(22, 11 + Math.abs(p.x - c.x) * .05) * Math.min(1, res.s + .2);
        var y0 = p.top, y1 = c.nameBottom + 5, ys = pr.lanes > 1 ? pr.top - 2 : y0, dy = ys - y1;
        // a straight stub clears the upper lanes of a crowded parent row; the arc itself lives in the gap between rows
        var d = "M" + p.x.toFixed(1) + " " + y0.toFixed(1) + (ys < y0 ? " L" + p.x.toFixed(1) + " " + ys.toFixed(1) : "") +
          " C" + (p.x + bow).toFixed(1) + " " + (ys - dy * .38).toFixed(1) + " " + (c.x + bow).toFixed(1) + " " + (ys - dy * .68).toFixed(1) + " " + c.x.toFixed(1) + " " + y1.toFixed(1);
        edges.push({ from: p, to: c, d: d, bow: Math.abs(bow) });
      });
    });
    res.edges = edges; res.nodes = T.order; res.x0 = x0; res.W = W; res.H = H;
    return res;
  }

  /* ================= drawing ================= */
  function el(tag, a, parent, txt) {
    var e = document.createElementNS(NS, tag);
    for (var k in a) {
      if (k === "style") String(a[k]).split(";").forEach(function (p) { var i = p.indexOf(":"); if (i > 0) e.style.setProperty(p.slice(0, i).trim(), p.slice(i + 1).trim()); }); // CSSOM, not an inline style attribute (CSP)
      else e.setAttribute(k, a[k]);
    } if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; }
  var uid = 0;
  function defs(svg) {
    var P = "sp" + (++uid) + "-", d = el("defs", {}, svg);
    function rg(id, stops, o) { var g = el("radialGradient", Object.assign({ id: P + id }, o || {}), d); stops.forEach(function (s) { el("stop", { offset: s[0], "stop-color": s[1], "stop-opacity": s[2] == null ? 1 : s[2] }, g); }); }
    function lg(id, stops, o) { var g = el("linearGradient", Object.assign({ id: P + id, x1: 0, y1: 0, x2: 1, y2: 0 }, o || {}), d); stops.forEach(function (s) { el("stop", { offset: s[0], "stop-color": s[1] }, g); }); }
    rg("glowY", [[0, "#FFE9A6", .85], [.5, "#F2B431", .28], [1, "#F2B431", 0]]);
    rg("glowO", [[0, "#FFD27A", .8], [.5, "#EE8A1F", .26], [1, "#EE8A1F", 0]]);
    rg("glowR", [[0, "#FFB066", .75], [.5, "#D9381E", .26], [1, "#D9381E", 0]]);
    rg("ember", [[0, "#FFFBE0"], [.45, "#FFD34D"], [1, "#E5791B"]], { cx: .4, cy: .35, r: .75 });
    lg("wax", [[0, "#F3E1B6"], [.35, "#FFF8E6"], [1, "#E4CC98"]]);
    lg("brass", [[0, "#8a6218"], [.3, "#e9c768"], [.5, "#fff0b8"], [.75, "#b8872b"], [1, "#6e4f12"]]);
    lg("glass", [[0, "#FFD97A"], [.5, "#FFF1C2"], [1, "#F2A93A"]], { x1: 0, y1: 0, x2: 0, y2: 1 });
    lg("log", [[0, "#8a5a30"], [.5, "#6b4423"], [1, "#3d2614"]], { x1: 0, y1: 0, x2: 0, y2: 1 });
    lg("gold", [[0, "#FFE58A"], [.55, "#F2B431"], [1, "#C98A18"]], { x1: .2, y1: 0, x2: .8, y2: 1 });
    return P;
  }
  function tear(w, h, base) { // flame outline, base centred at 0,base, tip at -h
    var t = base - h;
    return "M0 " + t + " C" + (w * .35) + " " + (t + h * .22) + " " + (w * .5) + " " + (t + h * .42) + " " + (w * .5) + " " + (base - h * .26) + " C" + (w * .5) + " " + (base - h * .08) + " " + (w * .25) + " " + base + " 0 " + base +
      " C" + (-w * .25) + " " + base + " " + (-w * .5) + " " + (base - h * .08) + " " + (-w * .5) + " " + (base - h * .26) + " C" + (-w * .5) + " " + (t + h * .42) + " " + (-w * .35) + " " + (t + h * .22) + " 0 " + t + "Z";
  }
  function flame(parent, w, h, base, outer, inner, delay, ign) {
    var a = el("g", ign ? { "class": "sp-ign" } : {}, parent), f = el("g", { "class": "sp-flick", style: "animation-delay:-" + (delay || 0).toFixed(2) + "s" }, a);
    el("path", { d: tear(w, h, base), fill: outer }, f);
    el("path", { d: tear(w * .5, h * .58, base - 1), fill: inner }, f);
    return a;
  }
  function spark4(parent, cx, cy, R, r, fill, stroke) {
    return el("path", { d: "M" + cx + " " + (cy - R) + " C" + (cx + r * .3) + " " + (cy - r) + " " + (cx + r) + " " + (cy - r * .3) + " " + (cx + R) + " " + cy + " C" + (cx + r) + " " + (cy + r * .3) + " " + (cx + r * .3) + " " + (cy + r) + " " + cx + " " + (cy + R) + " C" + (cx - r * .3) + " " + (cy + r) + " " + (cx - r) + " " + (cy + r * .3) + " " + (cx - R) + " " + cy + " C" + (cx - r) + " " + (cy - r * .3) + " " + (cx - r * .3) + " " + (cy - r) + " " + cx + " " + (cy - R) + "Z", fill: fill, stroke: stroke || "none", "stroke-width": 1.2, "stroke-linejoin": "round" }, parent);
  }
  function starPath(cx, cy, Ro, ri) { var p = []; for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, d = i % 2 ? ri : Ro; p.push((cx + d * Math.cos(a)).toFixed(1) + "," + (cy + d * Math.sin(a)).toFixed(1)); } return p.join(" "); }

  /* each object has its own silhouette: the spark floats, the candle stands, the lantern hangs, the bonfire spreads, the star radiates.
   * Origin is the base centre; the object grows upward (negative y). opts.ign = flame lights after the body is caught. */
  function icon(parent, gen, P, opts) {
    opts = opts || {}; gen = Math.min(5, Math.max(1, gen | 0));
    var g = el("g", { "class": "sp-icon" }, parent), u = function (id) { return "url(#" + P + id + ")"; }, d = opts.delay || 0, flameG = null;
    if (gen === 1) {
      el("circle", { cx: 0, cy: -46, r: 40, fill: u("glowY") }, g);
      el("path", { d: "M0 -50 C9 -38 7 -20 0 -5 C-7 -20 -9 -38 0 -50Z", fill: "#EE8A1F", opacity: .85 }, g); // the tail of the ember
      flameG = el("g", opts.ign ? { "class": "sp-ign" } : {}, g);
      var tw = el("g", { "class": "sp-twink", style: "animation-delay:-" + d.toFixed(2) + "s" }, flameG);
      spark4(tw, 0, -48, 38, 10.5, "#FFD34D", "#E5911B");
      spark4(tw, 0, -48, 24, 7.4, "#FFF3B0");
      el("circle", { cx: 0, cy: -48, r: 7.5, fill: u("ember") }, tw);
      spark4(g, -26, -72, 7, 2.2, "#FFE27A"); spark4(g, 25, -26, 6, 2, "#FFE27A"); spark4(g, 22, -74, 4.5, 1.6, "#FFF3B0");
    } else if (gen === 2) {
      el("circle", { cx: 0, cy: -68, r: 40, fill: u("glowO") }, g);
      el("ellipse", { cx: 0, cy: -3, rx: 25, ry: 6.5, fill: u("brass") }, g);
      el("ellipse", { cx: 0, cy: -6, rx: 21, ry: 4.4, fill: "#d9b35a" }, g);
      el("path", { d: "M24 -4 C38 -4 38 -22 25 -22", stroke: "#b8872b", "stroke-width": 3.4, fill: "none", "stroke-linecap": "round" }, g);
      el("rect", { x: -12.5, y: -52, width: 25, height: 47, rx: 3, fill: u("wax") }, g);
      el("ellipse", { cx: 0, cy: -52, rx: 12.5, ry: 3.6, fill: "#FFFDF2", stroke: "#E4CC98", "stroke-width": .8 }, g);
      el("path", { d: "M5 -52 C5 -44 9 -44 9 -37 C9 -33 5.5 -33 5.5 -37 C5.5 -42 4 -44 3 -49Z", fill: "#FFF8E6", stroke: "#E4CC98", "stroke-width": .6 }, g);
      el("path", { d: "M0 -53 L0 -61", stroke: "#2B2118", "stroke-width": 1.6, "stroke-linecap": "round" }, g);
      flameG = flame(g, 17, 30, -57, "#EE8A1F", "#FFE9A6", d, opts.ign);
    } else if (gen === 3) {
      el("circle", { cx: 0, cy: -58, r: 44, fill: u("glowO") }, g);
      el("path", { d: "M-8 -92 C-8 -108 8 -108 8 -92", stroke: "#3a2b1d", "stroke-width": 3, fill: "none", "stroke-linecap": "round" }, g);
      el("path", { d: "M-18 -80 L-10 -93 L10 -93 L18 -80Z", fill: "#3a2b1d" }, g);
      el("rect", { x: -15, y: -80, width: 30, height: 56, rx: 3, fill: u("glass"), stroke: "#3a2b1d", "stroke-width": 3 }, g);
      el("path", { d: "M0 -80 V-24 M-15 -62 H15 M-15 -42 H15", stroke: "#3a2b1d", "stroke-width": 1.6, opacity: .75 }, g);
      el("rect", { x: -19, y: -25, width: 38, height: 8, rx: 2.4, fill: "#3a2b1d" }, g);
      el("rect", { x: -13, y: -17, width: 26, height: 5, rx: 2, fill: "#5a4129" }, g);
      el("ellipse", { cx: 0, cy: -9, rx: 13, ry: 3.4, fill: "#3a2b1d" }, g);
      flameG = flame(g, 15, 28, -29, "#D95A1B", "#FFE9A6", d, opts.ign);
      el("path", { d: "M-10 -74 V-34", stroke: "#fff", "stroke-width": 2.4, opacity: .55, "stroke-linecap": "round" }, g);
    } else if (gen === 4) {
      el("circle", { cx: 0, cy: -50, r: 56, fill: u("glowR") }, g);
      [-34, -20, 0, 20, 34].forEach(function (x, i) { el("ellipse", { cx: x, cy: -3 - (i % 2) * 2, rx: 8.5, ry: 6, fill: i % 2 ? "#b9ac96" : "#a39682", stroke: "#7d725f", "stroke-width": .8 }, g); });
      [[-1, 0], [1, 1]].forEach(function (L) {
        var lg = el("g", { transform: "translate(0 -13) rotate(" + (L[0] * 17) + ")" }, g);
        el("rect", { x: -34, y: -6.5, width: 68, height: 13, rx: 6.5, fill: u("log") }, lg);
        el("circle", { cx: 34 - 1, cy: 0, r: 6.2, fill: "#c9976a", stroke: "#6b4423", "stroke-width": 1 }, lg); el("circle", { cx: 33, cy: 0, r: 2.6, fill: "none", stroke: "#8a5a30", "stroke-width": .8 }, lg);
      });
      var f = el("g", opts.ign ? { "class": "sp-ign" } : {}, g);
      var outer = el("g", { "class": "sp-flick", style: "animation-delay:-" + (d + .3).toFixed(2) + "s" }, f);
      el("path", { d: "M0 -98 C8 -80 14 -74 20 -64 C28 -54 30 -42 24 -32 C20 -24 10 -20 0 -20 C-10 -20 -20 -24 -24 -32 C-30 -42 -28 -54 -20 -64 C-14 -74 -8 -82 0 -98Z", fill: "#D9381E" }, outer);
      var mid = el("g", { "class": "sp-flick", style: "animation-delay:-" + (d + .9).toFixed(2) + "s" }, f);
      el("path", { d: "M-2 -80 C6 -66 16 -60 17 -46 C18 -34 10 -26 0 -26 C-10 -26 -18 -34 -17 -46 C-16 -58 -8 -64 -2 -80Z", fill: "#F28C1E" }, mid);
      [[-22, -40, 11, 28], [23, -42, 10, 24]].forEach(function (t, i) { el("path", { d: "M" + t[0] + " " + (t[1] - t[3]) + " C" + (t[0] + t[2]) + " " + (t[1] - t[3] * .4) + " " + (t[0] + t[2]) + " " + t[1] + " " + t[0] + " " + (t[1] + 8) + " C" + (t[0] - t[2]) + " " + t[1] + " " + (t[0] - t[2]) + " " + (t[1] - t[3] * .4) + " " + t[0] + " " + (t[1] - t[3]) + "Z", fill: i ? "#F28C1E" : "#EE6A1E" }, f); });
      var inn = el("g", { "class": "sp-flick", style: "animation-delay:-" + (d + 1.3).toFixed(2) + "s" }, f);
      el("path", { d: "M0 -58 C5 -48 10 -44 10 -35 C10 -28 5 -24 0 -24 C-5 -24 -10 -28 -10 -35 C-10 -44 -5 -48 0 -58Z", fill: "#FFD34D" }, inn);
      el("path", { d: "M0 -42 C3 -37 5 -34 5 -30 C5 -27 3 -25 0 -25 C-3 -25 -5 -27 -5 -30 C-5 -34 -3 -37 0 -42Z", fill: "#FFF3B0" }, inn);
      [[-14, -78, 0], [16, -84, .7], [4, -96, 1.4], [-6, -90, 2]].forEach(function (c) { el("circle", { cx: c[0], cy: c[1], r: 2.2, fill: "#FFC23D", "class": "sp-rise", style: "animation-delay:" + c[2] + "s" }, g); });
      flameG = f;
    } else {
      el("circle", { cx: 0, cy: -58, r: 62, fill: u("glowY") }, g);
      var rays = el("g", { stroke: "#E5B53C", "stroke-linecap": "round", fill: "none" }, g);
      for (var i = 0; i < 12; i++) { var a = i * Math.PI / 6 + Math.PI / 12, r0 = 48, r1 = i % 2 ? 56 : 64; el("path", { d: "M" + (r0 * Math.cos(a)).toFixed(1) + " " + (-58 + r0 * Math.sin(a)).toFixed(1) + " L" + (r1 * Math.cos(a)).toFixed(1) + " " + (-58 + r1 * Math.sin(a)).toFixed(1), "stroke-width": i % 2 ? 2 : 3.2 }, rays); }
      flameG = el("g", { "class": opts.ign ? "sp-ign" : "" }, g);
      var st = el("g", { "class": "sp-twink", style: "animation-delay:-" + d.toFixed(2) + "s" }, flameG);
      el("polygon", { points: starPath(0, -58, 42, 18), fill: u("gold"), stroke: "#B8872B", "stroke-width": 2, "stroke-linejoin": "round" }, st);
      for (var j = 0; j < 5; j++) {
        var a0 = -Math.PI / 2 + j * 2 * Math.PI / 5, a1 = a0 - Math.PI / 5;
        el("polygon", { points: "0,-58 " + (42 * Math.cos(a0)).toFixed(1) + "," + (-58 + 42 * Math.sin(a0)).toFixed(1) + " " + (18 * Math.cos(a1)).toFixed(1) + "," + (-58 + 18 * Math.sin(a1)).toFixed(1), fill: "#FFE58A", opacity: .9 }, st);
      }
      el("circle", { cx: 0, cy: -58, r: 7, fill: "#FFFBE0" }, st);
      spark4(g, 40, -104, 6, 2, "#FFF3B0"); spark4(g, -44, -96, 5, 1.8, "#FFE27A");
    }
    return { g: g, flame: flameG, gen: gen };
  }
  function ring(parent, x, y, r, color) { return el("circle", { cx: x, cy: y, r: r, fill: "none", stroke: color || "#F2B431", "stroke-width": 4, "class": "sp-ring" }, parent); }

  /* ---------- timing helpers: everything stops cleanly when the slide ends ---------- */
  function ctx() {
    var c = { dead: false, timers: [] };
    c.later = function (f, ms) { c.timers.push(setTimeout(function () { if (!c.dead) f(); }, ms)); };
    c.tween = function (ms, fn, done) { var t0 = null; function st(t) { if (c.dead) return; if (t0 === null) t0 = t; var k = Math.min(1, (t - t0) / ms); fn(k); if (k < 1) requestAnimationFrame(st); else if (done) done(); } requestAnimationFrame(st); };
    c.stop = function () { c.dead = true; c.timers.forEach(clearTimeout); if (c.onstop) c.onstop(); };
    return c;
  }
  function easeIO(k) { return k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; }
  /* the travelling spark: flies the branch (which grows behind it), a comet trail following the same arc */
  function fly(c, layer, line, under, ms, color, done) {
    var L = line.getTotalLength(), N = 22, head = el("g", {}, layer), dots = [], i;
    for (i = N - 1; i >= 0; i--) dots[i] = el("circle", { r: 0, fill: i < 3 ? "#FFE27A" : "#F2B431", opacity: 0 }, head);
    var halo = el("circle", { r: 13, fill: "#FFE27A", opacity: .5 }, head), core = el("circle", { r: 7, fill: "#FFE27A", stroke: color || "#D9381E", "stroke-width": 2.4 }, head);
    function at(k) { return line.getPointAtLength(L * Math.max(0, Math.min(1, k))); }
    c.tween(ms, function (k) {
      var e = easeIO(k), p = at(e);
      core.setAttribute("cx", p.x); core.setAttribute("cy", p.y); halo.setAttribute("cx", p.x); halo.setAttribute("cy", p.y);
      halo.setAttribute("r", 11 + 3 * Math.sin(k * 20));
      for (var j = 0; j < N; j++) { var q = at(e - (j + 1) * .02), f = 1 - j / N; dots[j].setAttribute("cx", q.x); dots[j].setAttribute("cy", q.y); dots[j].setAttribute("r", (8.4 * f).toFixed(2)); dots[j].setAttribute("opacity", e - (j + 1) * .02 <= 0 ? 0 : (.8 * f * f).toFixed(2)); }
      var dash = (L * e).toFixed(1) + " " + (L + 20);
      line.setAttribute("stroke-dasharray", dash); if (under) under.setAttribute("stroke-dasharray", dash);
    }, function () { head.remove(); line.removeAttribute("stroke-dasharray"); if (under) under.removeAttribute("stroke-dasharray"); if (done) done(); });
  }
  function branch(parent, d, o) {
    o = o || {};
    var under = el("path", { d: d, fill: "none", stroke: o.under || "#8a5a1a", "stroke-width": (o.w || 5.5) + 3.4, "stroke-linecap": "round", "stroke-linejoin": "round", opacity: o.op == null ? .9 : o.op }, parent);
    var line = el("path", { d: d, fill: "none", stroke: o.color || "#D9A441", "stroke-width": o.w || 5.5, "stroke-linecap": "round", "stroke-linejoin": "round", opacity: o.op == null ? 1 : o.op }, parent);
    return { under: under, line: line };
  }
  function T(p, x, y, s, size, fill, opt) { var a = { x: x, y: y, "font-size": size, fill: fill, "text-anchor": "middle", "font-family": "system-ui,-apple-system,'Segoe UI',Roboto,sans-serif", "font-weight": 700 }; for (var k in opt || {}) a[k] = opt[k]; return el("text", a, p, s); }
  var SERIF = "Georgia,'Iowan Old Style','Palatino Linotype',Palatino,serif", HALO = { "paint-order": "stroke", stroke: "#FFFAEE", "stroke-width": 7, "stroke-linejoin": "round" };
  function head(svg, kicker, title, centre) {
    svg.setAttribute("viewBox", "0 0 " + CW + " " + CH); svg.setAttribute("preserveAspectRatio", "xMidYMid meet"); svg.textContent = "";
    var P = defs(svg);
    T(svg, centre ? CW / 2 : 44, 38, kicker.toUpperCase(), 22, "#7A5710", { "text-anchor": centre ? "middle" : "start", "letter-spacing": 4 });
    var t = T(svg, centre ? CW / 2 : 44, centre ? 100 : 96, title, centre ? 68 : 54, "#7E1717", { "text-anchor": centre ? "middle" : "start", "font-family": SERIF });
    el("line", { x1: 44, y1: centre ? 134 : 122, x2: CW - 44, y2: centre ? 134 : 122, stroke: "#B8872B", "stroke-width": 3 }, svg);
    return { P: P, title: t };
  }
  function rowGuides(svg, L, P) {
    L.rows.forEach(function (r) {
      var y = r.bottom, mid = y - r.h / 2;
      el("line", { x1: 250, y1: y + 2, x2: CW - 44, y2: y + 2, stroke: "#DCCBA0", "stroke-width": 2, "stroke-dasharray": "4 10" }, svg);
      var ic = el("g", { transform: "translate(60 " + (mid + 26) + ") scale(" + (.5 * Math.min(1.3, Math.max(.7, L.s))).toFixed(2) + ")" }, svg); icon(ic, r.gen, P, { delay: r.g * .37 });
      T(svg, 100, mid + 8, genName(r.g), 24, "#1F4D36", { "text-anchor": "start", "font-family": SERIF });
      if (r.g > 5) T(svg, 100, mid + 30, "generation " + r.g, 16, "#5E5242", { "text-anchor": "start" });
    });
  }
  function drawNode(parent, n, P, o) {
    o = o || {};
    var g = el("g", { transform: "translate(" + n.x.toFixed(1) + " " + n.y.toFixed(1) + ")" }, parent), inner = el("g", { transform: "scale(" + n.k.toFixed(3) + ")" }, g);
    var body = el("g", o.catchIn ? { "class": "sp-catch" } : {}, inner), ic = icon(body, n.g, P, { ign: o.catchIn, delay: n.i * .31 });
    var lab = el("g", o.catchIn ? { "class": "sp-name" } : {}, g), s = n.F, lines = n.lines;
    lines.forEach(function (t, i) { T(lab, 0, (n.labelY - n.y) + s * (.95 + i * 1.14), t, s, "#2B2118", HALO); });
    return { g: g, body: body, lab: lab, ic: ic };
  }
  function nodeCenter(n) { return { x: n.x, y: n.y - n.iconH * .5 }; }

  /* ---------- slide 2: the family grows ---------- */
  function slideFamily(svg, fam) {
    var T0 = build(fam), c = ctx(), still = stillNow(), L = layout(T0), h = head(svg, "Pass the spark", "Our spark family"), P = h.P;
    if (L.failed || L.empty) return { stop: c.stop, dur: 3000, failed: true };
    rowGuides(svg, L, P);
    var lines = el("g", {}, svg), nodes = el("g", {}, svg), fxl = el("g", {}, svg), bw = Math.max(2.8, Math.min(5.5, 5.5 * (L.s + .2)));
    var count = T(svg, CW - 44, 96, "", 40, "#1F4D36", { "text-anchor": "end", "font-family": SERIF }), n = T0.order.length;
    function setCount(i) { count.textContent = i + (i === 1 ? " spark" : " sparks"); }
    var edgeOf = {}; (L.edges || []).forEach(function (e) { edgeOf[e.to.nick] = e; });
    if (still) { (L.edges || []).forEach(function (e) { branch(lines, e.d, { w: bw }); }); T0.order.forEach(function (nd) { drawNode(nodes, nd, P); }); setCount(n); return { stop: c.stop, dur: 9000 }; }
    var step = Math.max(150, Math.min(520, 13000 / Math.max(n, 1))), i = 0;
    function reveal(nd) { var o = drawNode(nodes, nd, P, { catchIn: true }); var cn = nodeCenter(nd); ring(fxl, cn.x, cn.y, nd.iconH * .45, "#F2B431"); setCount(++i); }
    T0.order.forEach(function (nd, k) {
      c.later(function () {
        var e = edgeOf[nd.nick];
        if (!e) return reveal(nd);
        var b = branch(lines, e.d, { w: bw }); b.line.setAttribute("stroke-dasharray", "0 9999"); b.under.setAttribute("stroke-dasharray", "0 9999");
        fly(c, fxl, b.line, b.under, 560, "#D9381E", function () { reveal(nd); });
      }, 500 + k * step);
    });
    setCount(0);
    return { stop: c.stop, dur: 500 + n * step + 560 + 5200 };
  }

  /* ---------- slide 4: longest chain and biggest family ---------- */
  function slideAwards(svg, fam) {
    var T0 = build(fam), S = stats(T0), c = ctx(), still = stillNow(), L = layout(T0), h = head(svg, "Spark awards", "Longest chain and biggest family"), P = h.P;
    var chain = [], q = S.deep; while (q) { chain.unshift(q); q = q.p; }
    var inChain = {}, inFam = {}; chain.forEach(function (n) { inChain[n.nick] = 1; });
    (function m(n) { inFam[n.nick] = 1; n.kids.forEach(m); })(S.big);
    if (L.failed || L.empty) return { stop: c.stop, dur: 3000, failed: true };
    rowGuides(svg, L, P);
    var lines = el("g", {}, svg), nodes = el("g", {}, svg), fxl = el("g", {}, svg), els = {}, bw = Math.max(2.8, Math.min(5.5, 5.5 * (L.s + .2)));
    (L.edges || []).forEach(function (e) {
      var inC = inChain[e.to.nick] && inChain[e.from.nick], inF = inFam[e.to.nick] && inFam[e.from.nick];
      var b = branch(lines, e.d, { color: inC ? "#B8331C" : inF ? "#D9A441" : "#DCCBA0", under: inC ? "#7E1717" : inF ? "#8a5a1a" : "#cdbb90", w: inC ? bw * 1.5 : bw, op: inC || inF ? 1 : .55 });
      b.line.setAttribute("opacity", 0); b.under.setAttribute("opacity", 0); els[e.to.nick] = { e: e, b: b, inC: inC, inF: inF };
    });
    T0.order.forEach(function (nd) { var o = drawNode(nodes, nd, P); o.g.setAttribute("class", "sp-lit " + (inChain[nd.nick] || inFam[nd.nick] ? "sp-dim" : "sp-dim")); els[nd.nick] = Object.assign(els[nd.nick] || {}, { node: o }); });
    // two stat lines in the header strip: they count up as the chain lights
    var a = el("g", {}, svg);
    var chainTxt = T(a, CW - 44, 62, "", 30, "#7E1717", { "text-anchor": "end" }), famTxt = T(a, CW - 44, 104, "", 28, "#7A5710", { "text-anchor": "end" });
    function setChain(k) { chainTxt.textContent = "Longest chain: " + k + (k === 1 ? " person" : " people"); }
    famTxt.textContent = ""; setChain(chain.length);
    function lightNode(nd, strong) { var e = els[nd.nick]; if (!e || !e.node) return; e.node.g.setAttribute("class", "sp-lit"); ring(fxl, nd.x, nd.y - nd.iconH * .5, nd.iconH * .45, strong ? "#B8331C" : "#F2B431"); }
    function showFam() {
      famTxt.textContent = S.big.nick + "’s family: " + S.bigSize + (S.bigSize === 1 ? " person" : " people");
      T0.order.forEach(function (nd) { if (inFam[nd.nick] && !inChain[nd.nick]) lightNode(nd); var e = els[nd.nick]; if (e && e.b && e.inF && !e.inC) { e.b.line.setAttribute("opacity", 1); e.b.under.setAttribute("opacity", .9); } });
    }
    if (still) {
      chain.forEach(function (nd) { var e = els[nd.nick]; if (e.node) e.node.g.setAttribute("class", ""); if (e.b && e.inC) { e.b.line.setAttribute("opacity", 1); e.b.under.setAttribute("opacity", .9); } });
      showFam(); return { stop: c.stop, dur: 11000 };
    }
    var shown = 0;
    function lightChain(k) {
      if (k >= chain.length) { c.later(showFam, 500); return; }
      var nd = chain[k], e = els[nd.nick], done = function () { lightNode(nd, true); setChain(chain.length); lightChain(k + 1); };
      if (k === 0 || !e || !e.b || !e.inC) { lightNode(nd, true); c.later(function () { lightChain(k + 1); }, 650); return; }
      e.b.line.setAttribute("opacity", 1); e.b.under.setAttribute("opacity", .9); e.b.line.setAttribute("stroke-dasharray", "0 9999"); e.b.under.setAttribute("stroke-dasharray", "0 9999");
      fly(c, fxl, e.b.line, e.b.under, 620, "#7E1717", function () { lightNode(nd, true); c.later(function () { lightChain(k + 1); }, 160); });
    }
    chainTxt.textContent = "Longest chain: " + chain.length + (chain.length === 1 ? " person" : " people");
    c.later(function () { lightChain(0); }, 700);
    return { stop: c.stop, dur: 700 + chain.length * 900 + 600 + 6500 };
  }

  /* ---------- slide 3: a new generation, with real falling confetti ---------- */
  var CONF = ["#F2B431", "#D9381E", "#1F8A4C", "#2563EB", "#FFFAEE", "#B8872B", "#EE8A1F"];
  function confetti(c, layer, o) {
    o = o || {}; var pcs = [], total = o.count || 150, t0 = performance.now(), last = t0, alive = true, spawnEnd = o.spawn || 5200;
    function make(delay) {
      var kind = Math.random(), sh;
      var col = CONF[(Math.random() * CONF.length) | 0];
      if (kind < .5) sh = el("rect", { x: -9, y: -5, width: 26, height: 14, rx: 2.2, fill: col }, layer);
      else if (kind < .75) sh = el("circle", { r: 7.5, fill: col }, layer);
      else if (kind < .9) sh = el("rect", { x: -2, y: -12, width: 5.5, height: 32, rx: 2.7, fill: col }, layer);
      else sh = el("polygon", { points: starPath(0, 0, 7, 3), fill: col }, layer);
      sh.setAttribute("opacity", 0);
      return { sh: sh, x: Math.random() * CW, y: -30 - Math.random() * 120, vx: (Math.random() - .5) * 90, vy: 40 + Math.random() * 110, rot: Math.random() * 6.28, vr: (Math.random() - .5) * 9, flip: Math.random() * 6.28, vf: 2.5 + Math.random() * 5, sw: 8 + Math.random() * 26, sf: .8 + Math.random() * 1.6, ph: Math.random() * 6.28, born: delay, age: 0, vt: 150 + Math.random() * 90 };
    }
    for (var i = 0; i < total; i++) pcs.push(make(i < total * .5 ? Math.random() * .9 : Math.random() * spawnEnd / 1000));
    function step(now) {
      if (c.dead || !alive) return;
      var dt = Math.min(.05, (now - last) / 1000); last = now; var run = 0, time = (now - t0) / 1000;
      pcs.forEach(function (p) {
        if (p.done) return;
        if (time < p.born) { run++; return; }
        run++; p.age += dt;
        p.vy += (p.vt - p.vy) * Math.min(1, dt * 1.6); // gravity against air drag: it settles to a drifting fall
        p.vx += (Math.sin(p.age * p.sf + p.ph) * 40 - p.vx) * Math.min(1, dt * 1.2);
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.flip += p.vf * dt;
        if (p.y > CH + 30) { p.done = true; p.sh.remove(); return; }
        var fl = Math.cos(p.flip);
        p.sh.setAttribute("transform", "translate(" + (p.x + Math.sin(p.age * 2 + p.ph) * 6).toFixed(1) + " " + p.y.toFixed(1) + ") rotate(" + (p.rot * 57.3).toFixed(0) + ") scale(1 " + (Math.abs(fl) * .85 + .15).toFixed(2) + ")");
        p.sh.setAttribute("opacity", Math.min(1, p.age / .25));
      });
      if (run) requestAnimationFrame(step); else alive = false;
    }
    requestAnimationFrame(step);
    c.onstop = function () { alive = false; };
  }
  function slideCheer(svg, info) {
    // info: { gen, nick, chain: [{nick, g}...] (ancestors then the newcomer, at most 3) }
    var c = ctx(), still = stillNow(), h = head(svg, "A new generation", "", true), P = h.P, gn = genName(info.gen), art = /^[aeiou]/i.test(gn) ? "an" : "a";
    h.title.textContent = "Our first " + gn + "!";
    var people = info.chain.slice(-3), m = people.length, xs = m === 3 ? [330, 800, 1270] : m === 2 ? [540, 1060] : [800], baseY = 575;
    var fxl = null, conf = null, els = [], nodes;
    var links = [];
    for (var i = 0; i < m - 1; i++) { var a0 = people[i], a1 = people[i + 1], hw0 = ICON_HW[Math.min(5, a0.g)] * 2.2 * GROW[Math.min(5, a0.g)] * .75, hw1 = ICON_HW[Math.min(5, a1.g)] * (i + 1 === m - 1 ? 3.1 : 2.2) * GROW[Math.min(5, a1.g)] * .75, my = baseY - 150;
      var d = "M" + (xs[i] + hw0 + 14) + " " + my + " C" + (xs[i] + hw0 + 110) + " " + (my - 120) + " " + (xs[i + 1] - hw1 - 110) + " " + (my - 120) + " " + (xs[i + 1] - hw1 - 14) + " " + my; links.push(branch(svg, d, { w: 7 })); }
    nodes = el("g", {}, svg); fxl = el("g", {}, svg); conf = el("g", {}, svg);
    people.forEach(function (pp, k) {
      var gnr = Math.min(5, pp.g), last = k === m - 1, kk = (last ? 3.1 : 2.2) * GROW[gnr];
      var g = el("g", { transform: "translate(" + xs[k] + " " + baseY + ")" }, nodes), inner = el("g", { transform: "scale(" + kk.toFixed(2) + ")" }, g), body = el("g", {}, inner);
      var ic = icon(body, pp.g, P, { ign: false, delay: k * .4 });
      var lab = el("g", {}, g);
      T(lab, 0, 56, pp.nick, 46, "#2B2118", Object.assign({ "font-family": SERIF }, HALO));
      T(lab, 0, 94, genName(pp.g), 30, "#7A5710", {});
      els.push({ g: g, body: body, lab: lab, k: k, kk: kk, ic: ic });
      if (!still) { body.setAttribute("class", "sp-lit sp-dim"); lab.setAttribute("opacity", .35); }
    });
    var cap = T(svg, 800, 752, info.chain.length > 1 ? info.nick + "’s spark has travelled through " + info.chain.length + " phones." : info.nick + " is " + art + " " + gn + "!", 36, "#1F4D36", { "font-family": SERIF });
    if (still) { return { stop: c.stop, dur: 9000 }; }
    h.title.setAttribute("opacity", 0); cap.setAttribute("opacity", 0); links.forEach(function (b) { b.line.setAttribute("opacity", 0); b.under.setAttribute("opacity", 0); });
    function light(k) { var e = els[k]; e.lab.setAttribute("opacity", 1); var cen = { x: xs[k], y: baseY - 55 * e.kk }; ring(fxl, cen.x, cen.y, 60 * e.kk, "#F2B431"); if (k) ring(fxl, cen.x, cen.y, 40 * e.kk, "#D9381E");
      // re-draw the icon so its flame ignites and the object catches
      var P2 = P; e.body.textContent = ""; var inc = icon(e.body, people[k].g, P2, { ign: true, delay: k * .4 }); e.body.setAttribute("class", "sp-catch"); }
    var tt = 600, ok = 0;
    for (var kx = 0; kx < m; kx++) (function (k) {
      c.later(function () {
        if (k === 0) return light(0);
        var b = links[k - 1]; b.line.setAttribute("opacity", 1); b.under.setAttribute("opacity", .9); b.line.setAttribute("stroke-dasharray", "0 9999"); b.under.setAttribute("stroke-dasharray", "0 9999");
        fly(c, fxl, b.line, b.under, 800, "#D9381E", function () { light(k); if (k === m - 1) finale(); });
      }, tt + k * 1700);
    })(kx);
    if (m === 1) c.later(finale, tt + 600);
    function finale() {
      h.title.setAttribute("opacity", 1); h.title.setAttribute("class", "sp-name"); cap.setAttribute("opacity", 1); cap.setAttribute("class", "sp-name");
      confetti(c, conf, { count: 200, spawn: 5600 });
    }
    return { stop: c.stop, dur: tt + (m - 1) * 1700 + 800 + 7600 };
  }

  /* a small standalone drawing of one object, for the phone card */
  function mini(gen, px, o) {
    o = o || {};
    var svg = document.createElementNS(NS, "svg"); svg.setAttribute("viewBox", "-64 -124 128 134"); svg.setAttribute("width", px * .96); svg.setAttribute("height", px); svg.setAttribute("aria-hidden", "true");
    var P = defs(svg), g = el("g", o.catchIn ? { "class": "sp-catch" } : {}, svg); icon(g, gen, P, { ign: o.catchIn, delay: o.delay || 0 }); return svg;
  }
  root.CKCSpark = { mini: mini, build: build, layout: layout, stats: stats, me: me, icon: icon, defs: defs, genName: genName, GEN: GEN, ICON_H: ICON_H, ICON_HW: ICON_HW, GROW: GROW, size: size, CW: CW, CH: CH,
    slide: { family: slideFamily, cheer: slideCheer, awards: slideAwards }, ring: ring, T: T };
})(typeof window !== "undefined" ? window : globalThis);
