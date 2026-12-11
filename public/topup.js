/* Share the cheer: the spirit top-up animation (ckc-v28).
   A stream of golden light and stars flows from the giver's meter into the receiver's meter,
   which fills with a shimmer and ends in a soft burst. About 2 s; canvas plus transform/opacity
   only, so nothing on the page moves or re-lays out. Reduced motion: a short fade to the end state.
   CKCTopUp.play({ role: "take"|"give", friend, was, level, friendLevel, done }) */
(function () {
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var busy = null, sprites = null;
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function clamp(v) { return Math.max(0, Math.min(100, Math.round(v || 0))); }
  function ease(t) { return t < 0 ? 0 : t > 1 ? 1 : 1 - Math.pow(1 - t, 3); }
  function makeSprites(dpr) {
    function glow(r, core) {
      var c = document.createElement("canvas"), s = Math.ceil(r * 2 * dpr); c.width = c.height = s;
      var g = c.getContext("2d"), gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      gr.addColorStop(0, core); gr.addColorStop(0.25, "rgba(245,197,66,.95)"); gr.addColorStop(0.6, "rgba(232,170,40,.35)"); gr.addColorStop(1, "rgba(232,170,40,0)");
      g.fillStyle = gr; g.fillRect(0, 0, s, s); return c;
    }
    function star(r) {
      var c = document.createElement("canvas"), s = Math.ceil(r * 2 * dpr); c.width = c.height = s;
      var g = c.getContext("2d"); g.translate(s / 2, s / 2); g.beginPath();
      for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, rr = (i % 2 ? 0.42 : 1) * s / 2; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      g.closePath(); g.fillStyle = "#E9B530"; g.fill(); g.lineWidth = dpr; g.strokeStyle = "#B8860B"; g.stroke(); return c;
    }
    return { dot: glow(9, "#FFF8E1"), big: glow(16, "#FFFDF5"), star: star(7) };
  }
  function build(o) {
    var root = el("div", "topup"); root.setAttribute("aria-hidden", "true");
    var cv = el("canvas", "tu-cv"); root.appendChild(cv);
    var hasMeter = o.level != null;
    var from = el("div", "tu-chip"), fb = el("b", null, o.role === "take" ? o.friend : o.friend);
    from.appendChild(el("span", "tu-who", o.role === "take" ? "From" : "To")); from.appendChild(fb);
    var mini = el("span", "tu-mini"), mf = el("i"); mini.appendChild(mf); if (o.friendLevel != null) from.appendChild(mini);
    var me = el("div", "tu-me"); me.appendChild(el("p", "tu-lab", hasMeter ? "Your Christmas spirit" : "Two cheers for the TV tree"));
    var bar = el("div", "tu-bar"), fill = el("i", "tu-fill"), shine = el("i", "tu-shine"); bar.appendChild(fill); bar.appendChild(shine);
    if (hasMeter) me.appendChild(bar);
    var pct = el("p", "tu-pct", ""); me.appendChild(pct);
    var head = el("p", "tu-head", o.role === "take" ? "You shared the cheer with " + o.friend : o.friend + " scanned your code");
    root.appendChild(head); root.appendChild(from); root.appendChild(me);
    document.body.appendChild(root);
    return { root: root, cv: cv, from: from, mini: mini, mf: mf, me: me, bar: bar, fill: fill, shine: shine, pct: pct, hasMeter: hasMeter };
  }
  function setFill(f, v) { f.style.transform = "scaleX(" + (Math.max(0.001, v / 100)) + ")"; }
  function play(o) {
    if (busy) { busy.finish(); }
    var was = clamp(o.was), level = clamp(o.level), fl = o.friendLevel == null ? null : clamp(o.friendLevel);
    var giving = o.role === "give";
    // the giver's meter visibly dips as it gives, then settles where the server says it is
    var dipTo = giving ? Math.max(0, was - 8) : null;
    var v = build({ role: o.role, friend: o.friend, level: o.level == null ? null : level, friendLevel: fl });
    var pctText = o.level == null ? "+2 cheers" : (giving ? level + "%" : (was >= 99 ? "Full: 100%" : was + "% → " + level + "%"));
    setFill(v.fill, was); if (fl != null) setFill(v.mf, giving ? fl : Math.min(100, fl + 6));
    var ended = false;
    function finish() {
      if (ended) return; ended = true; busy = null;
      if (v.root.parentNode) v.root.parentNode.removeChild(v.root);
      if (o.done) o.done();
    }
    busy = { finish: finish };
    if (reduce) {
      setFill(v.fill, level); if (fl != null) setFill(v.mf, fl); v.pct.textContent = pctText;
      v.root.style.opacity = "0";
      var a = v.root.animate ? v.root.animate([{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], { duration: 1400 }) : null;
      setTimeout(finish, 1400); return;
    }
    var dpr = Math.min(2, window.devicePixelRatio || 1), W = innerWidth, H = innerHeight;
    if (!sprites || sprites.dpr !== dpr) { sprites = makeSprites(dpr); sprites.dpr = dpr; }
    v.cv.width = Math.round(W * dpr); v.cv.height = Math.round(H * dpr);
    var g = v.cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // anchor points, read once before anything moves
    var fr = v.from.getBoundingClientRect(), mr = (v.hasMeter ? v.bar : v.pct).getBoundingClientRect();
    var chipPt = { x: fr.left + fr.width / 2, y: fr.bottom - 6 };
    function tipAt(val) { return v.hasMeter ? { x: mr.left + mr.width * val / 100, y: mr.top + mr.height / 2 } : { x: mr.left + mr.width / 2, y: mr.top + mr.height / 2 }; }
    var N = 46, parts = [], T0 = performance.now(), STREAM = 1150, FLY = 640, BURST = 1500, END = 2150, FADE = 260;
    for (var i = 0; i < N; i++) parts.push({ t0: (i / N) * STREAM * (0.85 + Math.random() * 0.15), d: FLY * (0.85 + Math.random() * 0.3), bow: (Math.random() - 0.5) * 120, w: Math.random() * 6.28, kind: i % 5 === 0 ? "star" : i % 7 === 3 ? "big" : "dot", s: 0.6 + Math.random() * 0.6 });
    var burst = [];
    for (var k = 0; k < 26; k++) { var ang = (k / 26) * 6.28 + Math.random() * 0.2; burst.push({ a: ang, sp: 40 + Math.random() * 70, kind: k % 4 === 0 ? "star" : "dot" }); }
    function draw(sp, x, y, s, al) { var w = sp.width / dpr * s; g.globalAlpha = al; g.drawImage(sp, x - w / 2, y - w / 2, w, w); }
    function frame(now) {
      if (ended) return;
      var t = now - T0; g.clearRect(0, 0, W, H);
      // meter values
      var fillV, giverV;
      if (giving) { // own meter gives into the stream, then settles
        fillV = t < STREAM ? was + (dipTo - was) * ease(t / STREAM) : dipTo + (level - dipTo) * ease((t - STREAM - 250) / 500);
        if (fl != null) setFill(v.mf, Math.min(100, fl + 0) * (t < 300 ? 0.9 + 0.1 * (t / 300) : 1));
      } else {
        fillV = was + (level - was) * ease((t - FLY * 0.8) / (BURST - FLY * 0.8));
        if (fl != null) setFill(v.mf, Math.min(100, fl + 6) - 6 * ease(t / STREAM));
      }
      setFill(v.fill, fillV);
      var pt = o.level == null ? pctText : Math.round(fillV) + "%"; if (pt !== v.last) { v.last = pt; v.pct.textContent = pt; }
      var tip = tipAt(giving ? fillV : fillV);
      var src = giving ? tip : chipPt, dst = giving ? chipPt : tip;
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i], u = (t - p.t0) / p.d; if (u <= 0 || u >= 1.08) continue;
        var e = ease(Math.min(1, u)), mx = (src.x + dst.x) / 2 + p.bow, my = (src.y + dst.y) / 2;
        var x = (1 - e) * (1 - e) * src.x + 2 * (1 - e) * e * mx + e * e * dst.x + Math.sin(p.w + u * 9) * 4 * (1 - e);
        var y = (1 - e) * (1 - e) * src.y + 2 * (1 - e) * e * my + e * e * dst.y;
        var al = u < 0.15 ? u / 0.15 : u > 0.9 ? Math.max(0, (1.08 - u) / 0.18) : 1;
        draw(sprites[p.kind], x, y, p.s * (p.kind === "star" ? 1 + 0.25 * Math.sin(u * 12) : 1), al);
      }
      // shimmer across the receiving meter while it fills
      if (v.hasMeter) { var su = (t - FLY * 0.6) / 900; v.shine.style.opacity = su > 0 && su < 1 ? String(Math.sin(su * Math.PI)) : "0"; v.shine.style.transform = "translateX(" + (-60 + 260 * (su < 0 ? 0 : su > 1 ? 1 : su)) + "%)"; }
      // soft burst where the light lands
      if (t > BURST) {
        var bu = (t - BURST) / (END - BURST), bt = giving ? chipPt : tipAt(level), be = ease(bu);
        draw(sprites.big, bt.x, bt.y, 1 + 2.2 * be, Math.max(0, 0.9 * (1 - bu)));
        for (var k = 0; k < burst.length; k++) { var b = burst[k]; draw(sprites[b.kind], bt.x + Math.cos(b.a) * b.sp * be, bt.y + Math.sin(b.a) * b.sp * be, 0.8, Math.max(0, 1 - bu)); }
        if (v.last !== pctText) { v.last = pctText; v.pct.textContent = pctText; }
      }
      g.globalAlpha = 1;
      if (t > END) v.root.style.opacity = String(Math.max(0, 1 - (t - END) / FADE));
      if (t > END + FADE) { finish(); return; }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  window.CKCTopUp = { play: play, get busy() { return !!busy; } };
})();
