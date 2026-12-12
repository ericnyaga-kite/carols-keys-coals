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
  function hw(y) { return 6 + (y - 40) / 138 * 64; } // half width of the tree at height y
  function tierPath(yt, yb, w, wob) {            // one bough: curved sides, a scalloped, slightly irregular hem
    var d = "M" + CX + " " + yt + " Q" + (CX + w * .42) + " " + (yt + (yb - yt) * .5) + " " + (CX + w) + " " + yb;
    var n = 4 + (w > 40 ? 1 : 0), step = 2 * w / n;
    for (var i = 0; i < n; i++) {
      var x0 = CX + w - i * step, x1 = x0 - step, dip = 5 + ((i + wob) % 3) * 1.6;
      d += " Q" + ((x0 + x1) / 2) + " " + (yb + dip) + " " + x1 + " " + (yb - (i % 2 ? 1.2 : 0));
    }
    return d + " Q" + (CX - w * .42) + " " + (yt + (yb - yt) * .5) + " " + CX + " " + yt + "Z";
  }
  function star(cx, cy, r) { var p = []; for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .44 : r; p.push((cx + Math.cos(a) * rr).toFixed(1) + "," + (cy + Math.sin(a) * rr).toFixed(1)); } return p.join(" "); }
  var TIERS = [[40, 70, 20], [56, 96, 32], [76, 124, 44], [98, 150, 56], [122, 172, 68]];
  var ORN = [[112, 64, "r"], [129, 86, "g"], [104, 98, "w"], [138, 110, "r"], [96, 128, "g"], [122, 134, "b"], [148, 142, "g"], [84, 156, "r"], [110, 162, "w"], [160, 164, "r"], [136, 168, "b"]];
  var ORN_FILL = { r: "#B3262D", g: "#D4A534", b: "#3E6FB8", w: "#F4F1EA" };
  var BULB_ON = ["#FFD24A", "#FF6B5B", "#7CC8FF", "#8EDB7C", "#FFB347"];
  function bulbPts() {
    var pts = [];
    for (var t = 0; t < BULBS; t++) { var y = 54 + t * 9.3, x = CX + Math.sin(t * 1.32 + .4) * hw(y) * .8; pts.push([x, y]); }
    return pts;
  }
  function el(tag, attrs, parent) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
  function draw(svg, id) {
    var defs = el("defs", {}, svg), cp = el("clipPath", { id: id }, defs); el("circle", { cx: CX, cy: GY, r: GR - 1 }, cp);
    var lc = el("clipPath", { id: id + "l" }, defs), lvl = el("path", { d: "", class: "gl-lvl" }, lc); // the green level
    // base: wooden rim, red body with a gold band, a cream plate for the reading
    var base = el("g", { class: "gl-b" }, svg);
    el("ellipse", { cx: CX, cy: 192, rx: 80, ry: 11, fill: "#6B3F22" }, base);
    el("path", { d: "M42 194 H198 L216 244 Q120 252 24 244 Z", fill: "#8A1B1F" }, base);
    el("path", { d: "M37 208 H203", stroke: "#C09A45", "stroke-width": 2.5 }, base);
    el("path", { d: "M29 234 Q120 241 211 234", stroke: "#6E1418", "stroke-width": 2, fill: "none" }, base);
    el("rect", { x: 64, y: 199, width: 112, height: 42, rx: 6, fill: "#FBF4E2", stroke: "#C09A45", "stroke-width": 2 }, base);
    var g = el("g", { "clip-path": "url(#" + id + ")", class: "gl-in" }, svg);
    el("circle", { cx: CX, cy: GY, r: GR, fill: "#EEF4F5", class: "gl-g" }, g);         // inside the glass
    var glow = el("circle", { cx: CX, cy: 112, r: 70, fill: "#FFE8A3", class: "gl-glow" }, g); // warm glow when full
    el("ellipse", { cx: CX, cy: 186, rx: 84, ry: 16, fill: "#FFFFFF", class: "gl-g" }, g); // snow on the ground
    el("ellipse", { cx: CX, cy: 180, rx: 60, ry: 5, fill: "#E3ECEF", class: "gl-g" }, g);
    var sway = el("g", { class: "gl-tree" }, g);
    el("rect", { x: 113, y: 166, width: 14, height: 14, rx: 2, fill: "#7A4E2A" }, sway);  // trunk
    el("path", { d: "M100 176 H140 L135 192 H105 Z", fill: "#8A1B1F" }, sway);           // pot
    el("rect", { x: 98, y: 174, width: 44, height: 5, rx: 2, fill: "#C09A45" }, sway);
    // the tree's own green is the level: a pale outline tree underneath, the green tree on top, cut at the level line
    var pale = el("g", { class: "gl-pale" }, sway), green = el("g", { class: "gl-green", "clip-path": "url(#" + id + "l)" }, sway);
    TIERS.forEach(function (t, i) {
      el("path", { d: tierPath(t[0], t[1], t[2], i), fill: "#EEF0EA", stroke: "#B9C4B6", "stroke-width": 1.4, "stroke-linejoin": "round" }, pale);
      el("path", { d: tierPath(t[0] + 2, t[1] + 2, t[2] + 3, i + 1), fill: "#173F2B" }, green);  // depth
      el("path", { d: tierPath(t[0], t[1], t[2], i), fill: i % 2 ? "#2C6A45" : "#2F7049" }, green);
      el("path", { d: "M" + CX + " " + t[0] + " Q" + (CX - t[2] * .42) + " " + (t[0] + (t[1] - t[0]) * .5) + " " + (CX - t[2]) + " " + t[1], stroke: "#6FA877", "stroke-width": 2, fill: "none", "stroke-linecap": "round" }, green); // light edge
      el("path", { d: "M" + (CX + 3) + " " + (t[0] + 6) + " Q" + (CX + t[2] * .3) + " " + (t[0] + (t[1] - t[0]) * .55) + " " + (CX + t[2] * .55) + " " + (t[1] - 2), stroke: "#225838", "stroke-width": 3, fill: "none", opacity: .6 }, green); // shade
    });
    var line = el("path", { d: "", class: "gl-line", fill: "none", stroke: "#6FA877", "stroke-width": 1.6, "stroke-linecap": "round", "clip-path": "url(#" + id + "t)" }, sway); // the level line, on the tree only
    var tc = el("clipPath", { id: id + "t" }, defs); TIERS.forEach(function (t, i) { el("path", { d: tierPath(t[0], t[1], t[2], i) }, tc); });
    TIERS.forEach(function (t) { // snow resting on the tips
      [[-1, 1], [1, 1], [-.45, .96], [.5, .97]].forEach(function (s, k) { el("ellipse", { cx: CX + s[0] * t[2] * (k < 2 ? .96 : 1), cy: t[1] - 1 + (k < 2 ? 0 : 3), rx: k < 2 ? 5 : 3.6, ry: 2.4, fill: "#FFFFFF" }, sway); });
    });
    ORN.forEach(function (o) {
      el("circle", { cx: o[0], cy: o[1], r: 4.3, fill: ORN_FILL[o[2]], stroke: o[2] === "w" ? "#C9C2B2" : "none", "stroke-width": .8 }, sway);
      el("circle", { cx: o[0] - 1.4, cy: o[1] - 1.5, r: 1.2, fill: "#FFFFFF", opacity: .85 }, sway);
    });
    var pts = bulbPts(), wire = "M" + pts[0][0].toFixed(1) + " " + pts[0][1].toFixed(1);
    for (var i = 1; i < pts.length; i++) wire += " Q" + ((pts[i - 1][0] + pts[i][0]) / 2).toFixed(1) + " " + ((pts[i - 1][1] + pts[i][1]) / 2 + 3.5).toFixed(1) + " " + pts[i][0].toFixed(1) + " " + pts[i][1].toFixed(1);
    el("path", { d: wire, stroke: "#8C7A4E", "stroke-width": 1, fill: "none", opacity: .8 }, sway);
    var bulbs = pts.map(function (p, k) {
      var b = el("g", { class: "gl-bulb", transform: "translate(" + p[0].toFixed(1) + " " + p[1].toFixed(1) + ")" }, sway);
      el("circle", { r: 6, class: "gl-halo", fill: BULB_ON[k % 5] }, b);
      el("ellipse", { rx: 3.1, ry: 4, class: "gl-glass", "data-c": BULB_ON[k % 5], fill: "#D8D2C4", stroke: "#A69C86", "stroke-width": .6 }, b);
      return b;
    });
    var dusk = el("circle", { cx: CX, cy: GY, r: GR, fill: "#22303D", class: "gl-dusk" }, g);   // empty: the tree goes dark
    var halo = el("polygon", { points: star(CX, 34, 19), fill: "#FFE08A", class: "gl-shalo" }, sway);
    var st = el("polygon", { points: star(CX, 34, 11), fill: "#E9B530", stroke: "#B8860B", "stroke-width": 1.2, "stroke-linejoin": "round", class: "gl-star" }, sway);
    var snow = el("g", { class: "gl-snow gl-g" }, g);
    for (var f = 0; f < 16; f++) {
      var fx = 40 + ((f * 53) % 160), fl = el("g", { class: "gl-fl" }, snow);
      el("circle", { cx: fx, cy: GY - 40 + ((f * 37) % 80), r: 1.4 + (f % 3) * .5, fill: "#FFFFFF", stroke: "#B5C7CE", "stroke-width": .5 }, fl);
      fl.style.setProperty("--dl", (-(f * .47) % 7).toFixed(2) + "s"); fl.style.setProperty("--dx", ((f % 2 ? 1 : -1) * (6 + f % 5 * 2)) + "px");
    }
    var ring = el("circle", { cx: CX, cy: GY, r: GR - 2, class: "gl-ring" }, svg);
    var glass = el("g", { class: "gl-g" }, svg);
    el("circle", { cx: CX, cy: GY, r: GR, fill: "none", stroke: "#AFC3CA", "stroke-width": 2.2 }, glass);       // the glass
    el("path", { d: "M52 78 A72 72 0 0 1 96 30", stroke: "#FFFFFF", "stroke-width": 6, fill: "none", "stroke-linecap": "round", opacity: .85 }, glass);
    el("circle", { cx: 106, cy: 25, r: 2.6, fill: "#FFFFFF", opacity: .85 }, glass);
    el("path", { d: "M196 128 A80 80 0 0 1 166 176", stroke: "#FFFFFF", "stroke-width": 2.4, fill: "none", "stroke-linecap": "round", opacity: .7 }, glass);
    return { bulbs: bulbs, glow: glow, dusk: dusk, star: st, halo: halo, snow: snow, ring: ring, lvl: lvl, line: line };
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
  function tick(k) { var a = audio(false); if (!a) return; tone(1568 + k * 40, a.currentTime + .01, .07, .035, "triangle"); }
  function buzz(full) { if (!API.vibrate || !navigator.vibrate) return; try { navigator.vibrate(full ? [30, 40, 30, 40, 120] : [25, 30, 40]); } catch (e) {} }
  var SPK = ["#C09A45", "#E9B530", "#C4161C", "#4E8C5E", "#FFFFFF", "#4A7FD4"];
  function burst(card, full) {
    if (RM.matches || !card) return;
    card.classList.remove("pop1", "pop2"); void card.offsetWidth; card.classList.add(full ? "pop2" : "pop1");
    var n = full ? 26 : 12;
    for (var i = 0; i < n; i++) {
      var e = document.createElement("i"), a = Math.random() * Math.PI * 2, d = (full ? 90 : 60) + Math.random() * (full ? 90 : 50);
      e.className = "spk" + (i % 3 === 0 ? " st" : ""); e.style.background = SPK[i % (full ? 6 : 2)];
      e.style.setProperty("--x", Math.cos(a) * d + "px"); e.style.setProperty("--y", Math.sin(a) * d * .8 - 20 + "px"); e.style.setProperty("--r", (Math.random() * 360 | 0) + "deg"); e.style.setProperty("--d", (full ? 1.1 : .8) + Math.random() * .3 + "s");
      card.appendChild(e); setTimeout(function (x) { return function () { x.remove(); }; }(e), 1600);
    }
    if (full) { var m = document.createElement("div"); m.className = "full-msg"; m.textContent = "Full of spirit!"; card.appendChild(m); setTimeout(function () { m.remove(); }, 1700); }
  }

  /* ---------- one globe ---------- */
  function mount(host, o) {
    o = o || {};
    var lights = o.style === "lights";
    var id = "glclip" + (++seq), svg = el("svg", { viewBox: lights ? "44 18 152 178" : "0 0 240 250", class: "gl-svg", role: "img", "aria-hidden": "true" });
    host.classList.add("globe"); host.classList.toggle("gl-lights", lights); host.insertBefore(svg, host.firstChild);
    var d = draw(svg, id), dd = d, shown = -1, anim = 0, V = 0, timers = [];
    if (lights) { var gi = svg.querySelector(".gl-in"); if (gi) gi.removeAttribute("clip-path"); }
    function bulbsTo(n, flick) {
      d.bulbs.forEach(function (b, k) { var on = k >= BULBS - n, gl = b.lastChild; gl.setAttribute("fill", on ? gl.getAttribute("data-c") : "#D8D2C4"); b.classList.toggle("on", on); b.classList.toggle("flick", on && !!flick); });
      shown = n;
    }
    function state(v) {
      var c = cls(v); host.className = host.className.replace(/\bgl-(full|good|mid|low|empty)\b/g, "").trim() + " gl-" + c;
      bulbsTo(lit(v), v > 0 && v < 25);
    }
    var TOP = 36, BOT = 176; // the tree's green runs from the hem of the lowest bough (0%) to the tip (100%)
    function level(v) {
      var y = BOT - (BOT - TOP) * Math.max(0, Math.min(100, v)) / 100, a = v > 0 && v < 100 ? 2.6 : 0, d = "M20 " + y.toFixed(1), w = "";
      for (var x = 20; x < 220; x += 20) { var q = "Q" + (x + 10) + " " + (y + ((x / 20) % 2 ? a : -a)).toFixed(1) + " " + (x + 20) + " " + y.toFixed(1); d += " " + q; w += " " + q; }
      dd.lvl.setAttribute("d", d + " L220 260 L20 260 Z");
      dd.line.setAttribute("d", v > 0 && v < 100 ? "M20 " + y.toFixed(1) + w : "");
    }
    function read(v) { if (o.pct) o.pct.textContent = Math.round(v) + "%"; if (o.word) o.word.textContent = word(v); level(v); }
    function set(v) { cancelAnimationFrame(anim); timers.forEach(clearTimeout); timers = []; V = Math.max(0, Math.min(100, v)); state(V); read(V); }
    function topUp(was, to, opt) {
      opt = opt || {}; was = Math.max(0, Math.min(100, was)); to = Math.max(0, Math.min(100, to));
      var full = to >= 100, card = opt.card || host;
      set(was);
      var played = opt.quiet ? false : sound(full); if (!opt.quiet) buzz(full);
      if (RM.matches) { set(to); return played; }
      burst(card, full);
      host.classList.remove("gl-shake", "gl-swirl", "gl-flash", "gl-blast"); void host.offsetWidth; host.classList.add("gl-swirl");
      timers.push(setTimeout(function () { host.classList.remove("gl-swirl"); }, 1600));
      var from = lit(was), goal = lit(to);
      for (var k = from; k < goal; k++) (function (k) { timers.push(setTimeout(function () { bulbsTo(k + 1, false); if (played) tick(k); }, 120 + (k - from) * 90)); })(k);
      var t0 = performance.now();
      (function cnt(t) { var p = Math.min(1, (t - t0) / 900), e = 1 - Math.pow(1 - p, 3); V = was + (to - was) * e; read(V); if (p < 1) anim = requestAnimationFrame(cnt); else { V = to; timers.push(setTimeout(function () { state(to); read(to); }, Math.max(0, 120 + (goal - from) * 90 - 900))); } })(t0);
      if (full) { timers.push(setTimeout(function () { host.classList.add("gl-flash", "gl-blast"); }, 120 + (goal - from) * 90)); timers.push(setTimeout(function () { host.classList.remove("gl-flash", "gl-blast"); }, 1900 + (goal - from) * 90)); }
      return played;
    }
    function hide() { host.classList.toggle("gl-paused", !!document.hidden); }
    document.addEventListener("visibilitychange", hide); hide();
    function destroy() { set(V); document.removeEventListener("visibilitychange", hide); svg.remove(); host.className = host.className.replace(/\b(globe|gl-[a-z]+)\b/g, "").trim(); }
    set(o.value || 0);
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
