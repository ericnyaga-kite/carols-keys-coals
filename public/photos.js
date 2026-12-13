/* Photos: take or pick a picture, add a Christmas colour and frame on the phone, save it or add it to the gallery.
 * Colour filters are done pixel by pixel (ctx.filter is unreliable on iPhone Safari), so they look the same everywhere.
 * Videos go up as they are, up to 50 MB. */
(function () {
"use strict";
var $ = function (id) { return document.getElementById(id); };
function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
function hostKey() { return ls("ckc-host") || ""; }
function hdr(extra) { var h = extra || {}; if (hostKey()) h["X-Host-Key"] = hostKey(); return h; }
var toastT;
function toast(m) { var t = $("toast"); if (!t) return; t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 3200); }
function msg(id, m, err) { var p = $(id); if (!p) return; p.textContent = m || ""; p.classList.toggle("err", !!err); }
var VIDEO_MAX = 50 * 1024 * 1024, PREVIEW = 900, FINAL = 2048, THUMB = 480;

/* ---------- policy, from the server ---------- */
var POL = { view: "guests", days: 30, mode: "days", uploads: true, host: false };
function keepLine() {
  if (POL.mode === "off") return "Photos stay on your phone. Use Save to my phone to keep them.";
  var who = POL.view === "hosts" ? "the hosts" : "everyone signed in to this page";
  var when = POL.mode === "day" ? "until midnight tonight" : "for " + POL.days + " days";
  return "Photos you add are seen by " + who + " and kept " + when + ", then deleted.";
}

/* ---------- colours: a 3x4 matrix per look, then saturation and contrast ---------- */
var FILTERS = [
  { id: "none", name: "Original" },
  { id: "warm", name: "Warm glow", m: [1.08, 0, 0, 12, 0, 1.02, 0, 5, 0, 0, 0.88, -4], sat: 1.08 },
  { id: "candle", name: "Candlelight", sepia: 0.55, m: [1.06, 0, 0, 10, 0, 1, 0, 2, 0, 0, 0.92, 0] },
  { id: "frost", name: "Frosty", m: [0.92, 0, 0, 6, 0, 1, 0, 10, 0, 0, 1.08, 22], sat: 0.85 },
  { id: "festive", name: "Festive", sat: 1.4, con: 1.08 },
  { id: "noir", name: "Silent night", gray: true, con: 1.15 },
  { id: "cocoa", name: "Cocoa", sepia: 0.4, m: [1.04, 0, 0, 6, 0, 0.97, 0, 0, 0, 0, 0.9, -6], con: 1.06 },
  { id: "snowy", name: "Snowy day", m: [1.04, 0, 0, 20, 0, 1.06, 0, 24, 0, 0, 1.1, 34], sat: 0.78, con: 0.92 },
  { id: "starlight", name: "Starlight", m: [0.84, 0, 0, -8, 0, 0.92, 0, -2, 0, 0, 1.12, 16], sat: 0.9, con: 1.12 },
  { id: "bw", name: "Black and white", gray: true },
  { id: "vintage", name: "Vintage card", sepia: 0.3, m: [0.9, 0, 0, 26, 0, 0.88, 0, 20, 0, 0, 0.8, 16], sat: 0.8, con: 0.9 },
  { id: "golden", name: "Golden hour", m: [1.12, 0, 0, 14, 0, 1.04, 0, 6, 0, 0, 0.8, -12], sat: 1.15 }
];
function applyFilter(ctx, w, h, f) {
  if (!f || f.id === "none") return;
  var d = ctx.getImageData(0, 0, w, h), a = d.data, m = f.m, sat = f.sat || 1, con = f.con || 1, sep = f.sepia || 0;
  for (var i = 0; i < a.length; i += 4) {
    var r = a[i], g = a[i + 1], b = a[i + 2], y;
    if (sep) { var sr = r * 0.393 + g * 0.769 + b * 0.189, sg = r * 0.349 + g * 0.686 + b * 0.168, sb = r * 0.272 + g * 0.534 + b * 0.131; r += (sr - r) * sep; g += (sg - g) * sep; b += (sb - b) * sep; }
    if (m) { var R = r * m[0] + g * m[1] + b * m[2] + m[3], G = r * m[4] + g * m[5] + b * m[6] + m[7], B = r * m[8] + g * m[9] + b * m[10] + m[11]; r = R; g = G; b = B; }
    if (f.gray || sat !== 1) { y = 0.299 * r + 0.587 * g + 0.114 * b; if (f.gray) { r = g = b = y; } else { r = y + (r - y) * sat; g = y + (g - y) * sat; b = y + (b - y) * sat; } }
    if (con !== 1) { r = (r - 128) * con + 128; g = (g - 128) * con + 128; b = (b - 128) * con + 128; }
    a[i] = r; a[i + 1] = g; a[i + 2] = b; /* Uint8ClampedArray clamps */
  }
  ctx.putImageData(d, 0, 0);
}

/* ---------- frames, drawn on top ---------- */
var garland = new Image(); garland.src = "/art/garland-t.png";
var GOLD = "#D4A23A", RED = "#A3242C", GREEN = "#25583C", CREAM = "#FFF8E6";
function rnd(seed) { return function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }
var FRAMES = [
  { id: "none", name: "No frame" },
  { id: "gold", name: "Gold card", draw: function (c, w, h) {
    var u = Math.min(w, h) / 100, strip = 13 * u, top = h - 4 * u - strip;
    c.fillStyle = CREAM; c.fillRect(4 * u, top, w - 8 * u, strip);
    c.strokeStyle = GOLD; c.lineWidth = 2.4 * u; c.strokeRect(1.6 * u, 1.6 * u, w - 3.2 * u, h - 3.2 * u);
    c.lineWidth = 0.8 * u; c.strokeRect(4 * u, 4 * u, w - 8 * u, h - 8 * u);
    c.beginPath(); c.moveTo(4 * u, top); c.lineTo(w - 4 * u, top); c.stroke();
    c.textAlign = "center"; c.textBaseline = "middle";
    c.fillStyle = GREEN; c.font = "italic " + Math.round(4.6 * u) + "px Georgia, 'Times New Roman', serif";
    c.fillText("Carols, Keys & Coals", w / 2, top + strip * 0.36);
    c.fillStyle = RED; c.font = Math.round(2.4 * u) + "px Georgia, serif";
    c.fillText("CHRISTMAS RECITAL \u00B7 12 DECEMBER 2026", w / 2, top + strip * 0.76);
  } },
  { id: "holly", name: "Holly garland", draw: function (c, w, h) {
    if (!garland.complete || !garland.naturalWidth) return;
    var gh = w * garland.naturalHeight / garland.naturalWidth;
    c.drawImage(garland, 0, -gh * 0.12, w, gh);
    c.save(); c.translate(w, h); c.rotate(Math.PI); c.drawImage(garland, 0, -gh * 0.12, w, gh); c.restore();
  } },
  { id: "snow", name: "Snowfall", draw: function (c, w, h) {
    var u = Math.min(w, h) / 100, r = rnd(42), i;
    for (i = 0; i < 160; i++) {
      var x = r() * w, y = r() * h, s = (0.3 + r() * 1.1) * u;
      c.globalAlpha = 0.55 + r() * 0.4; c.fillStyle = "#fff"; c.beginPath(); c.arc(x, y, s, 0, 7); c.fill();
    }
    c.globalAlpha = 1; c.fillStyle = "#fff"; c.beginPath(); c.moveTo(0, h);
    for (i = 0; i <= 10; i++) c.quadraticCurveTo(w * (i - 0.5) / 10, h - (6 + r() * 6) * u, w * i / 10, h - (4 + r() * 3) * u);
    c.lineTo(w, h); c.closePath(); c.fill();
  } },
  { id: "lights", name: "Fairy lights", draw: function (c, w, h) {
    var u = Math.min(w, h) / 100, cols = [RED, GOLD, "#3C8D5A", "#4A7FD4", "#F2E6C9"], n = Math.max(8, Math.round(w / (9 * u)));
    function wire(y0, sag, flip) {
      c.strokeStyle = "#1d2a20"; c.lineWidth = 0.6 * u; c.beginPath();
      for (var k = 0; k <= 40; k++) { var t = k / 40, x = t * w, y = y0 + (flip ? -1 : 1) * Math.sin(t * Math.PI * 3) * sag; if (k) c.lineTo(x, y); else c.moveTo(x, y); }
      c.stroke();
      for (var j = 0; j < n; j++) {
        var tt = (j + 0.5) / n, bx = tt * w, by = y0 + (flip ? -1 : 1) * Math.sin(tt * Math.PI * 3) * sag + (flip ? -2.4 : 2.4) * u, col = cols[j % cols.length];
        var g = c.createRadialGradient(bx, by, 0, bx, by, 5 * u); g.addColorStop(0, col); g.addColorStop(1, "rgba(255,255,255,0)");
        c.globalAlpha = 0.5; c.fillStyle = g; c.beginPath(); c.arc(bx, by, 5 * u, 0, 7); c.fill();
        c.globalAlpha = 1; c.fillStyle = col; c.beginPath(); c.ellipse(bx, by, 1.2 * u, 1.8 * u, 0, 0, 7); c.fill();
      }
    }
    wire(3 * u, 2.5 * u, false); wire(h - 3 * u, 2.5 * u, true);
  } },
  { id: "candy", name: "Candy cane", draw: function (c, w, h) {
    var u = Math.min(w, h) / 100, b = 4.5 * u, step = 5 * u, k;
    c.save(); c.beginPath(); c.rect(0, 0, w, h); c.rect(b, b, w - 2 * b, h - 2 * b); c.clip("evenodd");
    c.fillStyle = "#FFFDF7"; c.fillRect(0, 0, w, h);
    c.strokeStyle = RED; c.lineWidth = step * 0.5;
    for (k = -h; k < w + h; k += step) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k + h, h); c.stroke(); }
    c.restore();
    c.strokeStyle = "#7A1A20"; c.lineWidth = 0.5 * u; c.strokeRect(b, b, w - 2 * b, h - 2 * b);
  } },
  { id: "wreath", name: "Wreath corners", draw: function (c, w, h) {
    var u = Math.min(w, h) / 100, R = 15 * u;
    function leaf(x, y, a, s, col) { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; c.beginPath(); c.ellipse(0, 0, 3.6 * s, 1.5 * s, 0, 0, 7); c.fill(); c.strokeStyle = "rgba(0,0,0,.25)"; c.lineWidth = 0.25 * s; c.beginPath(); c.moveTo(-3 * s, 0); c.lineTo(3 * s, 0); c.stroke(); c.restore(); }
    function corner(cx, cy, a0) {
      var r = rnd(7), i, t, a, x, y;
      for (i = 0; i < 16; i++) { t = i / 15; a = a0 + t * Math.PI / 2; x = cx + Math.cos(a) * R; y = cy + Math.sin(a) * R; leaf(x, y, a + Math.PI / 2 + (r() - 0.5), u, i % 3 ? GREEN : "#3C7A4E"); leaf(x, y, a - 0.6 + (r() - 0.5), u * 0.85, "#2F6B45"); }
      for (i = 0; i < 6; i++) { t = (i + 0.5) / 6; a = a0 + t * Math.PI / 2; x = cx + Math.cos(a) * (R + (r() - 0.5) * 3 * u); y = cy + Math.sin(a) * (R + (r() - 0.5) * 3 * u); c.fillStyle = RED; c.beginPath(); c.arc(x, y, 1.3 * u, 0, 7); c.fill(); c.fillStyle = "rgba(255,255,255,.7)"; c.beginPath(); c.arc(x - 0.4 * u, y - 0.4 * u, 0.4 * u, 0, 7); c.fill(); }
      a = a0 + Math.PI / 4; x = cx + Math.cos(a) * R; y = cy + Math.sin(a) * R;
      c.fillStyle = RED; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 4 * u, y - 2.6 * u); c.lineTo(x - 4 * u, y + 2.6 * u); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + 4 * u, y - 2.6 * u); c.lineTo(x + 4 * u, y + 2.6 * u); c.closePath(); c.fill();
      c.fillStyle = "#7A1A20"; c.beginPath(); c.arc(x, y, 1.1 * u, 0, 7); c.fill();
    }
    corner(0, 0, 0); corner(w, 0, Math.PI / 2); corner(w, h, Math.PI); corner(0, h, -Math.PI / 2);
  } },
  { id: "ornaments", name: "Ornament strip", draw: function (c, w, h) {
    var u = Math.min(w, h) / 100, cols = [RED, GOLD, GREEN, "#4A7FD4", RED, "#B8B8C8"], n = Math.max(5, Math.round(w / (14 * u))), r = rnd(11), j;
    c.fillStyle = GREEN; c.fillRect(0, 0, w, 2.2 * u); c.fillStyle = GOLD; c.fillRect(0, 2.2 * u, w, 0.6 * u);
    for (j = 0; j < n; j++) {
      var x = (j + 0.5) * w / n, len = (5 + r() * 9) * u, rad = (3.4 + r() * 1.6) * u, y = 2.8 * u + len + rad, col = cols[j % cols.length];
      c.strokeStyle = "#5A4A32"; c.lineWidth = 0.3 * u; c.beginPath(); c.moveTo(x, 2.8 * u); c.lineTo(x, y - rad); c.stroke();
      c.fillStyle = "#C9B27A"; c.fillRect(x - 1 * u, y - rad - 1.2 * u, 2 * u, 1.6 * u);
      c.fillStyle = col; c.beginPath(); c.arc(x, y, rad, 0, 7); c.fill();
      c.strokeStyle = "rgba(255,255,255,.5)"; c.lineWidth = 0.4 * u; c.beginPath(); c.ellipse(x, y, rad, rad * 0.32, 0, 0, 7); c.stroke();
      c.fillStyle = "rgba(255,255,255,.75)"; c.beginPath(); c.arc(x - rad * 0.38, y - rad * 0.4, rad * 0.2, 0, 7); c.fill();
    }
  } },
  { id: "polaroid", name: "Polaroid", draw: function (c, w, h) {
    var u = Math.min(w, h) / 100, side = 5 * u, bottom = 17 * u;
    c.save(); c.beginPath(); c.rect(0, 0, w, h); c.rect(side, side, w - 2 * side, h - side - bottom); c.clip("evenodd");
    c.fillStyle = "#FCFAF4"; c.fillRect(0, 0, w, h); c.restore();
    c.strokeStyle = "rgba(0,0,0,.18)"; c.lineWidth = 0.3 * u; c.strokeRect(side, side, w - 2 * side, h - side - bottom);
    c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#2B2118";
    c.font = "italic " + Math.round(5.4 * u) + "px Georgia, 'Times New Roman', serif";
    c.fillText("Carols, Keys & Coals 2026", w / 2, h - bottom / 2, w - 4 * side);
  } },
  { id: "ribbon", name: "Gift ribbon", draw: function (c, w, h) {
    var u = Math.min(w, h) / 100, x = w - 13 * u, y = 13 * u, rw = 5 * u;
    c.fillStyle = RED; c.fillRect(x - rw / 2, 0, rw, h); c.fillRect(0, y - rw / 2, w, rw);
    c.fillStyle = GOLD; c.fillRect(x - rw / 2, 0, 0.5 * u, h); c.fillRect(x + rw / 2 - 0.5 * u, 0, 0.5 * u, h); c.fillRect(0, y - rw / 2, w, 0.5 * u); c.fillRect(0, y + rw / 2 - 0.5 * u, w, 0.5 * u);
    function loop(a) { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = RED; c.beginPath(); c.ellipse(-6 * u, 0, 6.5 * u, 3.6 * u, 0, 0, 7); c.fill(); c.strokeStyle = "#7A1A20"; c.lineWidth = 0.5 * u; c.stroke(); c.restore(); }
    function tail(a) { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = "#8E1E25"; c.beginPath(); c.moveTo(0, -1.4 * u); c.lineTo(12 * u, -2.4 * u); c.lineTo(10 * u, 0); c.lineTo(12 * u, 2.4 * u); c.lineTo(0, 1.4 * u); c.closePath(); c.fill(); c.restore(); }
    tail(2.1); tail(1.1); loop(-0.35); loop(Math.PI + 0.35);
    c.fillStyle = "#7A1A20"; c.beginPath(); c.arc(x, y, 2.3 * u, 0, 7); c.fill();
  } }
];

/* ---------- props: tap to add, drag, pinch to size and turn; drawn on the phone and baked into the saved photo ----------
 * Each prop draws itself in a box from -50 to 50, scaled to its size. Nothing is detected or stored. */
var PROPS = [
  { id: "hat", name: "Santa hat", s: 0.4, x: 0.5, y: 0.22, draw: function (c) {
    c.fillStyle = RED; c.beginPath(); c.moveTo(-44, 26); c.quadraticCurveTo(-30, -30, 18, -40); c.quadraticCurveTo(40, -42, 40, -18); c.quadraticCurveTo(30, -26, 22, -22); c.quadraticCurveTo(38, 0, 44, 26); c.closePath(); c.fill();
    c.fillStyle = "rgba(0,0,0,.12)"; c.beginPath(); c.moveTo(10, 24); c.quadraticCurveTo(30, 0, 22, -22); c.quadraticCurveTo(38, 0, 44, 26); c.closePath(); c.fill();
    c.fillStyle = "#FFFDF7"; puff(-48, 18, 96, 18); c.beginPath(); c.arc(40, -18, 9, 0, 7); c.fill();
    function puff(x, y, w, h) { for (var i = 0; i <= 8; i++) { c.beginPath(); c.arc(x + w * i / 8, y + h / 2, h * 0.62, 0, 7); c.fill(); } c.fillRect(x, y, w, h); }
  } },
  { id: "antlers", name: "Reindeer antlers", s: 0.55, x: 0.5, y: 0.2, draw: function (c) {
    c.strokeStyle = "#7A4E2A"; c.lineCap = "round"; c.lineJoin = "round"; c.lineWidth = 6;
    [-1, 1].forEach(function (d) {
      c.beginPath(); c.moveTo(18 * d, 40); c.quadraticCurveTo(26 * d, 10, 22 * d, -18); c.quadraticCurveTo(20 * d, -34, 30 * d, -46); c.stroke();
      c.beginPath(); c.moveTo(23 * d, 4); c.quadraticCurveTo(38 * d, -2, 44 * d, -18); c.stroke();
      c.beginPath(); c.moveTo(22 * d, -20); c.quadraticCurveTo(10 * d, -30, 8 * d, -42); c.stroke();
      c.beginPath(); c.moveTo(38 * d, -8); c.lineTo(46 * d, -2); c.stroke();
    });
    c.strokeStyle = GREEN; c.lineWidth = 5; c.beginPath(); c.moveTo(-26, 44); c.quadraticCurveTo(0, 30, 26, 44); c.stroke();
  } },
  { id: "beard", name: "Snowy beard", s: 0.42, x: 0.5, y: 0.62, draw: function (c) {
    c.fillStyle = "#FBFBF6"; var i, a;
    for (i = 0; i <= 14; i++) { a = Math.PI * i / 14; c.beginPath(); c.arc(Math.cos(a) * 36, -8 + Math.sin(a) * 40, 13, 0, 7); c.fill(); }
    c.beginPath(); c.moveTo(-46, -10); c.lineTo(46, -10); c.lineTo(36, 26); c.lineTo(0, 44); c.lineTo(-36, 26); c.closePath(); c.fill();
    c.fillStyle = "#F0EFE8"; c.beginPath(); c.ellipse(-14, -16, 18, 9, -0.25, 0, 7); c.fill(); c.beginPath(); c.ellipse(14, -16, 18, 9, 0.25, 0, 7); c.fill();
    c.fillStyle = "#8E1E25"; c.beginPath(); c.ellipse(0, -2, 9, 5, 0, 0, 7); c.fill();
    c.strokeStyle = "rgba(0,0,0,.12)"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-20, 10); c.quadraticCurveTo(-16, 24, -10, 34); c.moveTo(20, 10); c.quadraticCurveTo(16, 24, 10, 34); c.stroke();
  } },
  { id: "nose", name: "Red nose", s: 0.1, x: 0.5, y: 0.52, draw: function (c) {
    c.fillStyle = "#C4161C"; c.beginPath(); c.arc(0, 0, 46, 0, 7); c.fill();
    c.fillStyle = "rgba(255,255,255,.75)"; c.beginPath(); c.ellipse(-15, -17, 13, 9, -0.6, 0, 7); c.fill();
  } },
  { id: "glasses", name: "Star glasses", s: 0.4, x: 0.5, y: 0.46, draw: function (c) {
    function star(cx, r) { c.beginPath(); for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.48 : r; c.lineTo(cx + Math.cos(a) * rr, Math.sin(a) * rr); } c.closePath(); }
    c.fillStyle = GOLD; star(-25, 24); c.fill(); star(25, 24); c.fill();
    c.fillStyle = "rgba(43,33,24,.82)"; star(-25, 15); c.fill(); star(25, 15); c.fill();
    c.strokeStyle = GOLD; c.lineWidth = 4; c.beginPath(); c.moveTo(-8, -3); c.quadraticCurveTo(0, -8, 8, -3); c.moveTo(-48, -6); c.lineTo(-50, -10); c.moveTo(48, -6); c.lineTo(50, -10); c.stroke();
  } },
  { id: "crown", name: "Bauble crown", s: 0.38, x: 0.5, y: 0.2, draw: function (c) {
    var cols = [RED, "#4A7FD4", GOLD, GREEN, RED], i;
    c.fillStyle = GOLD; c.beginPath(); c.moveTo(-44, 36); c.lineTo(-44, 6); c.lineTo(-22, 22); c.lineTo(0, 0); c.lineTo(22, 22); c.lineTo(44, 6); c.lineTo(44, 36); c.closePath(); c.fill();
    c.fillStyle = "#B8862A"; c.fillRect(-44, 28, 88, 8);
    for (i = 0; i < 5; i++) { var x = -40 + i * 20, y = i % 2 ? -6 : -14; if (i === 2) y = -24;
      c.fillStyle = "#C9B27A"; c.fillRect(x - 3, y + 6, 6, 5); c.fillStyle = cols[i]; c.beginPath(); c.arc(x, y + 17, 9, 0, 7); c.fill();
      c.fillStyle = "rgba(255,255,255,.7)"; c.beginPath(); c.arc(x - 3, y + 14, 2.6, 0, 7); c.fill(); }
  } },
  { id: "mistletoe", name: "Mistletoe", s: 0.3, x: 0.78, y: 0.12, draw: function (c) {
    c.strokeStyle = RED; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -50); c.lineTo(0, -14); c.stroke();
    c.fillStyle = RED; c.beginPath(); c.moveTo(0, -14); c.lineTo(-14, -24); c.lineTo(-14, -6); c.closePath(); c.fill(); c.beginPath(); c.moveTo(0, -14); c.lineTo(14, -24); c.lineTo(14, -6); c.closePath(); c.fill();
    [[-0.5, "#3C7A4E"], [0.5, "#3C7A4E"], [-1.1, GREEN], [1.1, GREEN], [-0.15, "#4E8C5E"], [0.15, "#4E8C5E"]].forEach(function (l) { c.save(); c.translate(0, -8); c.rotate(l[0] + Math.PI / 2); c.fillStyle = l[1]; c.beginPath(); c.ellipse(24, 0, 24, 8, 0, 0, 7); c.fill(); c.restore(); });
    c.fillStyle = "#FBFBF0"; [[-6, 4], [5, 6], [0, 13], [-11, 12], [10, 14]].forEach(function (b) { c.beginPath(); c.arc(b[0], b[1], 5, 0, 7); c.fill(); });
  } },
  { id: "snow", name: "Snowflakes", s: 0.6, x: 0.5, y: 0.3, draw: function (c) {
    c.strokeStyle = "#FFFFFF"; c.lineCap = "round";
    [[-34, -30, 12], [20, -38, 9], [38, 4, 13], [-12, 10, 8], [-40, 32, 10], [18, 36, 11]].forEach(function (f) {
      c.lineWidth = f[2] / 4; c.save(); c.translate(f[0], f[1]);
      for (var k = 0; k < 6; k++) { c.rotate(Math.PI / 3); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -f[2]); c.moveTo(0, -f[2] * 0.55); c.lineTo(f[2] * 0.3, -f[2] * 0.8); c.moveTo(0, -f[2] * 0.55); c.lineTo(-f[2] * 0.3, -f[2] * 0.8); c.stroke(); }
      c.restore();
    });
  } }
];
var placed = [], sel = -1;
function drawProps(c, w, h, guide) {
  var m = Math.min(w, h);
  placed.forEach(function (q, i) {
    var k = q.s * m / 10000; /* s is the width as a share of the short side; the drawing is 100 units wide */ c.save(); c.translate(q.x * w, q.y * h); c.rotate(q.r); c.scale(k, k);
    c.lineWidth = 1; c.globalAlpha = 1; q.p.draw(c); c.restore();
    if (guide && i === sel) { c.save(); c.strokeStyle = "#FFF6DC"; c.lineWidth = Math.max(2, m / 300); c.setLineDash([m / 60, m / 90]); c.beginPath(); c.arc(q.x * w, q.y * h, q.s * m / 100 * 0.56, 0, 7); c.stroke(); c.restore(); }
  });
}

/* ---------- the editor ---------- */
var queue = [], cur = null, look = { f: FILTERS[0], fr: FRAMES[0] }, lastFocus = null;
function chips(box, list, key) {
  box.textContent = "";
  list.forEach(function (it) {
    var b = el("button", "chip", it.name); b.type = "button"; b.setAttribute("aria-pressed", String(look[key] === it));
    b.addEventListener("click", function () { look[key] = it; [].forEach.call(box.children, function (x) { x.setAttribute("aria-pressed", String(x === b)); }); draw(); });
    box.appendChild(b);
  });
}
function render(cv, img, maxSide, f, fr, props) {
  var s = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  var w = Math.max(1, Math.round(img.naturalWidth * s)), h = Math.max(1, Math.round(img.naturalHeight * s));
  cv.width = w; cv.height = h;
  var c = cv.getContext("2d");
  c.drawImage(img, 0, 0, w, h);
  try { applyFilter(c, w, h, f); } catch (e) {}
  if (props) drawProps(c, w, h, false);
  if (fr && fr.draw) fr.draw(c, w, h);
  return cv;
}
/* the preview keeps the coloured picture, so changing frame (or moving a prop) never re-colours it */
var base = { cv: null, img: null, f: null };
/* the props tray and the gestures on the preview */
function propTray() {
  var box = $("phProps"); box.textContent = "";
  PROPS.forEach(function (pr) {
    var b = el("button", "chip propchip"); b.type = "button"; b.setAttribute("aria-label", "Add " + pr.name); b.dataset.prop = pr.id;
    var ic = el("canvas"); ic.width = 56; ic.height = 56; ic.setAttribute("aria-hidden", "true");
    var x = ic.getContext("2d"); x.fillStyle = pr.id === "snow" ? "#9DB6CF" : "#F1E7D0"; x.fillRect(0, 0, 56, 56); x.translate(28, 28); x.scale(0.5, 0.5); pr.draw(x);
    b.appendChild(ic); b.appendChild(el("span", null, pr.name));
    b.addEventListener("click", function () { addProp(pr); });
    box.appendChild(b);
  });
  var clr = el("button", "chip", "Clear"); clr.type = "button"; clr.id = "phPropClr"; clr.hidden = true;
  clr.addEventListener("click", function () { placed = []; sel = -1; propState(); draw(); });
  box.appendChild(clr);
}
function propState() { var c = $("phPropClr"); if (c) c.hidden = !placed.length; $("phCv").classList.toggle("hasprops", placed.length > 0); }
function addProp(pr) {
  if (placed.length >= 12) { msg("phEdMsg", "That’s plenty of props for one photo. Tap Clear to start again."); return; }
  var n = placed.filter(function (q) { return q.p === pr; }).length; // a second one sits a little to the side
  placed.push({ p: pr, x: Math.min(0.9, pr.x + n * 0.12), y: pr.y, s: pr.s * 100, r: 0 }); sel = placed.length - 1;
  msg("phEdMsg", "Drag it into place. Pinch to change its size or turn it."); propState(); draw();
}
/* short phones show one row at a time: Colour, Frame or Props */
function phTab(g) { [].forEach.call(document.querySelectorAll("#phTabs button"), function (b) { b.setAttribute("aria-pressed", String(b.dataset.g === g)); }); [].forEach.call(document.querySelectorAll("#phLooks .phgrp"), function (d) { d.classList.toggle("on", d.dataset.g === g); }); }
[].forEach.call(document.querySelectorAll("#phTabs button"), function (b) { b.addEventListener("click", function () { phTab(b.dataset.g); }); });
(function gestures() {
  var cv = $("phCv"), pts = {}, start = null, raf = 0;
  function at(e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; }
  function hit(p) { // topmost prop under the finger, in picture units
    var w = cv.width, h = cv.height, m = Math.min(w, h);
    for (var i = placed.length - 1; i >= 0; i--) { var q = placed[i], dx = (p.x - q.x) * w, dy = (p.y - q.y) * h; if (Math.sqrt(dx * dx + dy * dy) <= Math.max(q.s * m / 100 * 0.5, m * 0.07)) return i; }
    return -1;
  }
  function later() { if (!raf) raf = requestAnimationFrame(function () { raf = 0; draw(); }); }
  function two() { var k = Object.keys(pts); if (k.length < 2) return null; var a = pts[k[0]], b = pts[k[1]], w = cv.width, h = cv.height; return { d: Math.hypot((a.x - b.x) * w, (a.y - b.y) * h), a: Math.atan2((b.y - a.y) * h, (b.x - a.x) * w) }; }
  cv.addEventListener("pointerdown", function (e) {
    if (!cur || !cur.img) return;
    if (e.isPrimary) pts = {}; // a first finger: nothing else is down, whatever was missed before
    var p = at(e); pts[e.pointerId] = p; try { cv.setPointerCapture(e.pointerId); } catch (x) {}
    var g = two();
    if (g && sel >= 0) { start = { g: g, s: placed[sel].s, r: placed[sel].r }; return; }
    if (!placed.length) return;
    var i = hit(p);
    if (i >= 0) { sel = i; placed.push(placed.splice(i, 1)[0]); sel = placed.length - 1; start = { dx: p.x - placed[sel].x, dy: p.y - placed[sel].y }; }
    else if (sel >= 0) { placed[sel].x = p.x; placed[sel].y = p.y; start = { dx: 0, dy: 0 }; } // tap an empty spot: the chosen prop goes there
    later();
  });
  cv.addEventListener("pointermove", function (e) {
    if (!pts[e.pointerId] || sel < 0 || !start) return;
    pts[e.pointerId] = at(e); var q = placed[sel], g = two();
    if (g && start.g) { q.s = Math.max(4, Math.min(160, start.s * g.d / Math.max(1, start.g.d))); q.r = start.r + g.a - start.g.a; }
    else if (!g && start.dx != null) { q.x = Math.max(0, Math.min(1, pts[e.pointerId].x - start.dx)); q.y = Math.max(0, Math.min(1, pts[e.pointerId].y - start.dy)); }
    later();
  });
  function up(e) { delete pts[e.pointerId]; var k = Object.keys(pts); if (k.length === 1 && sel >= 0) { var p = pts[k[0]]; start = { dx: p.x - placed[sel].x, dy: p.y - placed[sel].y }; } else if (!k.length) start = null; }
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
})();
function draw() {
  if (!cur || !cur.img) return;
  if (base.img !== cur.img || base.f !== look.f) { base.cv = render(base.cv || document.createElement("canvas"), cur.img, PREVIEW, look.f, null); base.img = cur.img; base.f = look.f; }
  var cv = $("phCv"), w = base.cv.width, h = base.cv.height;
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  var c = cv.getContext("2d"); c.drawImage(base.cv, 0, 0);
  drawProps(c, w, h, true);
  if (look.fr && look.fr.draw) look.fr.draw(c, w, h);
}
function loadImg(file) {
  return new Promise(function (res, rej) {
    var u = URL.createObjectURL(file), im = new Image();
    im.onload = function () { res({ img: im, url: u }); };
    im.onerror = function () { URL.revokeObjectURL(u); rej(new Error("decode")); };
    im.src = u;
  });
}
function openEditor(files) {
  queue = [].slice.call(files || []); if (!queue.length) return;
  lastFocus = document.activeElement;
  $("phEd").hidden = false; document.body.classList.add("phopen");
  next();
}
function closeEditor() {
  if (cur && cur.url) URL.revokeObjectURL(cur.url);
  base.img = null; base.f = null;
  cur = null; queue = []; $("phEd").hidden = true; document.body.classList.remove("phopen");
  var v = $("phVid"); v.pause(); v.removeAttribute("src"); v.load();
  if (lastFocus && lastFocus.focus) lastFocus.focus();
}
function next() {
  if (cur && cur.url) URL.revokeObjectURL(cur.url);
  cur = null; msg("phEdMsg", "");
  var file = queue.shift();
  if (!file) { closeEditor(); return; }
  var left = queue.length;
  $("phEdN").textContent = left ? left + " more after this" : "";
  $("phSkip").textContent = left ? "Skip this one" : "Cancel";
  var video = /^video\//.test(file.type);
  cur = { file: file, video: video };
  $("phEdT").textContent = video ? "Your video" : "Your photo";
  $("phLooks").hidden = video; $("phCv").hidden = video; $("phVid").hidden = !video;
  $("phUp").hidden = !POL.uploads; $("phSave").disabled = false; $("phUp").disabled = false;
  if (video) {
    cur.url = URL.createObjectURL(file); $("phVid").src = cur.url;
    if (file.size > VIDEO_MAX) { $("phUp").disabled = true; msg("phEdMsg", "This video is " + Math.round(file.size / 1048576) + " MB. The gallery takes up to 50 MB, so trim it shorter first.", true); }
    else msg("phEdMsg", "Videos are added as they are, with no colour or frame.");
    $("phSave").hidden = true; $("phEdX").focus(); return;
  }
  $("phSave").hidden = false;
  loadImg(file).then(function (r) {
    if (!cur || cur.file !== file) { URL.revokeObjectURL(r.url); return; }
    cur.img = r.img; cur.url = r.url;
    look = { f: FILTERS[0], fr: FRAMES[0] };
    chips($("phFilters"), FILTERS, "f"); chips($("phFrames"), FRAMES, "fr");
    placed = []; sel = -1; propTray(); propState(); phTab("f");
    draw(); $("phEdX").focus();
  }, function () {
    cur.raw = true; $("phLooks").hidden = true; $("phSave").hidden = true;
    msg("phEdMsg", "This phone can’t show this picture here, so no colour or frame. You can still add it to the gallery as it is.");
  });
}
function finalBlob() {
  return new Promise(function (res, rej) {
    var cv = render(document.createElement("canvas"), cur.img, FINAL, look.f, look.fr, true);
    if (cv.toBlob) cv.toBlob(function (b) { b ? res(b) : rej(new Error("blob")); }, "image/jpeg", 0.9); else rej(new Error("blob"));
  });
}
function thumbBlob(src) {
  return new Promise(function (res) {
    try {
      var w = src.videoWidth || src.naturalWidth || src.width, h = src.videoHeight || src.naturalHeight || src.height;
      if (!w || !h) return res(null);
      var s = Math.min(1, THUMB / Math.max(w, h)), cv = document.createElement("canvas");
      cv.width = Math.round(w * s); cv.height = Math.round(h * s); cv.getContext("2d").drawImage(src, 0, 0, cv.width, cv.height);
      cv.toBlob(function (b) { res(b); }, "image/jpeg", 0.8);
    } catch (e) { res(null); }
  });
}
function fname() { var d = new Date(); return "carols-" + d.getHours() + "-" + String(d.getMinutes()).padStart(2, "0") + "-" + String(d.getSeconds()).padStart(2, "0") + ".jpg"; }
function saveBlob(blob, name) {
  var f; try { f = new File([blob], name, { type: blob.type }); } catch (e) { f = null; }
  if (f && navigator.canShare && navigator.canShare({ files: [f] })) {
    return navigator.share({ files: [f] }).then(function () { return true; }, function (e) { if (e && e.name === "AbortError") return false; return dl(); });
  }
  return Promise.resolve(dl());
  function dl() { var u = URL.createObjectURL(blob), a = el("a"); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 60000); return true; }
}

/* ---------- uploading ---------- */
function send(url, body, type, onProgress) {
  return new Promise(function (res, rej) {
    var x = new XMLHttpRequest(); x.open("POST", url); x.withCredentials = true; x.setRequestHeader("Content-Type", type);
    var h = hdr(); for (var k in h) x.setRequestHeader(k, h[k]);
    if (onProgress && x.upload) x.upload.onprogress = function (e) { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    x.onload = function () { var j = {}; try { j = JSON.parse(x.responseText); } catch (e) {} if (x.status >= 200 && x.status < 300) res(j); else { var er = new Error(j.error || ("HTTP " + x.status)); er.status = x.status; rej(er); } };
    x.onerror = function () { var er = new Error("No signal. Try again when you’re back online."); rej(er); };
    x.send(body);
  });
}
function upload() {
  if (!cur) return;
  if (ls("ckc-photo-ok") !== "1") { askConsent(upload); return; }
  var c = cur, b = $("phUp"); b.disabled = true; msg("phEdMsg", "Adding…");
  var pr = function (f) { msg("phEdMsg", "Adding… " + Math.round(f * 100) + "%"); };
  var p;
  if (c.video) {
    p = send("/api/photos?kind=video", c.file, c.file.type || "video/mp4", pr).then(function (r) { return vidThumb().then(function (t) { return t ? send("/api/photos/" + r.id + "/thumb", t, "image/jpeg").catch(function () {}) : null; }); });
  } else if (c.raw) {
    p = send("/api/photos?kind=photo", c.file, c.file.type || "image/jpeg", pr);
  } else {
    p = finalBlob().then(function (blob) {
      return send("/api/photos?kind=photo", blob, "image/jpeg", pr).then(function (r) {
        var cv = render(document.createElement("canvas"), c.img, THUMB, look.f, look.fr, true);
        return new Promise(function (res) { cv.toBlob(res, "image/jpeg", 0.8); }).then(function (t) { return t ? send("/api/photos/" + r.id + "/thumb", t, "image/jpeg").catch(function () {}) : null; });
      });
    });
  }
  p.then(function () { toast("Added to the gallery."); refresh(); next(); },
    function (e) { b.disabled = false; msg("phEdMsg", e.message === "join first" ? "Sign in on this phone first." : e.message, true); });
}
function vidThumb() {
  return new Promise(function (res) {
    var v = $("phVid"), done = false;
    function grab() { if (done) return; done = true; thumbBlob(v).then(res); }
    setTimeout(function () { if (!done) { done = true; res(null); } }, 4000);
    if (v.readyState >= 2) { try { v.currentTime = Math.min(0.5, (v.duration || 1) / 2); } catch (e) {} v.addEventListener("seeked", grab, { once: true }); setTimeout(grab, 1200); }
    else v.addEventListener("loadeddata", function () { try { v.currentTime = 0.5; } catch (e) {} v.addEventListener("seeked", grab, { once: true }); setTimeout(grab, 1200); }, { once: true });
  });
}

/* ---------- the notice before the first upload ---------- */
var afterOk = null;
function askConsent(then) {
  afterOk = then;
  var L = $("phOkLines"); L.textContent = "";
  [POL.view === "hosts" ? "Only the hosts will see the photos you add." : "Everyone signed in to this page can see the photos you add.",
    "Children are in many pictures. Please add only ones their families would be happy to share.",
    POL.mode === "day" ? "Photos are deleted at midnight tonight." : "Photos are kept for " + POL.days + " days, then deleted.",
    "You can delete your own photos at any time, and the hosts can delete any."].forEach(function (t) { L.appendChild(el("li", null, t)); });
  $("phOkTick").checked = false; $("phOkGo").disabled = true;
  $("phOk").hidden = false; $("phOkTick").focus();
}
$("phOkTick").addEventListener("change", function () { $("phOkGo").disabled = !this.checked; });
$("phOkGo").addEventListener("click", function () { ls("ckc-photo-ok", "1"); $("phOk").hidden = true; var f = afterOk; afterOk = null; if (f) f(); });
$("phOkNo").addEventListener("click", function () { $("phOk").hidden = true; afterOk = null; $("phUp").focus(); });

/* ---------- the gallery ---------- */
var lastLikes = "", items = [], lastList = "", perfFilter = -2, LIKES = {}, MINE = {};
/* performance names for tags: the players, then the carol sing-along (index = PERF length) */
function perfName(n) { var P = (window.CKC && CKC.PERF) || []; return n >= 0 && n < P.length ? P[n].name : n === P.length ? "The carol sing-along" : ""; }
function perfCount() { return ((window.CKC && CKC.PERF) || []).length + 1; }
function when(t) { var d = new Date(t); return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); }
function refresh() {
  if (location.protocol === "file:") return Promise.resolve();
  loadLikes();
  return fetch("/api/photos", { headers: hdr(), cache: "no-store", credentials: "same-origin" }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || r.status); return j; }); }).then(function (j) {
    POL = j; items = j.items || [];
    $("phKeep").textContent = keepLine();
    $("phUp") && ($("phUp").hidden = !POL.uploads);
    var key = JSON.stringify(items.map(function (i) { return i.id + i.thumb + i.perf; })) + POL.host + POL.view + perfFilter + JSON.stringify(LIKES);
    if (key !== lastList) { lastList = key; drawGrid(); }
    hostTile();
  }, function () { $("phKeep").textContent = keepLine(); });
}
var order = []; // newest first, the same order as the grid
function drawFilter() { // "Photos by performance": All, then each performance that has photos (hosts see every one)
  var box = $("phFilter"); if (!box) return;
  var has = {}; items.forEach(function (it) { if (it.perf >= 0) has[it.perf] = (has[it.perf] || 0) + 1; });
  var any = Object.keys(has).length > 0;
  box.hidden = !any && perfFilter < 0; box.textContent = "";
  if (box.hidden) return;
  function chip(label, v) { var b = el("button", null, label); b.type = "button"; b.setAttribute("aria-pressed", String(perfFilter === v)); b.addEventListener("click", function () { setFilter(perfFilter === v ? -2 : v); }); box.appendChild(b); }
  chip("All", -2);
  for (var n = 0; n < perfCount(); n++) if (has[n] || perfFilter === n) chip(perfName(n) + (has[n] ? " (" + has[n] + ")" : ""), n);
}
function setFilter(v) { perfFilter = v; lastList = ""; drawGrid(); }
function drawGrid() {
  var g = $("phGrid"); g.textContent = "";
  drawFilter();
  var shown = perfFilter >= 0 ? items.filter(function (it) { return it.perf === perfFilter; }) : items;
  $("phEmpty").hidden = shown.length > 0;
  $("phEmpty").textContent = perfFilter >= 0 && items.length ? "No photos tagged with " + perfName(perfFilter) + " yet." : POL.view === "hosts" && !POL.host ? "Only the hosts can see the whole gallery. Your own photos show here." : "No photos yet. Add the first one.";
  order = shown.slice().reverse();
  if (viewing) { var vi = order.map(function (x) { return x.id; }).indexOf(viewing.id); if (vi >= 0) { vIdx = vi; $("phPrev").hidden = vi <= 0; $("phNext").hidden = vi >= order.length - 1; } }
  order.forEach(function (it, i) {
    var li = el("li"), b = el("button", "ph" + (it.kind === "video" ? " vid" : "")); b.type = "button";
    b.setAttribute("aria-label", (it.kind === "video" ? "Video" : "Photo") + " from " + (it.nick || "a guest") + " at " + when(it.at) + (it.mine ? " (yours)" : ""));
    if (it.thumb || it.kind !== "video") {
      var im = el("img"); im.loading = "lazy"; im.decoding = "async"; im.alt = "";
      im.addEventListener("load", function () { b.classList.add("in"); }); im.addEventListener("error", function () { b.classList.add("in"); });
      im.src = "/api/photos/" + it.id + (it.thumb ? "/thumb" : ""); b.appendChild(im);
    } else { b.classList.add("in"); b.appendChild(el("span", "vidph", "Video")); }
    if (it.kind === "video") b.appendChild(el("span", "play", "▶"));
    if (LIKES[it.id]) b.appendChild(el("span", "lk", "\u2665 " + LIKES[it.id]));
    b.addEventListener("click", function () { view(order.indexOf(it) >= 0 ? order.indexOf(it) : i); });
    li.appendChild(b); g.appendChild(li);
  });
}

/* ---------- the viewer: swipe between photos, pinch or double-tap to zoom, pull down to close ---------- */
var viewing = null, vIdx = -1, still = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
var Z = { s: 1, x: 0, y: 0 };
function slideEl() { return $("phViewBody").querySelector(".pvslide"); }
function setT(el, x, y, sc, anim, op) {
  if (!el) return;
  el.style.transition = anim && !still ? "transform .26s cubic-bezier(.2,.8,.2,1), opacity .26s ease" : "none";
  el.style.transform = "translate3d(" + x + "px," + y + "px,0) scale(" + sc + ")";
  el.style.opacity = op == null ? "" : String(op);
}
function mediaFor(it) {
  var src = "/api/photos/" + it.id, m;
  if (it.kind === "video") { m = el("video"); m.controls = true; m.setAttribute("playsinline", ""); m.preload = "metadata"; m.src = src; }
  else { m = el("img"); m.alt = "Photo from " + (it.nick || "a guest"); m.decoding = "async"; m.draggable = false; m.src = src; }
  return m;
}
var pre = {};
function preload(i) { var it = order[i]; if (!it || it.kind === "video" || pre[it.id]) return; var im = new Image(); im.decoding = "async"; im.src = "/api/photos/" + it.id; pre[it.id] = im; }
function fill(i, fromX) {
  var it = order[i]; if (!it) return;
  viewing = it; vIdx = i; Z = { s: 1, x: 0, y: 0 };
  var body = $("phViewBody"), old = body.querySelector("video"); if (old) old.pause();
  body.textContent = "";
  var sl = el("div", "pvslide"); sl.appendChild(mediaFor(it)); body.appendChild(sl);
  if (fromX) { setT(sl, fromX, 0, 1, false); sl.getBoundingClientRect(); setT(sl, 0, 0, 1, true); }
  $("phViewT").textContent = it.nick || "A guest";
  $("phViewN").textContent = (order.length > 1 ? (i + 1) + " of " + order.length + " · " : "") + when(it.at) + (it.perf >= 0 ? " · " + perfName(it.perf) : "");
  likeBtn(it);
  var tl = $("phViewTagL"); tl.hidden = !POL.host;
  if (POL.host) { tagOptions($("phViewTag"), "Not tagged"); $("phViewTag").value = String(it.perf >= 0 ? it.perf : -1); }
  var a = $("phViewSave"); a.href = "/api/photos/" + it.id; a.setAttribute("download", "carols-" + it.id + (it.kind === "video" ? ".mp4" : ".jpg"));
  $("phViewDel").hidden = !(it.mine || POL.host); $("phViewDel").textContent = "Delete this photo";
  $("phPrev").hidden = i <= 0; $("phNext").hidden = i >= order.length - 1;
  preload(i + 1); preload(i - 1); preload(i + 2);
}
function view(i) {
  if (typeof i === "object") i = order.indexOf(i);
  if (i < 0 || !order[i]) return;
  lastFocus = document.activeElement;
  $("phView").hidden = false; document.body.classList.add("phopen");
  $("phView").classList.remove("pvin"); $("phView").getBoundingClientRect(); $("phView").classList.add("pvin");
  fill(i, 0);
  $("phHint").hidden = order.length < 2 || ls("ckc-pv-hint") === "1";
  $("phViewX").focus();
}
function go(d) {
  var j = vIdx + d; if (!order[j]) { var s0 = slideEl(); setT(s0, 0, 0, Z.s, true); return false; }
  var w = $("phViewBody").clientWidth || 360, sl = slideEl();
  ls("ckc-pv-hint", "1"); $("phHint").hidden = true;
  if (still || !sl) { fill(j, 0); return true; }
  setT(sl, -d * w, 0, 1, true, 0.4);
  setTimeout(function () { if (!$("phView").hidden) fill(j, d * w * 0.6); }, 180);
  return true;
}
function closeView() {
  var v = $("phViewBody").querySelector("video"); if (v) v.pause();
  $("phViewBody").textContent = ""; $("phView").hidden = true; $("phView").classList.remove("pvin"); document.body.classList.remove("phopen");
  viewing = null; vIdx = -1; if (lastFocus && lastFocus.focus) lastFocus.focus();
}
$("phViewX").addEventListener("click", closeView);
$("phPrev").addEventListener("click", function () { go(-1); });
$("phNext").addEventListener("click", function () { go(1); });
document.addEventListener("keydown", function (e) {
  if ($("phView").hidden || !$("phOk").hidden) return;
  if (e.key === "ArrowRight") { e.preventDefault(); go(1); } else if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
});
(function pvGestures() {
  var stage = $("phViewBody"), P = {}, mode = null, st = null, lastTap = { t: 0, x: 0, y: 0 }, moved = false;
  function n() { return Object.keys(P).length; }
  function two() { var k = Object.keys(P), a = P[k[0]], b = P[k[1]]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  function centre() { var r = stage.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; }
  function isVid() { return viewing && viewing.kind === "video"; }
  function clampPan() {
    var c = centre(), m = slideEl() && slideEl().firstChild, mw = m ? m.clientWidth : c.w, mh = m ? m.clientHeight : c.h;
    var lx = Math.max(0, (mw * Z.s - c.w) / 2), ly = Math.max(0, (mh * Z.s - c.h) / 2);
    Z.x = Math.max(-lx, Math.min(lx, Z.x)); Z.y = Math.max(-ly, Math.min(ly, Z.y));
  }
  stage.addEventListener("pointerdown", function (e) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    P[e.pointerId] = { x: e.clientX, y: e.clientY };
    if (n() === 1) { mode = null; moved = false; st = { x: e.clientX, y: e.clientY, t: performance.now(), zx: Z.x, zy: Z.y }; }
    else if (n() === 2 && !isVid()) { var q = two(), c = centre(); mode = "pinch"; st = { d: q.d, s: Z.s, px: q.x - c.x - Z.x, py: q.y - c.y - Z.y }; }
  });
  window.addEventListener("pointermove", function (e) {
    if (!P[e.pointerId] || $("phView").hidden) return;
    P[e.pointerId] = { x: e.clientX, y: e.clientY };
    var sl = slideEl(); if (!sl || !st) return;
    if (mode === "pinch" && n() >= 2) {
      var q = two(), c = centre(), ns = Math.max(1, Math.min(4, st.s * q.d / st.d)), k = ns / st.s;
      Z.s = ns; Z.x = q.x - c.x - st.px * k; Z.y = q.y - c.y - st.py * k; setT(sl, Z.x, Z.y, Z.s, false); moved = true; return;
    }
    var dx = e.clientX - st.x, dy = e.clientY - st.y;
    if (!mode) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      moved = true;
      mode = Z.s > 1.01 ? "pan" : Math.abs(dx) > Math.abs(dy) ? "swipe" : dy > 0 ? "pull" : "none";
    }
    if (mode === "pan") { Z.x = st.zx + dx; Z.y = st.zy + dy; clampPan(); setT(sl, Z.x, Z.y, Z.s, false); }
    else if (mode === "swipe") { var edge = (dx > 0 && vIdx <= 0) || (dx < 0 && vIdx >= order.length - 1); setT(sl, edge ? dx * 0.3 : dx, 0, 1, false); }
    else if (mode === "pull") { setT(sl, 0, Math.max(0, dy), 1 - Math.min(0.15, dy / 2000), false, Math.max(0.35, 1 - dy / 500)); $("phView").style.setProperty("--pull", String(Math.min(1, dy / 300))); }
  });
  function up(e) {
    if (!P[e.pointerId]) return;
    delete P[e.pointerId];
    var sl = slideEl(); if (!st || !sl) return;
    if (mode === "pinch") { if (n() === 1) { var k = Object.keys(P)[0]; st = { x: P[k].x, y: P[k].y, t: performance.now(), zx: Z.x, zy: Z.y }; mode = Z.s > 1.01 ? "pan" : null; } if (Z.s < 1.05) { Z = { s: 1, x: 0, y: 0 }; } clampPan(); setT(sl, Z.x, Z.y, Z.s, true); return; }
    if (n()) return;
    var dx = e.clientX - st.x, dy = e.clientY - st.y, dt = Math.max(1, performance.now() - st.t), w = stage.clientWidth || 360;
    $("phView").style.removeProperty("--pull");
    if (mode === "swipe") { if (Math.abs(dx) > w * 0.18 || Math.abs(dx) / dt > 0.5) { if (!go(dx < 0 ? 1 : -1)) setT(sl, 0, 0, 1, true); } else setT(sl, 0, 0, 1, true); }
    else if (mode === "pull") { if (dy > 110 || dy / dt > 0.6) { setT(sl, 0, Math.max(dy, 200), 0.85, true, 0); setTimeout(closeView, still ? 0 : 200); } else setT(sl, 0, 0, 1, true, 1); }
    else if (mode === "pan") { clampPan(); setT(sl, Z.x, Z.y, Z.s, true); }
    else if (!moved && !isVid()) { // a tap: two quick taps zoom in, or back out
      var now = performance.now();
      if (now - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) {
        lastTap.t = 0;
        if (Z.s > 1.01) Z = { s: 1, x: 0, y: 0 };
        else { var c = centre(); Z.s = 2.5; Z.x = -(e.clientX - c.x) * 1.5; Z.y = -(e.clientY - c.y) * 1.5; clampPan(); }
        setT(sl, Z.x, Z.y, Z.s, true);
      } else lastTap = { t: now, x: e.clientX, y: e.clientY };
    }
    mode = null; st = null;
  }
  window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
})();
var delArm = 0;
$("phViewDel").addEventListener("click", function () {
  var b = this;
  if (Date.now() - delArm > 4000) { delArm = Date.now(); b.textContent = "Tap again to delete"; setTimeout(function () { b.textContent = "Delete this photo"; }, 4000); return; }
  delArm = 0; b.textContent = "Delete this photo";
  fetch("/api/photos/" + viewing.id, { method: "DELETE", headers: hdr(), credentials: "same-origin" }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error); }); })
    .then(function () { toast("Deleted."); closeView(); refresh(); }, function (e) { toast(e.message || "Couldn’t delete it. Try again."); });
});

/* ---------- hearts: one per phone, counted by the room ---------- */
function likeBtn(it) {
  var b = $("phViewLike"); if (!b) return;
  b.hidden = POL.host && !ls("ckc-cid"); // a host-only device (the TV, a tablet) can't heart
  var on = !!MINE[it.id], n = LIKES[it.id] | 0;
  b.setAttribute("aria-pressed", String(on)); b.textContent = (on ? "\u2665" : "\u2661") + (n ? " " + n : " Love it");
  b.setAttribute("aria-label", (on ? "You love this photo" : "Love this photo") + (n ? ", " + n + (n === 1 ? " heart" : " hearts") : ""));
}
function loadLikes() {
  return fetch("/api/likes", { cache: "no-store", credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
    if (!j) return; LIKES = j.likes || {}; MINE = {}; (j.mine || []).forEach(function (id) { MINE[id] = 1; });
  }, function () {});
}
$("phViewLike").addEventListener("click", function () {
  var it = viewing; if (!it) return;
  var on = !MINE[it.id];
  if (on) MINE[it.id] = 1; else delete MINE[it.id];
  LIKES[it.id] = Math.max(0, (LIKES[it.id] | 0) + (on ? 1 : -1)); likeBtn(it);
  fetch("/api/like", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: it.id, on: on }), credentials: "same-origin" })
    .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || r.status); return j; }); })
    .then(function (j) { LIKES[it.id] = j.n | 0; if (viewing === it) likeBtn(it); }, function () { if (on) delete MINE[it.id]; else MINE[it.id] = 1; loadLikes().then(function () { if (viewing === it) likeBtn(it); }); toast("Couldn’t save the heart. Try again."); });
});
/* ---------- the hosts tag photos with a performance ---------- */
function tagOptions(sel, none) {
  if (sel.options.length === perfCount() + 1) return;
  sel.textContent = ""; var o = el("option", null, none); o.value = "-1"; sel.appendChild(o);
  for (var n = 0; n < perfCount(); n++) { o = el("option", null, perfName(n)); o.value = String(n); sel.appendChild(o); }
}
function tagSend(body) {
  return fetch("/api/host/photos/tag", { method: "POST", headers: hdr({ "Content-Type": "application/json" }), body: JSON.stringify(body), credentials: "same-origin" })
    .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || r.status); return j; }); });
}
$("phViewTag").addEventListener("change", function () {
  var it = viewing, v = +this.value; if (!it) return;
  tagSend({ ids: [it.id], perf: v }).then(function () { it.perf = v; fill(vIdx, 0); toast(v >= 0 ? "Tagged: " + perfName(v) + "." : "Tag taken off."); refresh(); }, function () { toast("Couldn’t tag it. Try again."); });
});
$("hpTagGo").addEventListener("click", function () {
  var v = +$("hpTagPerf").value, f = $("hpTagFrom").value, t = $("hpTagTo").value, day = (window.CKC && CKC.EVENT_DAY) || "2026-12-12";
  if (!f || !t) { msg("hpTagMsg", "Pick both times.", true); return; }
  var from = Date.parse(day + "T" + f + ":00+03:00"), to = Date.parse(day + "T" + t + ":59+03:00");
  if (!(to >= from)) { msg("hpTagMsg", "The second time must be after the first.", true); return; }
  tagSend({ from: from, to: to, perf: v }).then(function (j) { msg("hpTagMsg", (j.tagged | 0) + ((j.tagged | 0) === 1 ? " photo" : " photos") + (v >= 0 ? " tagged " + perfName(v) + "." : " untagged.")); refresh(); },
    function () { msg("hpTagMsg", "Couldn’t tag them. Check the host key and try again.", true); });
});

/* ---------- host tile ---------- */
function hostTile() {
  if (!$("hpTile")) return;
  var n = items.length;
  $("hpSum").textContent = "Photos: " + n + (n === 1 ? " in the gallery" : " in the gallery");
  $("hpNote").textContent = POL.mode === "off" ? "The gallery is switched off. Guests can still save filtered photos to their own phones." : "Kept " + (POL.mode === "day" ? "until midnight" : POL.days + " days") + ", then deleted. They are not cleared by the midnight wipe or Wipe everything.";
  [].forEach.call(document.querySelectorAll('input[name="hpView"]'), function (r) { r.checked = r.value === POL.view; });
  tagOptions($("hpTagPerf"), "Take the tag off");
  if ($("hpTagPerf").value === "-1" && !$("hpTagPerf").dataset.set) { $("hpTagPerf").value = "0"; $("hpTagPerf").dataset.set = "1"; }
}
[].forEach.call(document.querySelectorAll('input[name="hpView"]'), function (r) {
  r.addEventListener("change", function () {
    fetch("/api/host/photos/cfg", { method: "POST", headers: hdr({ "Content-Type": "application/json" }), body: JSON.stringify({ view: r.value }), credentials: "same-origin" })
      .then(function (x) { if (!x.ok) throw 0; toast(r.value === "hosts" ? "Only hosts can see the whole gallery now." : "Everyone signed in can see the gallery now."); refresh(); }, function () { toast("Couldn’t change it. Try again."); refresh(); });
  });
});
$("hpZip").addEventListener("click", function () {
  fetch("/api/host/photos/link", { method: "POST", headers: hdr(), credentials: "same-origin" }).then(function (r) { if (!r.ok) throw 0; return r.json(); })
    .then(function (j) { var a = el("a"); a.href = j.url; a.download = "carols-photos.zip"; document.body.appendChild(a); a.click(); a.remove(); toast("The download has started."); }, function () { toast("Couldn’t start the download. Try again."); });
});
$("hpTile").addEventListener("toggle", function () { if (this.open) refresh(); });

/* ---------- wiring ---------- */
$("phCamBtn").addEventListener("click", function () { $("phCam").click(); });
$("phVidBtn").addEventListener("click", function () { $("phVidIn").click(); });
$("phPickBtn").addEventListener("click", function () { $("phPick").click(); });
["phCam", "phVidIn", "phPick"].forEach(function (id) { $(id).addEventListener("change", function () { var f = this.files; if (f && f.length) openEditor(f); this.value = ""; }); });
$("phEdX").addEventListener("click", closeEditor);
$("phSkip").addEventListener("click", next);
$("phUp").addEventListener("click", upload);
$("phSave").addEventListener("click", function () {
  if (!cur || !cur.img) return;
  finalBlob().then(function (b) { return saveBlob(b, fname()); }).then(function (ok) { if (ok) msg("phEdMsg", "Saved. Look in your Photos or Downloads."); }, function () { msg("phEdMsg", "Couldn’t save it. Try again.", true); });
});
document.addEventListener("keydown", function (e) {
  if (e.key !== "Escape") return;
  if (!$("phOk").hidden) $("phOkNo").click(); else if (!$("phView").hidden) closeView(); else if (!$("phEd").hidden) closeEditor();
});
function visible() { var b = $("phGal"); return b && b.offsetParent !== null; }
var timer = null;
function watch() { clearInterval(timer); if (visible()) { refresh(); timer = setInterval(function () { if (visible() && !document.hidden) refresh(); else clearInterval(timer); }, 20000); } }
window.addEventListener("hashchange", function () { setTimeout(watch, 50); });
document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest('[data-seg],[data-tab]')) setTimeout(watch, 50); });
$("phKeep").textContent = keepLine();
refresh(); watch();
window.ckcPhotos = { refresh: refresh, items: function () { return items; },
  filter: function (n) { setFilter(n >= 0 ? n : -2); var g = $("phGal"); if (g && g.scrollIntoView) setTimeout(function () { g.scrollIntoView({ block: "start" }); }, 80); },
  open: function (id) { var it = items.filter(function (x) { return x.id === id; })[0]; if (!it) return; if (perfFilter >= 0 && it.perf !== perfFilter) setFilter(-2); view(order.indexOf(it)); },
  likes: function (L) { LIKES = L || {}; var k = JSON.stringify(LIKES); if (k !== lastLikes) { lastLikes = k; lastList = ""; drawGrid(); } if (viewing) likeBtn(viewing); }, filters: FILTERS, frames: FRAMES, props: PROPS, setPlaced: function (L) { placed = L.map(function (q) { return { p: PROPS.filter(function (x) { return x.id === q.id; })[0], x: q.x, y: q.y, s: q.s, r: q.r || 0 }; }); sel = -1; propState(); draw(); }, placed: function () { return placed.map(function (q) { return { id: q.p.id, x: q.x, y: q.y, s: q.s, r: q.r }; }); } };
})();
