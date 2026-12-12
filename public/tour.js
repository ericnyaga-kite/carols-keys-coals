/* A short spotlight tour of the fun places, shown once after a guest first joins (and again from More, "Show me around").
 * It dims the page, rings one real control and shows a one-line caption with Back, Next and Skip. Light only.
 * Nothing is sent anywhere: "seen" is kept on this phone only.
 *   CKCTour.start(steps, { ok, done })  steps: [{ go(), el(), title, text }]; ok() false closes it (a question opened, music started)
 *   CKCTour.stop(), CKCTour.open() */
(function () {
  "use strict";
  var RM = window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  var box = null, ring = null, card = null, list = [], i = 0, opt = {}, watch = 0, lastFocus = null;
  function mk(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function build() {
    box = mk("div", "tour"); box.setAttribute("aria-hidden", "false");
    ring = mk("div", "tourring"); ring.setAttribute("aria-hidden", "true");
    card = mk("div", "tourcard"); card.setAttribute("role", "dialog"); card.setAttribute("aria-modal", "true"); card.setAttribute("aria-labelledby", "tourT"); card.setAttribute("aria-describedby", "tourX");
    var step = mk("p", "tourstep"); step.id = "tourN";
    var h = mk("h2", "tourtitle"); h.id = "tourT"; h.tabIndex = -1;
    var x = mk("p", "tourtext"); x.id = "tourX";
    var row = mk("div", "tourbtns");
    var back = mk("button", "alt tourback", "Back"); back.type = "button"; back.id = "tourBack";
    var next = mk("button", "tournext", "Next"); next.type = "button"; next.id = "tourNext";
    var skip = mk("button", "tourskip", "Skip"); skip.type = "button"; skip.id = "tourSkip";
    row.appendChild(back); row.appendChild(next);
    card.appendChild(skip); card.appendChild(step); card.appendChild(h); card.appendChild(x); card.appendChild(row);
    box.appendChild(ring); box.appendChild(card); document.body.appendChild(box);
    back.addEventListener("click", function () { if (i > 0) at(i - 1); });
    next.addEventListener("click", function () { if (i < list.length - 1) at(i + 1); else stop(true); });
    skip.addEventListener("click", function () { stop(true); });
    box.addEventListener("click", function (e) { if (e.target === box) e.stopPropagation(); }); // taps on the dim do nothing
    document.addEventListener("keydown", key, true);
    window.addEventListener("resize", place); window.addEventListener("scroll", place, true);
  }
  function key(e) {
    if (!box) return;
    if (e.key === "Escape") { e.preventDefault(); stop(true); return; }
    if (e.key !== "Tab") return;
    var f = [].slice.call(card.querySelectorAll("button:not([hidden]):not([disabled])"));
    if (!f.length) return;
    var a = document.activeElement, k = f.indexOf(a);
    if (e.shiftKey && (k <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && (k === f.length - 1 || k < 0)) { e.preventDefault(); f[0].focus(); }
  }
  function target() { var s = list[i]; try { return s && s.el ? s.el() : null; } catch (e) { return null; } }
  function place() {
    if (!box) return;
    var t = target(), r = t && t.getBoundingClientRect(), pad = 6;
    if (!r || (!r.width && !r.height)) { ring.hidden = true; card.classList.add("mid"); card.classList.remove("top"); return; }
    ring.hidden = false;
    ring.style.setProperty("left", (r.left - pad) + "px"); ring.style.setProperty("top", (r.top - pad) + "px");
    ring.style.setProperty("width", (r.width + pad * 2) + "px"); ring.style.setProperty("height", (r.height + pad * 2) + "px");
    var below = r.top + r.height / 2 < innerHeight / 2; // the caption goes on the far side from the control
    card.classList.remove("mid"); card.classList.toggle("top", !below);
  }
  function at(n) {
    i = n; var s = list[i];
    try { if (s.go) s.go(); } catch (e) {}
    var t = target();
    if (t && t.scrollIntoView) t.scrollIntoView({ block: "center", behavior: RM.matches ? "auto" : "smooth" });
    document.getElementById("tourN").textContent = (i + 1) + " of " + list.length;
    document.getElementById("tourT").textContent = s.title;
    document.getElementById("tourX").textContent = s.text;
    document.getElementById("tourBack").hidden = i === 0;
    document.getElementById("tourNext").textContent = i === list.length - 1 ? "Done" : "Next";
    place(); setTimeout(place, RM.matches ? 0 : 420);
    document.getElementById("tourT").focus();
  }
  function stop(byUser) {
    clearInterval(watch); watch = 0;
    document.removeEventListener("keydown", key, true);
    window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true);
    if (box) box.remove(); box = ring = card = null;
    document.documentElement.classList.remove("touring");
    var d = opt.done; opt = {}; list = [];
    if (d) d(!!byUser);
    if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch (e) {}
  }
  function start(steps, o) {
    if (box) stop(false);
    list = (steps || []).filter(Boolean); opt = o || {};
    if (!list.length) { if (opt.done) opt.done(false); return false; }
    lastFocus = document.activeElement;
    build(); document.documentElement.classList.add("touring");
    at(0);
    watch = setInterval(function () { if (opt.ok && !opt.ok()) stop(false); else place(); }, 800); // a question or the music ends it at once
    return true;
  }
  window.CKCTour = { start: start, stop: function () { if (box) stop(false); }, open: function () { return !!box; } };
})();
