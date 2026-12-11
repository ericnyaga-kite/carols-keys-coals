/* The spark family: who lit whom, drawn for the TV slides and the phone card. Nicknames only.
 *
 *   var F = CKCFamily.build(state.family)            family = [{n: nick, by: nick of who lit them or ""}] in joining order
 *   CKCFamily.pages(F)                                the family laid out on one or more pages (never overlapping)
 *   CKCFamily.family(svg, F, page, o)  -> {stop}      slide: branches grow and the spark travels person to person
 *   CKCFamily.celebrate(svg, F, nick, o) -> {stop}    slide: a new generation is reached, with falling confetti
 *   CKCFamily.awards(svg, F, o) -> {stop}             slide: longest chain and biggest family
 *   CKCFamily.me(F, nick)                             {gen, name, by, kids[], reach} for the phone card
 *   CKCFamily.generation(g)                           1..5+ -> {name, ...}
 * Slides draw into a 1600 x 680 box (CKCFamily.W, CKCFamily.H).
 */
(function () {
  "use strict";
  var W = 1600, H = 680, A = window.CKCArt, el = A.el;
  var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var INK = "#2B2118", MUTED = "#5E5242", GOLD = "#B8872B", GOLDT = "#7A5710", RED = "#7E1717", GREEN = "#1F4D36", LINE = "#DCCBA0";
  var SERIF = "Georgia,'Iowan Old Style','Palatino Linotype',Palatino,serif", SANS = "system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  function T(p, x, y, s, size, fill, o) { var a = { x: x, y: y, "font-size": size, fill: fill, "text-anchor": "middle", "font-family": SANS, "font-weight": 700 }; for (var k in o || {}) a[k] = o[k]; var t = el("text", a, p); t.textContent = s; return t; }
  function gen(g) { g = Math.max(1, Math.min(5, g)); return A.GEN[g]; }

  function build(family) {
    var by = {}, nodes = [], roots = [];
    (family || []).forEach(function (f, i) { if (by[f.n]) return; var n = { n: f.n, by: f.by || "", p: null, kids: [], g: 1, i: i }; by[f.n] = n; nodes.push(n); });
    nodes.forEach(function (n) { var p = n.by && by[n.by]; if (p && p !== n && !(function up(x, k) { return x && (x === n || (k < 400 && up(x.p, k + 1))); })(p, 0)) { n.p = p; p.kids.push(n); } else roots.push(n); });
    (function depth(list, g) { list.forEach(function (n) { n.g = g; depth(n.kids, g + 1); }); })(roots, 1);
    var max = 1; nodes.forEach(function (n) { if (n.g > max) max = n.g; });
    function size(n) { return n.kids.reduce(function (a, k) { return a + size(k); }, 1); }
    nodes.forEach(function (n) { n.size = size(n); });
    return { nodes: nodes, roots: roots, by: by, max: max };
  }
  function words(nick) { var a = String(nick).split(" "); return a.length === 1 ? [nick] : [a[0], a.slice(1).join(" ")]; }
  function wlen(nick) { return Math.max.apply(null, words(nick).map(function (w) { return w.length; })); }

  /* ---------- layout: one row per generation, nothing overlapping ---------- */
  var X0 = 250, X1 = 1568;
  function slotsOf(n) { return n.kids.length === 0 || n.g >= 5 ? (n.g >= 5 ? 1 + n.kids.reduce(function (a, k) { return a + slotsOf(k); }, 0) : 1) : n.kids.reduce(function (a, k) { return a + slotsOf(k); }, 0); }
  function pages(F) {
    var maxW = 6; F.nodes.forEach(function (n) { maxW = Math.max(maxW, wlen(n.n)); });
    var cap = Math.max(6, Math.floor((X1 - X0) / (maxW * 14 * .6 * 1.08 + 8)));
    var comps = F.roots.slice().sort(function (a, b) { return slotsOf(b) - slotsOf(a) || a.i - b.i; }), out = [], cur = null;
    comps.forEach(function (r) {
      var s = slotsOf(r), hide = 0;
      if (s > cap) { // a huge family: fold extra leaf sparks into "+N" chips so nothing ever overlaps
        r = clone(r); var guard = 0;
        while (slotsOf(r) > cap && guard++ < 200) { var best = null; (function walk(n) { var lk = n.kids.filter(function (k) { return !k.kids.length && !k.more; }); if (lk.length >= 2 && (!best || lk.length > best.lk.length)) best = { n: n, lk: lk }; n.kids.forEach(walk); })(r); if (!best) break; var keep = best.n.kids.filter(function (k) { return best.lk.indexOf(k) < 0 || best.lk.indexOf(k) < 0; }); var more = { n: "+" + (best.lk.length - 1) + " more", more: true, kids: [], g: best.n.g + 1, i: best.lk[0].i, p: best.n, size: best.lk.length - 1 }; hide += best.lk.length - 1; best.n.kids = best.n.kids.filter(function (k) { return best.lk.indexOf(k) < 0; }).concat([best.lk[0], more]); }
        if (slotsOf(r) > cap) { // a very long chain: keep the first sparks of the deep part and fold the rest into one chip
          var deep = []; (function walk(n) { if (n.g >= 5) deep.push(n); n.kids.forEach(walk); })(r);
          var shallow = slotsOf(r) - deep.length, keep = Math.max(1, cap - shallow - 1), kept = deep.slice(0, keep), drop = deep.length - kept.length, last = kept[kept.length - 1];
          (function prune(n) { n.kids = n.kids.filter(function (k) { return k.g < 5 || kept.indexOf(k) >= 0; }); n.kids.forEach(prune); })(r);
          if (drop > 0 && last) last.kids.push({ n: "+" + drop + " more", more: true, kids: [], g: last.g + 1, i: last.i, p: last, size: drop });
        }
        s = slotsOf(r);
      }
      if (!cur || cur.slots + s > cap) { cur = { roots: [], slots: 0 }; out.push(cur); }
      cur.roots.push(r); cur.slots += s;
    });
    out.forEach(function (pg, k) { pg.k = k; pg.of = out.length; place(pg); });
    return out;
  }
  function clone(n, p) { var c = { n: n.n, by: n.by, p: p || null, kids: [], g: n.g, i: n.i, size: n.size, more: n.more }; c.kids = n.kids.map(function (k) { return clone(k, c); }); return c; }
  function place(pg) {
    var cnt = 0, list = [];
    function lay(n) {
      list.push(n);
      if (n.kids.length && n.g < 5) { n.kids.forEach(lay); n.u = (n.kids[0].u + n.kids[n.kids.length - 1].u) / 2; }
      else { n.u = cnt++; n.kids.forEach(function (k) { lay(k); }); }
    }
    pg.roots.forEach(lay);
    var minG = 9, maxG = 1; list.forEach(function (n) { minG = Math.min(minG, n.g); maxG = Math.max(maxG, Math.min(n.g, 5)); });
    var rows = maxG, bh = Math.min(170, (566 - 22) / rows), pitch = (X1 - X0) / Math.max(1, cnt);
    var maxWd = 6; list.forEach(function (n) { maxWd = Math.max(maxWd, wlen(n.n)); });
    var fs = Math.max(13, Math.min(.145 * bh, 24, pitch / (maxWd * .6 * 1.08))), ho = Math.min((rows >= 4 ? .4 : .46) * bh, pitch * 1.05, 120);
    list.forEach(function (n) {
      var row = Math.min(n.g, 5) - 1;
      n.x = cnt === 1 ? (X0 + X1) / 2 : X0 + pitch * (n.u + .5);
      n.top = 112 + row * bh + 14; n.base = n.top + ho; n.l1 = n.base + 8 + fs; n.l2 = n.l1 + fs * 1.15; n.bot = (words(n.n).length > 1 ? n.l2 : n.l1) + 5;
    });
    pg.list = list; pg.rows = rows; pg.bh = bh; pg.fs = fs; pg.ho = ho; pg.pitch = pitch; pg.cnt = cnt;
    pg.edges = list.filter(function (n) { return n.p && list.indexOf(n.p) >= 0 && Math.min(n.p.g, 5) !== Math.min(n.g, 5); }).map(function (n) {
      var p = n.p, sx = p.x, sy = p.bot + 3, ex = n.x, ey = n.top - 2, same = Math.min(p.g, 5) === Math.min(n.g, 5), d;
      if (same) { var by = Math.max(p.bot, n.bot) + 12; d = "M" + sx + " " + sy + "C" + sx + " " + by + " " + ex + " " + by + " " + ex + " " + (n.bot); }
      else { var gap = ey - sy; d = "M" + sx.toFixed(1) + " " + sy.toFixed(1) + "C" + sx.toFixed(1) + " " + (sy + gap * .95).toFixed(1) + " " + ex.toFixed(1) + " " + (ey - gap * .95).toFixed(1) + " " + ex.toFixed(1) + " " + ey.toFixed(1); }
      return { from: p, to: n, d: d };
    });
  }

  /* ---------- shared bits for slides ---------- */
  function Slide(svg) {
    var s = { timers: [], raf: [], dead: false, svg: svg };
    s.later = function (f, ms) { var t = setTimeout(function () { if (!s.dead) f(); }, ms); s.timers.push(t); return t; };
    s.loop = function (f) { var on = true; function go(t) { if (s.dead || !on) return; if (f(t) === false) { on = false; return; } requestAnimationFrame(go); } requestAnimationFrame(go); };
    s.stop = function () { s.dead = true; s.timers.forEach(clearTimeout); };
    svg.textContent = ""; svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    return s;
  }
  function head(svg, kicker, title, right) {
    T(svg, 60, 36, kicker.toUpperCase(), 20, GOLDT, { "text-anchor": "start", "letter-spacing": 4 });
    T(svg, 60, 82, title, 46, RED, { "text-anchor": "start", "font-family": SERIF });
    el("line", { x1: 60, y1: 98, x2: 1540, y2: 98, stroke: GOLD, "stroke-width": 3 }, svg);
    if (right) return T(svg, 1540, 88, right, 40, GREEN, { "text-anchor": "end", "font-family": SERIF });
  }
  function label(p, n, fs, big) {
    var w = words(n.n), g = el("g", { opacity: 0 }, p), o = { "paint-order": "stroke", stroke: "#FFFAEE", "stroke-width": Math.max(4, fs * .3), "stroke-linejoin": "round" };
    T(g, n.x, n.l1, w[0], fs, INK, o); if (w[1]) T(g, n.x, n.l2, w[1], fs, INK, o);
    return g;
  }
  function fade(g, delay) { if (still || !g.animate) { g.setAttribute("opacity", 1); return; } g.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: delay || 0, fill: "forwards", easing: "ease-out" }); g.setAttribute("opacity", 1); }
  /* the travelling spark: arcs along the branch with a fading trail; the branch grows behind it */
  function travel(s, layer, path, ms, done) {
    var L = path.getTotalLength();
    if (still) { path.removeAttribute("stroke-dasharray"); done(); return; }
    path.setAttribute("stroke-dasharray", "0 " + (L + 2));
    var trail = [], N = 9, t0 = null, head = el("g", {}, layer), glow = el("circle", { r: 32, fill: "#FFD34D", opacity: .4 }, head), core = el("circle", { r: 12, fill: "#FFF3B0", stroke: "#E9A826", "stroke-width": 4 }, head);
    for (var i = 0; i < N; i++) trail.push(el("circle", { r: 11 - i * .95, fill: "#F2B431", opacity: 0 }, layer));
    layer.appendChild(head);
    function at(k) { var pt = path.getPointAtLength(L * k), pk = path.getPointAtLength(L * Math.min(1, k + .01)), nx = -(pk.y - pt.y), ny = pk.x - pt.x, nl = Math.hypot(nx, ny) || 1, lift = Math.sin(Math.PI * k) * 16; return { x: pt.x + nx / nl * lift, y: pt.y + ny / nl * lift }; }
    s.loop(function (t) {
      if (!t0) t0 = t; var k = Math.min(1, (t - t0) / ms), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2, pt = at(e);
      head.setAttribute("transform", "translate(" + pt.x.toFixed(1) + " " + pt.y.toFixed(1) + ")");
      path.setAttribute("stroke-dasharray", (L * e).toFixed(1) + " " + (L + 2));
      for (var i = 0; i < N; i++) { var q = at(Math.max(0, e - (i + 1) * .032)); trail[i].setAttribute("cx", q.x.toFixed(1)); trail[i].setAttribute("cy", q.y.toFixed(1)); trail[i].setAttribute("opacity", (k < 1 ? (1 - i / N) * .55 : 0).toFixed(2)); }
      if (k >= 1) { head.remove(); trail.forEach(function (c) { c.remove(); }); path.removeAttribute("stroke-dasharray"); done(); return false; }
    });
  }
  function ring(s, layer, x, y, r0, r1, color) {
    if (still) return;
    var c = el("circle", { cx: x, cy: y, r: r0, fill: "none", stroke: color || "#F2B431", "stroke-width": 5, opacity: .9 }, layer);
    if (c.animate) { var a = c.animate([{ r: r0 + "px", opacity: .9, strokeWidth: "6px" }, { r: r1 + "px", opacity: 0, strokeWidth: "1px" }], { duration: 800, easing: "ease-out" }); a.onfinish = function () { c.remove(); }; } else c.remove();
  }
  function place2(g, x, y, sc) { g.setAttribute("transform", "translate(" + x.toFixed(1) + " " + y.toFixed(1) + ") scale(" + sc.toFixed(3) + ")"); }

  /* ---------- slide: the spark family ---------- */
  function family(svg, F, pg, o) {
    var s = Slide(svg), total = F.nodes.length; o = o || {};
    head(svg, "Pass the spark", "Our spark family", "");
    var count = T(svg, 1540, 82, "", 38, GREEN, { "text-anchor": "end", "font-family": SERIF });
    if (pg.of > 1) T(svg, 1540, 36, "PAGE " + (pg.k + 1) + " OF " + pg.of, 20, GOLDT, { "text-anchor": "end", "letter-spacing": 3 });
    var seen = {}; pg.list.forEach(function (n) { seen[Math.min(n.g, 5)] = 1; });
    var lines = el("g", {}, svg), nodes = el("g", {}, svg), fx = el("g", {}, svg);
    Object.keys(seen).forEach(function (g) {
      var y = 112 + (g - 1) * pg.bh;
      el("line", { x1: 238, y1: y + pg.bh - 4, x2: 1560, y2: y + pg.bh - 4, stroke: LINE, "stroke-width": 2, "stroke-dasharray": "4 10" }, svg);
      var mini = el("g", { transform: "translate(112 " + (y + pg.bh * .5) + ") scale(" + Math.min(.62, pg.bh / 230).toFixed(3) + ")" }, svg); A.object(mini, +g, { live: false });
      T(svg, 112, y + pg.bh * .5 + 34, gen(+g).name, 24, GREEN, { "font-family": SERIF });
    });
    var order = pg.list.slice().sort(function (a, b) { return (a.i - b.i) || (a.g - b.g); }), step = still ? 0 : Math.max(110, Math.min(420, 9000 / Math.max(1, order.length))), shown = 0, objs = [];
    function showNode(n) {
      var g = el("g", {}, nodes), lab = label(nodes, n, pg.fs);
      if (n.more) { // a chip standing for a few more sparks on a crowded page
        lab.remove(); g.remove(); var c = el("g", { opacity: 0 }, nodes); el("rect", { x: n.x - 40, y: n.top + pg.ho * .3, width: 80, height: 34, rx: 17, fill: "#FFF3D0", stroke: GOLD, "stroke-width": 2 }, c); T(c, n.x, n.top + pg.ho * .3 + 23, n.n.replace(" more", ""), 18, GOLDT); fade(c, 0); return;
      }
      place2(g, n.x, n.base, pg.ho / 100);
      var ob = A.object(g, Math.min(n.g, 5), { live: !still }); objs.push(ob);
      A.grow(ob, 0); fade(lab, 160);
      ring(s, fx, n.x, n.base - pg.ho * .45, pg.ho * .15, pg.ho * .7);
      shown++; count.textContent = shown + (shown === 1 ? " spark" : " sparks");
    }
    function go(i) {
      if (i >= order.length) return;
      var n = order[i], ed = pg.edges.filter(function (e) { return e.to === n; })[0];
      function after() { showNode(n); }
      if (ed) { var path = el("path", { d: ed.d, fill: "none", stroke: GOLD, "stroke-width": Math.max(3, pg.ho * .05), "stroke-linecap": "round" }, lines); if (still) after(); else travel(s, fx, path, 520, after); }
      else after();
      if (step) s.later(function () { go(i + 1); }, step); else go(i + 1);
    }
    if (still) { order.forEach(function (n, i) { var ed = pg.edges.filter(function (e) { return e.to === n; })[0]; if (ed) el("path", { d: ed.d, fill: "none", stroke: GOLD, "stroke-width": 4, "stroke-linecap": "round" }, lines); }); order.forEach(showNode); }
    else go(0);
    if (total === 1 && !still) T(svg, 800, 632, "Pass your spark on: each phone you light adds a Candle.", 30, MUTED, { "font-weight": 600 });
    s.duration = still ? 9000 : Math.min(26000, 3500 + order.length * step + 2400);
    return s;
  }

  /* ---------- slide: a new generation ---------- */
  var CONF = ["#F2B431", "#B8331C", "#1F4D36", "#2563EB", "#E8892B", "#FFFFFF", "#C8283D"];
  function confetti(s, layer) {
    if (still) return;
    var P = [], seed = 17; function r() { seed = seed * 16807 % 2147483647; return seed / 2147483647; }
    function spawn(kind) {
      var c = { x: 0, y: 0, vx: 0, vy: 0, rot: r() * 360, vr: (r() - .5) * 520, ph: r() * 6.28, fl: 4 + r() * 5, sway: 14 + r() * 30, w: 9 + r() * 9, h: 5 + r() * 6, col: CONF[(r() * CONF.length) | 0], born: 0, shape: r() < .25 ? "c" : "r", base: 0 };
      if (kind === "cannon") { var left = r() < .5; c.x = left ? 20 : W - 20; c.y = H - 30; var a = (left ? -1 : 1) * (.55 + r() * .5); c.vx = Math.sin(a) * (520 + r() * 520) * (left ? -1 : 1) * -1; c.vx = (left ? 1 : -1) * (180 + r() * 520); c.vy = -(620 + r() * 620); }
      else { c.x = r() * W; c.y = -20 - r() * 120; c.vx = (r() - .5) * 60; c.vy = 40 + r() * 80; }
      c.el = el(c.shape === "c" ? "ellipse" : "rect", c.shape === "c" ? { rx: c.w * .45, ry: c.h * .45 } : { x: -c.w / 2, y: -c.h / 2, width: c.w, height: c.h, rx: 1.5 }, layer); c.el.setAttribute("fill", c.col); c.el.setAttribute("opacity", 0);
      P.push(c);
    }
    for (var i = 0; i < 70; i++) spawn("cannon");
    var t0 = null, last = null, drizzle = 0;
    s.loop(function (t) {
      if (!t0) { t0 = t; last = t; } var dt = Math.min(.04, (t - last) / 1000); last = t; var el0 = (t - t0) / 1000;
      if (el0 < 6.5 && P.length < 190 && Math.random() < dt * 28) spawn("drizzle");
      for (var i = P.length - 1; i >= 0; i--) {
        var c = P[i]; c.vy += 780 * dt; var term = 150; c.vx *= (1 - 1.6 * dt); if (c.vy > term) c.vy += (term - c.vy) * Math.min(1, 6 * dt); // air drag: fast burst, then a slow flutter down
        c.x += (c.vx + Math.cos(el0 * 2.2 + c.ph) * c.sway) * dt; c.y += c.vy * dt; c.rot += c.vr * dt;
        var fl = Math.abs(Math.cos(el0 * c.fl + c.ph));
        c.el.setAttribute("transform", "translate(" + c.x.toFixed(1) + " " + c.y.toFixed(1) + ") rotate(" + c.rot.toFixed(0) + ") scale(1 " + (.15 + .85 * fl).toFixed(2) + ")");
        c.el.setAttribute("opacity", c.y > H - 20 && c.vy > 0 ? Math.max(0, 1 - (c.y - (H - 20)) / 40) : 1);
        if (c.y > H + 30) { c.el.remove(); P.splice(i, 1); }
      }
      if (el0 > 7.5 && !P.length) return false;
    });
  }
  function celebrate(svg, F, nick, o) {
    var s = Slide(svg), node = F.by[nick], chain = [], c = node; while (c && chain.length < 3) { chain.unshift(c); c = c.p; }
    var g = Math.min(node.g, 5), nm = gen(g).name;
    var conf = el("g", {}, svg);
    head(svg, "A new generation", "Our first " + nm + "!");
    var xs = chain.length === 3 ? [380, 800, 1220] : chain.length === 2 ? [560, 1040] : [800], layer = el("g", {}, svg), edges = el("g", {}, svg), fx = el("g", {}, svg);
    var objs = [];
    chain.forEach(function (n, i) {
      var last = i === chain.length - 1, sc = last ? 2.0 : 1.8, gg = el("g", { transform: "translate(" + xs[i] + " 470) scale(" + sc + ")" }, layer), ob = A.object(gg, Math.min(n.g, 5), { live: !still });
      if (!still) gg.setAttribute("opacity", 0.0);
      var nmEl = T(layer, xs[i], 530, n.n, 42, INK, { "font-family": SERIF, opacity: still ? 1 : 0 }), gnEl = T(layer, xs[i], 572, gen(Math.min(n.g, 5)).name, 26, GOLDT, { opacity: still ? 1 : 0 });
      objs.push({ g: gg, ob: ob, nm: nmEl, gn: gnEl, last: last, x: xs[i] });
    });
    var cap = T(svg, 800, 636, chain.length === 3 ? node.n + "’s spark has travelled from phone to phone to phone." : chain.length === 2 ? chain[0].n + " passed the spark to " + node.n + "." : node.n + " lit the first spark.", 36, GREEN, { "font-family": SERIF, opacity: still ? 1 : 0 });
    function light(i) {
      var q = objs[i]; q.g.setAttribute("opacity", 1); A.grow(q.ob, 0); fade(q.nm, 150); fade(q.gn, 250); ring(s, fx, q.x, 400, 40, q.last ? 260 : 150, q.last ? "#B8331C" : "#F2B431");
      if (q.last) { confetti(s, conf); fade(cap, 700); }
    }
    function link(i, done) {
      var a = xs[i], b = xs[i + 1], path = el("path", { d: "M" + (a + 80) + " 400Q" + ((a + b) / 2) + " 290 " + (b - 80) + " 400", fill: "none", stroke: GOLD, "stroke-width": 7, "stroke-linecap": "round" }, edges);
      travel(s, fx, path, 900, done);
    }
    if (still) { objs.forEach(function (q, i) { q.g.setAttribute("opacity", 1); if (i) el("path", { d: "M" + (xs[i - 1] + 80) + " 400Q" + ((xs[i - 1] + xs[i]) / 2) + " 290 " + (xs[i] - 80) + " 400", fill: "none", stroke: GOLD, "stroke-width": 7 }, edges); }); cap.setAttribute("opacity", 1); }
    else { s.later(function () { light(0); (function next(i) { if (i >= objs.length) return; s.later(function () { link(i - 1, function () { light(i); next(i + 1); }); }, 500); })(1); }, 500); if (objs.length === 1) s.later(function () { light(0); }, 500); }
    s.duration = still ? 8000 : 11000;
    return s;
  }

  /* ---------- slide: awards ---------- */
  function awards(svg, F, o) {
    var s = Slide(svg), deep = null; F.nodes.forEach(function (n) { if (!deep || n.g > deep.g) deep = n; });
    var chain = [], c = deep; while (c) { chain.unshift(c); c = c.p; }
    var big = F.roots.slice().sort(function (a, b) { return b.size - a.size || a.i - b.i; })[0];
    head(svg, "Spark awards", "Longest chain and biggest family");
    var shown = chain, more = 0; if (chain.length > 12) { shown = chain.slice(0, 5).concat([null]).concat(chain.slice(-6)); more = chain.length - 11; }
    var n = shown.length, px = 1440 / n, fs = Math.max(12, Math.min(24, px / 6.2 / .9)), ho = Math.min(96, px * .9), lay = el("g", {}, svg), fx = el("g", {}, svg);
    T(svg, 60, 168, "Longest chain", 30, GREEN, { "text-anchor": "start", "font-family": SERIF });
    T(svg, 1540, 168, chain.length + " people, one spark", 30, GOLDT, { "text-anchor": "end" });
    var xs = shown.map(function (_, i) { return 80 + px * (i + .5); }), top = 196, base = top + ho, parts = [];
    shown.forEach(function (nn, i) {
      var x = xs[i], gg = el("g", { opacity: .28 }, lay);
      if (!nn) { T(gg, x, base - ho * .3, "· · ·", 40, GOLDT); T(gg, x, base + 8 + fs, "+" + more + " more", fs, MUTED); parts.push({ g: gg, x: x, none: true }); return; }
      var og = el("g", { transform: "translate(" + x + " " + base + ") scale(" + (ho / 100).toFixed(3) + ")" }, gg), ob = A.object(og, Math.min(nn.g, 5), { live: false });
      var w = words(nn.n), o2 = { "paint-order": "stroke", stroke: "#FFFAEE", "stroke-width": 5, "stroke-linejoin": "round" };
      T(gg, x, base + 8 + fs, w[0], fs, INK, o2); if (w[1]) T(gg, x, base + 8 + fs * 2.15, w[1], fs, INK, o2);
      parts.push({ g: gg, ob: ob, x: x, y: base - ho * .45 });
    });
    var segs = []; for (var i = 0; i < parts.length - 1; i++) { var a = parts[i], b = parts[i + 1], y = top + ho * .55; var seg = el("path", { d: "M" + (a.x + ho * .55) + " " + y + "Q" + ((a.x + b.x) / 2) + " " + (y - 26) + " " + (b.x - ho * .55) + " " + y, fill: "none", stroke: RED, "stroke-width": 7, "stroke-linecap": "round", opacity: still ? 1 : .0 }, fx); segs.push(seg); }
    el("line", { x1: 60, y1: 392, x2: 1540, y2: 392, stroke: LINE, "stroke-width": 2, "stroke-dasharray": "4 10" }, svg);
    /* biggest family */
    var by = 424;
    T(svg, 60, by + 6, "Biggest family", 30, GREEN, { "text-anchor": "start", "font-family": SERIF });
    var bg = el("g", { opacity: still ? 1 : 0 }, svg);
    var rg = el("g", { transform: "translate(150 596) scale(1.2)" }, bg), rob = A.object(rg, 1, { live: false });
    T(bg, 150, 628, big.n, 28, INK, { "font-family": SERIF }); T(bg, 150, 654, "lit the first spark", 20, MUTED, { "font-weight": 600 });
    var bigT = T(bg, 330, 520, big.size + (big.size === 1 ? " person" : " people"), 64, RED, { "text-anchor": "start", "font-family": SERIF });
    T(bg, 330, 562, big.n + "’s family", 28, MUTED, { "text-anchor": "start" });
    var cnt = {}; (function walk(nn) { cnt[Math.min(nn.g, 5)] = (cnt[Math.min(nn.g, 5)] || 0) + 1; nn.kids.forEach(walk); })(big);
    var gl = Object.keys(cnt).map(Number).sort(), gx = 820, gstep = Math.min(170, 740 / Math.max(1, gl.length)), grp = [];
    gl.forEach(function (g, i) { var x = gx + gstep * (i + .5), q = el("g", { opacity: still ? 1 : 0 }, svg), og = el("g", { transform: "translate(" + x + " 560) scale(.8)" }, q); A.object(og, g, { live: false }); T(q, x, 604, "× " + cnt[g], 30, RED, { "font-family": SERIF }); T(q, x, 632, gen(g).name, 20, INK, {}); grp.push(q); });
    if (!still) {
      fade(bg, 300); A.grow(rob, 400); (function () { var t0 = null; s.loop(function (t) { if (!t0) t0 = t + 400; var k = Math.max(0, Math.min(1, (t - t0) / 1000)), v = Math.round(big.size * (1 - Math.pow(1 - k, 3))); bigT.textContent = v + (big.size === 1 ? " person" : " people"); if (k >= 1) return false; }); })();
      grp.forEach(function (q, i) { s.later(function () { fade(q, 0); }, 1200 + i * 260); });
      var t = 400; parts.forEach(function (p, i) {
        s.later(function () { fade(p.g, 0); p.g.setAttribute("opacity", 1); if (p.ob) A.grow(p.ob, 0); if (p.y) ring(s, fx, p.x, p.y, 20, 60, RED); }, t);
        if (segs[i]) { var seg = segs[i]; (function (sg, tt) { s.later(function () { sg.setAttribute("opacity", 1); travel(s, fx, sg, 420, function () {}); }, tt + 200); })(seg, t); }
        t += 640;
      });
    } else parts.forEach(function (p) { p.g.setAttribute("opacity", 1); });
    s.duration = still ? 10000 : Math.max(10000, 2500 + parts.length * 640 + 3500);
    return s;
  }

  function me(F, nick) {
    var n = F.by[nick]; if (!n) return null;
    return { gen: Math.min(n.g, 5), name: gen(n.g).name, by: n.p ? n.p.n : "", kids: n.kids.map(function (k) { return { n: k.n, gen: Math.min(k.g, 5) }; }), reach: n.size - 1 };
  }

  window.CKCFamily = { build: build, pages: pages, family: family, celebrate: celebrate, awards: awards, me: me, generation: gen, W: W, H: H, words: words };
})();
