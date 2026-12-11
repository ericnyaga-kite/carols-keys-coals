/* Flying reindeer and Santa's sleigh across the TV (ckc-v36). Drawn here as SVG in the app's festive style;
 * moved with transform and opacity only (Web Animations), so it stays smooth on a TV browser.
 *   CKCSleigh.fly({ big })   a team of reindeer pulling a sleigh; big adds Santa, a sack and a longer star trail
 *   CKCSleigh.flying()       true while one is crossing
 * It flies through a band below the header, so it never covers the Now playing or Now singing title.
 * Reduced motion: a small sleigh fades in and out in a corner instead. */
(function () {
  var NS = "http://www.w3.org/2000/svg", busy = false;
  var calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  function reindeer(x, lead) {
    return '<g transform="translate(' + x + ',0)">' +
      '<path d="M14 64 l-8 22 M22 66 l-2 24 M52 64 l10 20 M58 62 l14 14" stroke="#6B4423" stroke-width="5" stroke-linecap="round" fill="none"/>' +
      '<ellipse cx="36" cy="56" rx="30" ry="14" fill="#9A6A3C"/>' +
      '<ellipse cx="36" cy="60" rx="20" ry="7" fill="#C89A68"/>' +
      '<path d="M6 54 q-10 -4 -12 4" stroke="#9A6A3C" stroke-width="6" stroke-linecap="round" fill="none"/>' +
      '<path d="M60 50 q8 -14 14 -22" stroke="#9A6A3C" stroke-width="11" stroke-linecap="round" fill="none"/>' +
      '<ellipse cx="80" cy="24" rx="12" ry="8.5" fill="#9A6A3C" transform="rotate(18 80 24)"/>' +
      '<circle cx="92" cy="29" r="' + (lead ? 5 : 3.2) + '" fill="' + (lead ? "#D62828" : "#4A2E17") + '"/>' +
      '<circle cx="81" cy="20" r="1.8" fill="#2B2118"/>' +
      '<path d="M72 14 q-6 -12 -2 -22 M72 6 q-8 -4 -10 -10 M78 13 q2 -12 10 -18 M84 2 q6 -2 10 -8" stroke="#7A5230" stroke-width="3" stroke-linecap="round" fill="none"/>' +
      '<path d="M66 18 q-8 0 -10 -6" stroke="#9A6A3C" stroke-width="5" stroke-linecap="round" fill="none"/>' +
      '<path d="M58 46 q-14 6 -30 4" stroke="#D4AF37" stroke-width="3" fill="none"/>' +
      '<circle cx="44" cy="50" r="3.2" fill="#E9B530" stroke="#B8860B" stroke-width="1"/></g>';
  }
  function sleighSvg(big) {
    var deer = big ? 4 : 3, gap = 104, w = deer * gap + (big ? 240 : 190), sx = 0, svg = "";
    // the sleigh at the back, reindeer pulling ahead (facing right)
    var sleigh = '<g transform="translate(' + sx + ',6)">' +
      '<path d="M8 96 q-10 0 -8 10 q4 12 30 12 h120 q22 0 30 -18" stroke="#B8860B" stroke-width="5" fill="none" stroke-linecap="round"/>' +
      '<path d="M18 40 h112 q26 0 34 22 l6 26 q-2 10 -14 10 h-126 q-14 0 -16 -14 z" fill="#B3262B"/>' +
      '<path d="M18 40 h112 q26 0 34 22" stroke="#E9B530" stroke-width="4" fill="none"/>' +
      '<path d="M30 70 q20 -10 40 0 q20 10 40 0" stroke="#E9B530" stroke-width="3" fill="none"/>';
    if (big) sleigh +=
      '<ellipse cx="44" cy="30" rx="26" ry="22" fill="#7A5230"/><path d="M40 10 q6 -8 12 0" stroke="#E9B530" stroke-width="3" fill="none"/>' + // sack
      '<circle cx="104" cy="22" r="22" fill="#C8102E"/>' + // Santa's coat
      '<rect x="84" y="30" width="40" height="7" rx="3" fill="#2B2118"/><rect x="100" y="30" width="8" height="7" fill="#E9B530"/>' +
      '<circle cx="106" cy="-6" r="13" fill="#F3C9A5"/>' +
      '<path d="M94 -2 q12 26 24 0 q-2 8 -12 10 q-10 -2 -12 -10 z" fill="#FFFFFF"/>' +
      '<path d="M92 -12 q14 -30 30 -4 z" fill="#C8102E"/><rect x="90" y="-14" width="34" height="7" rx="3.5" fill="#FFFFFF"/><circle cx="124" cy="-26" r="5" fill="#FFFFFF"/>' +
      '<path d="M124 18 q18 -2 30 6" stroke="#C8102E" stroke-width="9" stroke-linecap="round" fill="none"/>';
    sleigh += '</g>';
    var reins = '<path d="M170 60 q' + (deer * gap / 2) + ' -16 ' + (deer * gap) + ' -8" stroke="#D4AF37" stroke-width="2.5" fill="none"/>';
    for (var k = 0; k < deer; k++) svg += reindeer(190 + k * gap, k === deer - 1);
    var trail = "";
    for (var t = 0; t < (big ? 14 : 8); t++) {
      var tx = -20 - t * 26 - (t % 2) * 8, ty = 70 + Math.sin(t * 1.3) * 18, r = (big ? 7 : 5) * (1 - t / 18);
      trail += '<path transform="translate(' + tx + ',' + ty + ')" d="M0 ' + (-r) + ' L' + (r * .3) + ' ' + (-r * .3) + ' L' + r + ' 0 L' + (r * .3) + ' ' + (r * .3) + ' L0 ' + r + ' L' + (-r * .3) + ' ' + (r * .3) + ' L' + (-r) + ' 0 L' + (-r * .3) + ' ' + (-r * .3) + 'Z" fill="' + (t % 3 ? "#F5C542" : "#FFF3C4") + '" opacity="' + (1 - t / (big ? 16 : 10)).toFixed(2) + '"/>';
    }
    var minX = big ? -400 : -240;
    return { w: w - minX, svg: '<svg xmlns="' + NS + '" viewBox="' + minX + ' -50 ' + (w - minX) + ' 190" aria-hidden="true">' + trail + sleigh + reins + svg + '</svg>' };
  }
  function fly(o) {
    o = o || {}; if (busy) return false; busy = true;
    var big = !!o.big, art = sleighSvg(big), wrap = document.createElement("div"), bob = document.createElement("div");
    wrap.className = "sleighfly" + (big ? " big" : ""); bob.className = "sleighbob"; bob.innerHTML = art.svg; wrap.appendChild(bob);
    var vw = innerWidth, vh = innerHeight, w = Math.round(vw * (big ? 0.62 : 0.42)), h = Math.round(w * 190 / art.w);
    wrap.style.width = w + "px"; wrap.style.height = h + "px";
    var band = Math.max(o.minTop || 0, vh * 0.2) + 8; // never above the header line: the title stays clear
    wrap.style.top = Math.round(band) + "px";
    document.body.appendChild(wrap);
    function done() { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); busy = false; if (o.done) o.done(); }
    if (calm || !wrap.animate) { // reduced motion: a small sleigh fades in and out in a corner
      wrap.classList.add("calm"); wrap.style.width = Math.round(vw * 0.2) + "px"; wrap.style.height = "auto"; wrap.style.left = "auto"; wrap.style.right = "2vw";
      if (wrap.animate) wrap.animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: 2600 }).onfinish = done;
      else setTimeout(done, 2600);
      return true;
    }
    var dur = big ? 8200 : 6400;
    // a gentle arc: it dips a little and climbs away, always below the band's top edge
    wrap.animate([
      { transform: "translate(" + (-w) + "px," + (vh * 0.08) + "px)", opacity: 0 },
      { transform: "translate(" + (vw * 0.05 - w * 0.6) + "px," + (vh * 0.07) + "px)", opacity: 1, offset: 0.08 },
      { transform: "translate(" + (vw * 0.5 - w / 2) + "px," + (vh * 0.1) + "px)", opacity: 1, offset: 0.5 },
      { transform: "translate(" + (vw * 0.95 - w * 0.4) + "px," + (vh * 0.03) + "px)", opacity: 1, offset: 0.92 },
      { transform: "translate(" + (vw + 20) + "px,0px)", opacity: 0 }
    ], { duration: dur, easing: "linear" }).onfinish = done;
    bob.animate([{ transform: "translateY(0) rotate(-1deg)" }, { transform: "translateY(" + (h * 0.05) + "px) rotate(1deg)" }, { transform: "translateY(0) rotate(-1deg)" }],
      { duration: 1100, iterations: Math.ceil(dur / 1100), easing: "ease-in-out" });
    return true;
  }
  window.CKCSleigh = { fly: fly, flying: function () { return busy; }, art: sleighSvg };
})();
