(function () {
"use strict";
var C = window.CKC, PERF = C.PERF, PIECE = C.PIECE, LYR = C.LYR, N = PERF.length;
var $ = function (id) { return document.getElementById(id); };
function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
var store = {
  get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  del: function (k) { try { localStorage.removeItem(k); } catch (e) {} },
  json: function (k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
};

/* ---------- nothing kept past the day ---------- */
function todayKey() { return (C.testClock || C.clock)().day; } // Nairobi date, like the programme
var PERSONAL = ["ckc-cheers", "ckc-outbox", "ckc-seen", "ckc-notice-x", "ckc-family", "ckc-voted", "ckc-day", "ckc-install", "ckc-welcomed", "ckc-cid", "ckc-team", "ckc-claps", "ckc-name", "ckc-photo-ok", "ckc-playseg", "ckc-tour", "ckc-keepnote", "ckc-bcol"];
/* Through the afterglow (the event day and the week after) this phone keeps its nickname and things; a new day
   outside it, or any day after it, starts clean. The server sends the last day (afterEnd) and whether the room
   is kept across the week (afterKeep); until it has, the defaults in data.js stand. */
(function cleanup() {
  var day = store.get("ckc-day"), t = todayKey(), end = store.get("ckc-afterend"), keep = store.get("ckc-afterkeep") !== "0";
  if (end) C.AFTER_END = end; end = C.afterEnd();
  var span = function (d) { return keep && d >= C.EVENT_DAY && d <= end; };
  if (t > end || (day && day !== t && !(span(day) && span(t)))) PERSONAL.forEach(store.del);
  store.set("ckc-day", t);
})();
function applyAfter(d) { // the afterglow's last day, from the server (the host may have ended it early)
  if (d.afterEnd === undefined) return;
  C.AFTER_END = d.afterEnd || null; store.set("ckc-afterend", d.afterEnd || ""); store.set("ckc-afterkeep", d.afterKeep === false ? "0" : "1");
  keepTexts();
}
function keepTexts() { // what is kept, and until when, in the words guests read
  var g = C.inAfterglow() || todayKey() === C.EVENT_DAY, keep = store.get("ckc-afterkeep") !== "0" && g, until = "the end of " + C.dayName(C.afterEnd());
  if ($("treeKeep")) $("treeKeep").textContent = keep ? "The live tree is kept until " + until + ", so save your picture before then." : "The live tree is cleared at midnight, so save yours before then.";
  if ($("notesKeep")) $("notesKeep").textContent = keep ? "Notes are kept here until " + until + ". Save yours before then." : "Notes are cleared at the end of the day. Save yours before midnight.";
  if ($("footKeep")) $("footKeep").textContent = keep ? "kept until " + until + ", then locked and kept by the hosts, nicknames only" : "cleared at the end of the day";
  if ($("wKeep")) $("wKeep").textContent = keep ? "All kept until the end of " + C.dayName(C.afterEnd()) + ", then locked and held by the hosts." : "Your nickname, notes and baubles are cleared at midnight.";
  if ($("keepNoteT")) $("keepNoteT").textContent = KEEP_LINE();
}
/* the retention notice on the one-time banner (the welcome card says it more briefly, to fit small phones) */
function KEEP_LINE() {
  return "Everything you share here is kept until the end of " + C.dayName(C.afterEnd()) + ". Then the app locks and the hosts keep a copy, with nicknames only. Ask the hosts if you’d like yours removed.";
}

var toastT;
function toast(msg) { var t = $("toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 3200); }
function formMsg(id, msg, err) { var p = $(id); p.textContent = msg; p.classList.toggle("err", !!err); }

/* ---------- network ---------- */
var hostKey = store.get("ckc-host") || "";
function post(path, body, host) {
  var h = { "Content-Type": "application/json" };
  if (host) h["X-Host-Key"] = hostKey;
  return fetch(path, { method: "POST", headers: h, body: JSON.stringify(body || {}), cache: "no-store", credentials: "same-origin" }).then(function (r) {
    if (r.status === 401) { location.reload(); throw Object.assign(new Error("passcode"), { status: 401 }); }
    return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || ("HTTP " + r.status)); e.status = r.status; throw e; } return j; });
  });
}
function getJSON(path, host) {
  var h = {}; if (host) h["X-Host-Key"] = hostKey;
  return fetch(path, { cache: "no-store", headers: h, credentials: "same-origin" }).then(function (r) { if (!r.ok) { var e = new Error("HTTP " + r.status); e.status = r.status; throw e; } return r.json(); });
}
function isNetErr(e) { return !e.status || e.status >= 500; }
function retryable(e) { return isNetErr(e) || e.status === 429; }

var outbox = store.json("ckc-outbox", []);
function saveOutbox() { if (outbox.length) store.set("ckc-outbox", JSON.stringify(outbox)); else store.del("ckc-outbox"); }
function rid() { var a = new Uint8Array(8); crypto.getRandomValues(a); return Array.prototype.map.call(a, function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); }
function queue(path, body) { if (outbox.length < 30) { outbox.push({ path: path, body: body }); saveOutbox(); } }
var flushing = false;
function flushOutbox() {
  if (flushing || !outbox.length) return;
  flushing = true;
  var item = outbox[0];
  post(item.path, item.body).then(function () { outbox.shift(); saveOutbox(); flushing = false; if (!outbox.length) toast("Your saved notes and requests have been sent."); flushOutbox(); },
    function (e) { if (!retryable(e)) { outbox.shift(); saveOutbox(); } flushing = false; });
}
setInterval(function () { if (live) flushOutbox(); }, 15000);

/* ---------- views: one screen at a time, tabs at the bottom ---------- */
var VIEWS = ["now", "tree", "sing", "play", "more", "host"];
/* anchors: which tab, and which segment of that tab, holds each one */
var ANCHOR = { requests: ["play", "req"], notes: ["more", "notes"], photos: ["more", "photos"], thanks: ["more", "thanks"], programme: ["now", "prog"], keepTree: ["tree", "pic"], keepsakes: ["more", "keep"] };
var current = "now", segOf = { play: store.get("ckc-playseg") || "spirit" };
function segIsEmpty(view, seg) {
  var els = document.querySelectorAll('#view-' + view + ' [data-in="' + seg + '"]');
  for (var i = 0; i < els.length; i++) if (!els[i].hidden) return false;
  return true;
}
/* one job per screen: a tab with several jobs shows one segment at a time */
function showSeg(view, seg) {
  var nav = document.querySelector('.segs[data-for="' + view + '"]');
  if (!nav) return;
  var btns = [].slice.call(nav.querySelectorAll("button[data-seg]"));
  btns.forEach(function (b) { b.hidden = segIsEmpty(view, b.dataset.seg); });
  if (btns.every(function (b) { return b.hidden; })) btns[0].hidden = false;
  var ok = btns.filter(function (b) { return !b.hidden && b.dataset.seg === seg; })[0];
  seg = ok ? seg : btns.filter(function (b) { return !b.hidden; })[0].dataset.seg;
  segOf[view] = seg; if (view === "now") document.body.dataset.nowseg = seg;
  btns.forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.seg === seg ? "true" : "false"); });
  [].forEach.call(document.querySelectorAll("#view-" + view + " [data-in]"), function (e) { e.classList.toggle("segoff", e.dataset.in !== seg); });
  if (view === "tree") { if (holding && seg !== "tree") setHolding(false); setTimeout(fitTree, 0); }
  if (typeof bannerQueue === "function") setTimeout(bannerQueue, 0); // which notifications float, and where, depends on the section
}
[].forEach.call(document.querySelectorAll(".segs"), function (nav) {
  nav.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-seg]"); if (!b) return;
    showSeg(nav.dataset.for, b.dataset.seg); window.scrollTo(0, 0);
    if (nav.dataset.for === "play") store.set("ckc-playseg", segOf.play); // Play remembers the last section on this phone
    if (typeof applyUpdate === "function") applyUpdate(false); // a section change is a safe moment for a waiting update, like a tab change
    if (nav.dataset.for === "tree" && b.dataset.seg === "spark") refreshQr();
  });
});
function refreshSegs() { if (segOf[current]) showSeg(current, segOf[current]); }
var singShown = null;
function show(name, anchor, seg) {
  if (VIEWS.indexOf(name) < 0) name = "now"; // "host" when signed out is the host sign-in screen
  current = name; document.body.dataset.view = name; setTimeout(fitTree, 0); setTimeout(bannerQueue, 0);
  // arriving on Sing during the sing-along opens the carol everyone is singing, once per carol
  if (name === "sing" && lastSing && singShown !== lastSing && !rdKey && !/^#carol-/.test(location.hash)) { singShown = lastSing; var sk = lastSing; setTimeout(function () { if (!rdKey && current === "sing") { rdPushed = true; location.hash = "#carol-" + sk; } }, 0); }
  [].forEach.call(document.querySelectorAll("details.tile[open]"), function (d) { d.open = false; });
  VIEWS.forEach(function (v) { $("view-" + v).hidden = v !== name; });
  showSeg(name, seg || segOf[name] || "");
  [].forEach.call(document.querySelectorAll("#tabs a"), function (a) {
    var on = a.dataset.tab === name, was = a.classList.contains("on");
    a.classList.toggle("on", on); if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    if (on && !was) { a.classList.remove("sel"); void a.offsetWidth; a.classList.add("sel"); clearTimeout(a.selT); a.selT = setTimeout(function () { a.classList.remove("sel"); }, 1200); }
  });
  if (anchor && $(anchor) && !/^(notes|requests|photos|thanks|programme)$/.test(anchor)) $(anchor).scrollIntoView({ block: "start" }); else window.scrollTo(0, 0);
  if (name === "tree") { $("treeDot").hidden = true; refreshQr(); }
}
function route() {
  var h = location.hash.replace(/^#/, "");
  if (/^host=|code=/.test(h)) return;
  if (h === "welcome") { showWelcome = true; history.replaceState(null, "", "#now"); h = "now"; }
  if (h === "shared") { history.replaceState(null, "", "#play"); show("play", null, "spirit"); loadShareResult(); return; }
  if (ANCHOR[h]) show(ANCHOR[h][0], h, ANCHOR[h][1]); else if (h.indexOf("carol-") === 0) { show("sing"); openCarol(h.slice(6)); } else if (/^(player|piece)-\d/.test(h)) { if (current !== "now" || segOf.now !== "prog") show("now", null, "prog"); openPV(h); } else show(h || "now");
}
window.addEventListener("hashchange", route);
// a tab whose link matches the address already (after an in-page jump to another tab) gives no hashchange: show it anyway
[].forEach.call(document.querySelectorAll("#tabs a[data-tab]"), function (a) {
  a.addEventListener("click", function () { if (a.getAttribute("href") === location.hash && current !== a.dataset.tab) show(a.dataset.tab); });
});

/* ---------- festive tap feedback: a gentle haptic and a small gold sparkle ----------
   Android: the Vibration API. iPhone (Safari 18+): tapping a hidden switch control gives the system haptic.
   Nothing on reduced-motion phones except the haptic. */
var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
var hx = null;
function haptic(strong) {
  if (navigator.vibrate) { try { navigator.vibrate(strong ? [10, 40, 14] : 7); } catch (e) {} return; }
  if (!/iPhone|iPad|iPod/.test(navigator.userAgent) && !(navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return;
  if (!hx) {
    hx = document.createElement("label"); hx.className = "hx"; hx.setAttribute("aria-hidden", "true");
    var inp = document.createElement("input"); inp.type = "checkbox"; inp.setAttribute("switch", ""); inp.tabIndex = -1;
    hx.appendChild(inp); document.body.appendChild(hx);
  }
  hx.click();
}
function sparkle(x, y, n) {
  if (still) return;
  for (var i = 0; i < n; i++) {
    var sp = document.createElement("i"), a = (i / n) * Math.PI * 2 + Math.random() * .6, d = 18 + Math.random() * 16;
    sp.className = "spk" + (i % 3 === 0 ? " red" : "");
    sp.style.left = x + "px"; sp.style.top = y + "px";
    sp.style.setProperty("--dx", (Math.cos(a) * d).toFixed(1) + "px"); sp.style.setProperty("--dy", (Math.sin(a) * d - 6).toFixed(1) + "px");
    document.body.appendChild(sp);
    setTimeout(sp.remove.bind(sp), 650);
  }
}
document.addEventListener("click", function (e) {
  var t = e.target.closest && e.target.closest("button, .btn, .tabs a, .opts button, .chips button");
  if (!t || t.disabled || t.closest(".hx")) return;
  var big = t.id === "cheerBtn" || t.id === "rvOk" || t.closest("#jiOpts");
  haptic(big);
  var x = e.clientX, y = e.clientY;
  if (!x && !y) { var r = t.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }
  sparkle(x, y, big ? 7 : 4);
}, true);

/* ---------- live state ---------- */
var S = { now: -1, cheers: 0, requests: [], messages: [], notes: { open: false, count: 0, counts: [] }, teams: null, moment: null, quest: null, tree: {}, spark: {}, chain: [], leaders: [], guests: 0 };
var ME = null, live = false, everLive = false, showWelcome = false;
function setConn(ok) {
  live = ok; if (ok) everLive = true;
  var c = $("conn");
  if (ok) { c.hidden = true; flushOutbox(); flushCheers(); return; }
  c.hidden = false;
  c.textContent = everLive ? "Reconnecting… your taps are kept and will send when you’re back." : "Live features are offline. The programme and words still work.";
}
function applyGame(d) {
  var before = S.star ? S.star.at : 0;
  ["teams", "moment", "quest", "tree", "spark", "chain", "leaders", "guests", "star", "family", "notice", "acts", "sound"].forEach(function (k) { if (d[k] !== undefined) S[k] = d[k]; });
  renderSoundCtl();
  renderNotice();
  if (S.star && S.star.at !== before && ME && S.star.nick === ME.nick) loadMe(); // the winner's phone learns it has won from /api/me
  renderHostStar();
}
/* ---------- the star: the winner earned it and picks a child to hang it (no child names anywhere) ---------- */
var swShownAt = 0;
function renderStarWin() {
  var st = ME && ME.star, box = $("starWin");
  if (!st || !st.won) { box.hidden = true; return; }
  if (st.at === swShownAt && box.hidden) return; // dismissed after choosing
  if (!st.chose) {
    swShownAt = st.at; box.hidden = false;
    $("swTitle").textContent = "You earned the star!"; $("swBody").textContent = "Choose a child to hang it on the tree.";
    var k = $("swKids"); k.textContent = ""; k.hidden = false; $("swOther").hidden = false; $("swOk").hidden = true; $("swLater").hidden = false;
    (st.kids || []).forEach(function (n) { var b = el("button", null, "My child: card " + n); b.type = "button"; b.addEventListener("click", function () { starPick(n); }); k.appendChild(b); });
    $("swNote").textContent = st.tickets + (st.tickets === 1 ? " ticket" : " tickets") + " in a draw of " + st.pool + ". Nobody else sees who you choose: the TV only says that a child was chosen.";
    var ic = $("swIcon"); ic.textContent = ""; ic.appendChild(ico("star", 56));
  } else if (st.at === swShownAt && !box.hidden) showStarFind();
}
function showStarFind() { $("swTitle").textContent = "Find your child and bring them to the tree"; $("swBody").textContent = "The star is waiting. The TV says you chose a child to hang it."; $("swKids").hidden = true; $("swOther").hidden = true; $("swNote").textContent = ""; $("swOk").hidden = false; $("swLater").hidden = true; }
function starPick(card) {
  $("swNote").textContent = "Telling the TV…";
  post("/api/star/pick", { card: card }).then(function (r) { if (r.me) ME = r.me; showStarFind(); }, function (e) { $("swNote").textContent = e.status && e.message ? e.message : "Couldn’t reach the server. Try again."; });
}
$("swOther").addEventListener("click", function () { starPick("other"); });
$("swOk").addEventListener("click", function () { $("starWin").hidden = true; });
$("swLater").addEventListener("click", function () { $("starWin").hidden = true; toast("No rush: the card comes back in a minute. If no child is chosen in 3 minutes the hosts may draw again."); setTimeout(function () { swShownAt = 0; renderStarWin(); }, 60000); });
var hostStarSeen = { at: 0, t: 0 };
function renderHostStar() {
  if (!isHost()) return;
  var st = S.star;
  $("starAgainRow").hidden = !st;
  if (!st) return;
  if (st.at !== hostStarSeen.at) hostStarSeen = { at: st.at, t: Date.now() };
  var waited = Math.max(Date.now() - hostStarSeen.t, Date.now() - (st.at + (clockSkew || 0))), late = !st.chose && waited > 3 * 60 * 1000;
  $("starNote").textContent = st.chose ? st.nick + " earned the star (" + st.tickets + " tickets in " + st.pool + ") and chose a child to hang it." : late ? st.nick + " hasn’t chosen a child after 3 minutes. Draw again, or wait." : "Drawn: " + st.nick + ", " + st.tickets + " tickets in a draw of " + st.pool + ". Waiting for them to choose a child.";
  $("starAgain").hidden = st.chose || !late;
}
setInterval(function () { if (S.star && !S.star.chose) renderHostStar(); }, 15000);
$("starAgain").addEventListener("click", function () { hostAct("/api/host/star", { redraw: true }); });
$("starClear").addEventListener("click", function () { hostAct("/api/host/star", { clear: true }); });
/* Notes are sealed until the host opens them: the stream carries counts only; the host fetches the words with the key. */
var hostNotesT = null;
function applyNotes(d) {
  if (d.notes) S.notes = d.notes;
  if (S.notes.open || !isHost()) { S.messages = d.messages || []; return; }
  clearTimeout(hostNotesT);
  hostNotesT = setTimeout(loadHostNotes, 150);
}
function loadHostNotes() {
  if (!isHost()) return;
  getJSON("/api/host/notes", true).then(function (j) { S.notes = j.notes; S.messages = j.messages; renderNotes(); renderHostNotes(); }, function () {});
}
function apply(type, d) {
  if (type === "state" || type === "reset") {
    if (d.locked) { // the afterglow is over: only the thank-you, and nothing personal left on this phone
      if (!C.LOCKED) PERSONAL.forEach(store.del);
      C.LOCKED = true; applyAfter(d); ME = null; renderMe(); renderAll(); return;
    }
    C.LOCKED = false;
    applyAfter(d); if (d.glow) S.glow = d.glow; S.now = d.now; S.nowAt = d.nowAt || 0; S.sing = d.sing || null; if (d.srv) srvSkew = Date.now() - d.srv; S.cheers = d.cheers || 0; S.requests = d.requests; applyNotes(d); applyGame(d); renderHostNotes();
    if (type === "reset") { shownCheers = S.cheers; myTree.setTree({}); }
    renderAll(); loadMe(); return;
  }
  if (type === "now") { S.now = d.now; S.nowAt = d.nowAt || 0; if (d.srv) srvSkew = Date.now() - d.srv; renderNow(); }
  if (type === "sing") { S.sing = d.sing || null; renderNow(); }
  if (type === "cheers") { var up = d.cheers > S.cheers; S.cheers = d.cheers; renderCheers(); if (up) myTree.twinkle(); renderLights(); }
  if (type === "requests") { S.requests = d.requests; renderWall(); if (!$("singPick").hidden) renderNow(); }
  if (type === "messages") { applyNotes(d); renderNotes(); renderHostNotes(); }
  if (type === "share") {
    S.cheers = Math.max(S.cheers, d.cheers || 0); renderCheers(); myTree.twinkle();
    if (ME && d.b === ME.nick) {
      // the one who showed the code: giving is worth more than receiving
      var gw = d.spirit ? (d.spirit.bw != null ? d.spirit.bw : Math.max(0, d.spirit.b - 25)) : null, gain = d.spirit ? Math.max(0, d.spirit.b - gw) : 0;
      var gh = d.spirit ? "You gave the cheer: +" + gain : "You gave the cheer to " + d.a;
      var t = gh + (d.spirit ? (d.spirit.b >= 100 ? ". Your spirit is full: 100%." : ". Your spirit is " + d.spirit.b + "%.") : "!") + " " + d.a + " scanned your code.";
      toast(t); shareWon(t);
      if (window.CKCTopUp) CKCTopUp.play({ role: "give", friend: d.a, head: gh, was: gw, level: d.spirit ? d.spirit.b : null });
      loadMe();
    }
    return;
  }
  if (type === "zone") { applyGame(d); renderGames(); renderTree(); if (ME && (ME.sticker === d.n || (ME.cards || []).indexOf(d.n) >= 0)) { showReveal(d.zone, d.n, d.k, d.spirit); loadMeSoon(); } return; }
  if (type === "game" || type === "hang") { applyGame(d); renderGames(); renderTree(); loadMeSoon(); renderGlow(); }
  if (type === "glow") { S.glow = d.glow; renderGlow(); }
  if (type === "likes") { if (S.glow) S.glow.likes = d.likes; if (window.ckcPhotos) ckcPhotos.likes(d.likes); renderGlow(); }
}
var es = null, pollT = null;
function poll() {
  getJSON("/api/state").then(function (d) { apply("state", d); setConn(true); }, function (e) { if (e.status === 401) location.reload(); setConn(false); });
}
function startPolling() { if (!pollT) { poll(); pollT = setInterval(poll, 6000); } }
function stopPolling() { clearInterval(pollT); pollT = null; }
function connect() {
  if (!("EventSource" in window)) { startPolling(); return; }
  es = new EventSource("/api/events");
  ["state", "reset", "now", "sing", "cheers", "requests", "messages", "game", "hang", "zone", "share", "glow", "likes"].forEach(function (t) {
    es.addEventListener(t, function (ev) { try { apply(t, JSON.parse(ev.data)); } catch (e) {} });
  });
  es.onopen = function () { setConn(true); stopPolling(); };
  es.onerror = function () { setConn(false); startPolling(); };
}
window.addEventListener("offline", function () { setConn(false); });
window.addEventListener("online", function () { if (es && es.readyState === 2) { es.close(); connect(); } poll(); });

/* ---------- me: nickname, team, baubles ---------- */
var meT;
function loadMeSoon() { clearTimeout(meT); meT = setTimeout(loadMe, 250); }
function loadMe() {
  getJSON("/api/me").then(function (m) {
    var had = ME && ME.unhung;
    ME = m; if (m.srv) clockSkew = Date.now() - m.srv; renderMe(); checkVisits(); renderSpark(); renderActs(); renderStarWin(); renderGlow(); // renderActs: the Share the cheer card needs ME, then the meter
    if (m.fresh) toast("The day started afresh. You’re " + m.nick + " now.");
    if (m.unhung > 0 && !had && current !== "tree") { $("treeDot").hidden = false; toast("You earned a bauble! Hang it on the Tree tab."); }
  }, function () { ME = null; renderMe(); });
}
function teamLabel(i) { var t = S.teams; return t && i >= 0 ? t.names[i] : ""; }
function ico(kind, px, team) { return CKCTree.icon(kind, px, team); }
function setChip() { var chip = $("meChip"); chip.textContent = ""; if (!ME) return; if (S.teams) chip.appendChild(ico("team", 18, ME.team)); chip.appendChild(document.createTextNode((S.teams ? " " : "") + ME.nick)); }
function renderMe() {
  var chip = $("meChip");
  chip.hidden = !ME;
  if (ME) setChip();
  if (ME && showWelcome && !store.get("ckc-welcomed")) {
    $("welcome").hidden = false; $("wNick").textContent = ME.nick; $("wTeam").textContent = teamLabel(ME.team);
    $("wBy").textContent = ME.by && ME.by !== "the TV" ? ME.by + " passed the spark to you. Invite someone from the Tree tab!" : "Pass the spark on from the Tree tab: each phone that joins through you earns you a bauble.";
  }
  $("passon").hidden = !ME; if (typeof refreshSegs === "function") refreshSegs();
  if (ME) {
    $("myStats").textContent = ME.invites ? "You’ve brought in " + ME.invites + (ME.invites === 1 ? " phone" : " phones") + " and earned " + ME.baubles + (ME.baubles === 1 ? " bauble." : " baubles.") : (ME.baubles ? "You’ve earned " + ME.baubles + (ME.baubles === 1 ? " bauble." : " baubles.") : "");
    $("myTeam").textContent = "You’re " + ME.nick + ", playing for " + teamLabel(ME.team) + ". Tap to switch:";
  } else $("myTeam").textContent = "Join from a QR code to pick a team.";
  renderTray(); teamChips(); renderZones();
}
$("wOk").addEventListener("click", function () { $("welcome").hidden = true; store.set("ckc-welcomed", "1"); tourSoon(); });
/* ---------- the spotlight tour: the fun places, once after a guest first joins; "Show me around" in More replays it ----------
   Each step is on only when the host has that activity on, and each caption says what the control does today
   (numbers from the server's rules). Never over a question or the music; a question that opens ends it at once. */
function tourQuiet() {
  if (S.moment && S.moment.open && myAnswers[S.moment.id] == null) return false;  // a question waiting for an answer
  var k = C.stage(C.liveNow(S.now, sinceHost())).kind; if (k === "play" || k === "sing") return false; // a performance or the sing-along
  return $("welcome").hidden && $("reveal").hidden && !($("starWin") && !$("starWin").hidden);
}
function tourSteps() {
  var A = acts(), j = jumpInfo(), sp = spiritOn(), out = [];
  var onPlay = function (seg) { return function () { show("play", null, seg); }; };
  if (sp) out.push({ go: onPlay("spirit"), el: function () { return $("spiritBar"); }, title: "Your Christmas spirit",
    text: "Your own meter. It runs down slowly, so top it up now and then. Only you see it." });
  if (A.share && ME) out.push({ go: onPlay("spirit"), el: function () { return $("spShare"); }, title: "Share the cheer",
    text: "Show your code to a friend, or scan theirs. +25% for the one who shows, +20% for the one who scans. Once with each friend." });
  if (sp && A.jump && j && j.on) out.push({ go: onPlay("spirit"), el: function () { return $("spJump"); }, title: "Jump to refill",
    text: "Tap, then jump " + j.need + " times with your phone in your hand for +" + j.add + "%. Up to " + (j.n + j.left) + " times a day. Share the cheer to unlock the next jump." });
  if (sp && A.zones) out.push({ go: onPlay("spirit"), el: function () { return $("spZones"); }, title: "Zone tablets",
    text: A.stickers ? "Tap your card on the tablet at the Piano, the Garden or the Coals to fill right up. Visit all three for an extra ticket in the star draw."
                     : "Type the code from the sign at the Piano, the Garden or the Coals to fill right up. Visit all three for an extra ticket in the star draw." });
  out.push({ go: function () { show("tree"); }, el: function () { return document.querySelector('#tabs a[data-tab="tree"]'); }, title: "The big tree",
    text: "Get a game right or invite a friend to earn baubles, then hang them here on the TV tree. Every bauble is another ticket in the star draw." });
  return out.slice(0, 5);
}
function runTour(replay) {
  if (!window.CKCTour || CKCTour.open()) return false;
  var from = current, seg = segOf[from];
  return CKCTour.start(tourSteps(), { ok: tourQuiet, done: function () { store.set("ckc-tour", "1"); show(replay ? "more" : "now", null, replay ? "notes" : seg); } });
}
var tourT = 0;
function tourSoon() { // just after the welcome closes; waits (up to 10 minutes) for a quiet moment
  if (store.get("ckc-tour")) return;
  if (navigator.webdriver && !store.get("ckc-tour-test")) return; // automated checks opt in (test/tour.cjs); a real phone never has webdriver
  var tries = 0; clearInterval(tourT);
  tourT = setInterval(function () { tries++; if (store.get("ckc-tour") || tries > 120) { clearInterval(tourT); return; } if (ME && tourQuiet()) { clearInterval(tourT); runTour(false); } }, 5000);
  setTimeout(function () { if (!store.get("ckc-tour") && ME && tourQuiet()) { clearInterval(tourT); runTour(false); } }, 900);
}
$("earnInvite").addEventListener("click", function () { closeTreeSheet(); history.replaceState(null, "", "#tree"); show("tree", null, "spark"); });
$("earnGames").addEventListener("click", function () { closeTreeSheet(); history.replaceState(null, "", "#play"); show("play", null, "team"); var d = document.querySelector('#view-play details.explain[data-in="team"]'); if (d) d.open = true; });
var hbGuests = [];
function hbDraw() { // one row per guest: nickname, baubles, and a big Give button
  var q = $("hbFind").value.trim().toLowerCase(), ul = $("hbList"); ul.textContent = "";
  var shown = hbGuests.filter(function (g) { return !q || g.nick.toLowerCase().indexOf(q) >= 0; });
  shown.slice(0, 60).forEach(function (g) {
    var li = el("li"), nm = el("span", "hbn", g.nick), ct = el("span", "hbc", g.baubles + (g.baubles === 1 ? " bauble" : " baubles"));
    var b = el("button", "hbgive", "Give 1"); b.type = "button"; b.setAttribute("aria-label", "Give " + g.nick + " a bauble");
    b.addEventListener("click", function () {
      b.disabled = true;
      post("/api/host/bauble", { nick: g.nick }, true).then(function (r) {
        g.baubles = r && r.baubles != null ? r.baubles : g.baubles + 1; toast("Gave " + g.nick + " a bauble. They have " + g.baubles + " now."); hbDraw();
      }, function (e) { b.disabled = false; toast(e.status === 404 ? "No one by that nickname." : e.status === 403 ? "Host key not accepted." : "Couldn’t reach the server."); });
    });
    li.appendChild(nm); li.appendChild(ct); li.appendChild(b); ul.appendChild(li);
  });
  $("hbCount").textContent = hbGuests.length ? (shown.length > 60 ? "Showing 60 of " + shown.length + ". Type more of the nickname." : hbGuests.length + (hbGuests.length === 1 ? " guest" : " guests") + " · " + hbGuests.reduce(function (t, g) { return t + g.baubles; }, 0) + " baubles given in all") : "No guests yet.";
}
function hbLoad() { getJSON("/api/host/guests", true).then(function (j) { hbGuests = j.guests || []; hbDraw(); hbJoinNote(j.joinGift | 0); }, function () { $("hbCount").textContent = "Couldn’t load the guest list. Check the host key."; }); }
$("hbTile").addEventListener("toggle", function () { if (this.open) hbLoad(); });
$("hbFind").addEventListener("input", hbDraw);
var hbArm = 0;
function hbN() { var r = document.querySelector('input[name="hbN"]:checked'); return r ? +r.value : 5; }
function hbAllLabel() { var n = hbN(); $("hbAll").textContent = "Give everyone " + n + (n === 1 ? " bauble" : " baubles"); }
function hbJoinNote(n) { $("hbJoin").textContent = n ? "New joiners get " + n + (n === 1 ? " bauble" : " baubles") + " when they join." : "New joiners start with none."; $("hbNew").checked = !!n; }
[].forEach.call(document.querySelectorAll('input[name="hbN"]'), function (r) { r.addEventListener("change", function () { hbArm = 0; hbAllLabel(); }); });
$("hbAll").addEventListener("click", function () { // a second tap within 4 seconds, so a stray tap never gives
  var b = this, n = hbN();
  if (Date.now() - hbArm > 4000) { hbArm = Date.now(); b.textContent = "Tap again: " + n + " for every guest" + ($("hbNew").checked ? " and new joiners" : ""); setTimeout(function () { if (Date.now() - hbArm >= 3900) hbAllLabel(); }, 4000); return; }
  hbArm = 0; hbAllLabel();
  post("/api/host/bauble", { all: true, n: n, newJoiners: $("hbNew").checked }, true).then(function (r) {
    var g = (r && r.given) | 0; toast("Gave " + n + (n === 1 ? " bauble" : " baubles") + " to " + g + (g === 1 ? " guest." : " guests.")); hbJoinNote(r && r.joinGift); hbLoad();
  }, function (e) { toast(e.status === 403 ? "Host key not accepted." : "Couldn’t reach the server."); });
});
var agArm = 0;
function renderAfterTile() {
  var t = todayKey(), end = C.afterEnd(), over = t > end || C.LOCKED;
  $("agSum").textContent = over ? "The Encore is over" : "Encore until " + C.dayName(end);
  $("agNote").textContent = over ? (C.LOCKED ? "The app is locked: guests see only the thank-you. The archive below is kept for 30 days unless you delete it sooner." : "Guests see the thank-you.")
    : "Until the end of " + C.dayName(end) + " guests keep their nicknames and can cheer, share photos, leave notes, review, hang baubles and play. Then the app locks for guests and you keep the archive.";
  $("agEnd").hidden = !(t > C.EVENT_DAY && t <= end) || C.LOCKED;
  $("agDel").hidden = !over;
}
$("agTile").addEventListener("toggle", function () { if (this.open) renderAfterTile(); });
$("agEnd").addEventListener("click", function () { // a second tap within 4 seconds, so a stray tap never ends it
  var b = this;
  if (Date.now() - agArm > 4000) { agArm = Date.now(); b.textContent = "Tap again to lock the app for guests now"; setTimeout(function () { b.textContent = "End the Encore now"; }, 4000); return; }
  agArm = 0; b.textContent = "End the Encore now";
  post("/api/host/afterglow", { end: true }, true).then(function (r) { C.AFTER_END = r.afterEnd; store.set("ckc-afterend", r.afterEnd); toast("The Encore has ended. Guests see the thank-you; you keep the archive."); renderAfterTile(); renderNow(); },
    function (e) { toast(e.status === 403 ? "Host key not accepted." : e.message || "Couldn’t reach the server."); });
});
/* the archive: the hosts' read-only copy, nicknames only; player and moment names are added here from the programme */
$("agDl").addEventListener("click", function () {
  getJSON("/api/host/archive", true).then(function (a) {
    a.notes.forEach(function (n) { n.to = PERF[n.to] ? PERF[n.to].name : n.to; });
    a.favourite = C.MOMENTS.map(function (m, i) { return { moment: m, votes: a.favourite[i] | 0 }; });
    var blob = new Blob([JSON.stringify(a, null, 2)], { type: "application/json" }), u = URL.createObjectURL(blob), l = el("a");
    l.href = u; l.download = "carols-keys-coals-archive.json"; document.body.appendChild(l); l.click(); l.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
    var pl = function (n, w) { return n + " " + w + (n === 1 ? "" : "s"); };
    formMsg("agMsg", "Downloaded: " + pl(a.counts.guests, "guest") + ", " + pl(a.counts.baubles, "bauble") + ", " + pl(a.counts.notes, "note") + ", " + pl(a.counts.reviews, "review") + ".");
  }, function (e) { formMsg("agMsg", e.status === 403 ? "Host key not accepted." : "Couldn’t reach the server.", true); });
});
$("agZip").addEventListener("click", function () { $("hpZip").click(); });
var agDelArm = 0;
$("agDel").addEventListener("click", function () { // two taps; it cannot be undone
  var b = this;
  if (Date.now() - agDelArm > 5000) { agDelArm = Date.now(); b.textContent = "Tap again: delete it all for good"; setTimeout(function () { b.textContent = "Delete the archive and every photo"; }, 5000); return; }
  agDelArm = 0; b.textContent = "Delete the archive and every photo";
  post("/api/host/photos/deleteall", {}, true).then(function () { return post("/api/host/archive/delete", {}, true); }).then(function () {
    formMsg("agMsg", "Deleted: the archive and every photo and video are gone."); toast("The archive has been deleted."); if (window.ckcPhotos) ckcPhotos.refresh();
  }, function (e) { formMsg("agMsg", e.status === 403 ? "Host key not accepted." : "Couldn’t delete everything. Try again.", true); });
});
function agReviews() {
  getJSON("/api/host/reviews", true).then(function (j) {
    var ul = $("agRev"), L = j.reviews || []; ul.textContent = "";
    $("agRevSum").textContent = "Reviews (" + L.length + ")";
    if (!L.length) ul.appendChild(el("li", "empty", "No reviews yet."));
    L.forEach(function (r) {
      var li = el("li"); li.appendChild(el("span", "hh", r.hearts ? new Array(r.hearts + 1).join("♥") + " " : ""));
      li.appendChild(el("span", null, r.text || "(hearts only)")); li.appendChild(el("small", null, " · " + r.by));
      var x = el("button", "link", "Hide"); x.type = "button";
      x.addEventListener("click", function () { post("/api/host/hide", { kind: "review", id: r.id }, true).then(agReviews, function () { toast("Couldn’t hide it. Try again."); }); });
      li.appendChild(x); ul.appendChild(li);
    });
  }, function () { $("agRev").textContent = "Couldn’t load the reviews."; });
}
$("agRevBox").addEventListener("toggle", function () { if (this.open) agReviews(); });

/* ---------- the afterglow on guests' phones: Relive Saturday, favourite moment, review, tree counts ---------- */
function glowOn() { return document.body.dataset.stage === "glow"; }
function earned() { toast("You earned a gold-ribbon bauble! Hang it on the Tree tab."); loadMeSoon(); }
var rvBuilt = false, rvHearts = 0, rvTouched = false, glowPhotosAt = 0;
function renderKeepNote() { // the one-time retention banner, for guests already in as well as new ones
  var show = !!ME && (glowOn() || todayKey() === C.EVENT_DAY) && store.get("ckc-afterkeep") !== "0" && store.get("ckc-keepnote") !== "1";
  $("keepNote").hidden = !show; // v61: it floats with the other notifications over the top of the Now tab
}
$("keepNoteOk").addEventListener("click", function () { store.set("ckc-keepnote", "1"); $("keepNote").hidden = true; });
function renderGlow() {
  var on = glowOn(), G = S.glow || { fav: [], reviews: 0, likes: {} };
  $("relive").hidden = !on; $("treePeek").hidden = !on; $("reviewForm").hidden = !on || !ME;
  if (on) renderPeek(); $("glowStats").hidden = !on; $("noteHead").hidden = !on;
  [].forEach.call(document.querySelectorAll(".earnglow"), function (li) { li.hidden = !on; });
  $("earnGame").hidden = on; // live games need the host, so in the afterglow they are not a way to earn
  $("earnHang").hidden = !on; $("earnMore").hidden = !on; $("earnSub").hidden = !on; $("earnGames").hidden = on;
  if (on) $("earnSub").textContent = "Keep sharing until " + C.shortDay(C.afterEnd());
  renderEarnTitle();
  renderKeepNote();
  if (!on) return;
  if (!rvBuilt) {
    rvBuilt = true;
    PERF.forEach(function (P, i) {
      var li = el("li"); li.appendChild(el("b", null, P.name));
      li.appendChild(el("span", "rvp", P.p.map(function (k) { return PIECE[k].t; }).join(" · ")));
      var a = el("a", "rvph", "Photos"); a.href = "#photos"; a.setAttribute("aria-label", "Photos of " + P.name + "’s performance");
      a.addEventListener("click", function () { setTimeout(function () { if (window.ckcPhotos) ckcPhotos.filter(i); }, 0); });
      li.appendChild(a); $("rvProg").appendChild(li);
    });
  }
  var box = $("favs"), mine = ME && ME.fav != null ? ME.fav : -1; box.textContent = "";
  C.MOMENTS.forEach(function (m, i) {
    var b = el("button", "alt fav"); b.type = "button"; b.setAttribute("aria-pressed", String(mine === i));
    b.appendChild(el("span", null, m));
    if (mine >= 0) b.appendChild(el("span", "fn", String(G.fav[i] | 0)));
    b.addEventListener("click", function () { pickFav(i); }); box.appendChild(b);
  });
  $("favNote").textContent = mine >= 0 ? "Thanks! You picked " + C.MOMENTS[mine] + ". Tap another to change it. The numbers are everyone’s picks." : "Pick the moment you loved most. It earns you a gold-ribbon bauble.";
  renderHighlights(G.likes || {});
  var hung = Object.keys(S.tree || {}).length, np = window.ckcPhotos ? ckcPhotos.items().length : 0;
  $("gsNums").textContent = hung + (hung === 1 ? " bauble" : " baubles") + " hung · " + (S.guests | 0) + (S.guests === 1 ? " guest" : " guests") + " · " + np + (np === 1 ? " photo" : " photos");
  renderTicker();
  if (ME && ME.review && !rvTouched) { rvHearts = ME.review.hearts | 0; $("rvText").value = ME.review.text || ""; $("rvCount").textContent = String($("rvText").value.length); $("rvSend").textContent = "Update my review"; }
  drawHearts();
  if (Date.now() - glowPhotosAt > 30000 && window.ckcPhotos) { glowPhotosAt = Date.now(); ckcPhotos.refresh(); }
}
/* Now, in the Encore: a small look at the tree, which opens the Tree tab */
var peekTree = null;
function renderPeek() {
  if (!peekTree) peekTree = CKCTree.create($("peekTree"), { id: "pk", names: false });
  peekTree.setTree(S.tree || {}, true); peekTree.setLights(CKCTree.lights(S)); peekTree.setStar(!!S.star);
  var n = Object.keys(S.tree || {}).length, mine = ME ? ME.unhung | 0 : 0;
  $("peekN").textContent = (n === 1 ? "1 bauble" : n + " baubles") + " on our tree" + (mine ? " · " + mine + " of yours to hang" : "");
}
function renderHighlights(likes) {
  var list = window.ckcPhotos ? ckcPhotos.items() : [], ul = $("rvHiList");
  var loved = list.filter(function (it) { return it.kind !== "video" && likes[it.id]; }).sort(function (a, b) { return (likes[b.id] | 0) - (likes[a.id] | 0) || b.at - a.at; });
  var pick = (loved.length ? loved : list.filter(function (it) { return it.kind !== "video"; })).slice(0, 6);
  $("rvHi").hidden = !pick.length;
  var key = pick.map(function (it) { return it.id + ":" + (likes[it.id] | 0); }).join(",");
  if (ul.dataset.k === key) return; ul.dataset.k = key; ul.textContent = "";
  pick.forEach(function (it) {
    var li = el("li"), b = el("button", "rvhb"); b.type = "button"; b.setAttribute("aria-label", "Photo from " + (it.nick || "a guest") + (likes[it.id] ? ", " + likes[it.id] + " hearts" : ""));
    var im = el("img"); im.alt = ""; im.loading = "lazy"; im.src = "/api/photos/" + it.id + (it.thumb ? "/thumb" : ""); b.appendChild(im);
    if (likes[it.id]) b.appendChild(el("span", "lk", "♥ " + likes[it.id]));
    b.addEventListener("click", function () { ckcPhotos.open(it.id); });
    li.appendChild(b); ul.appendChild(li);
  });
}
function renderTicker() { // the newest few things: phones joining and baubles hung (nicknames only)
  var ev = [];
  (S.chain || []).forEach(function (c) { ev.push({ at: c.at, t: c.to + " joined from " + c.from + "’s code" }); });
  Object.keys(S.tree || {}).forEach(function (k) { var b = S.tree[k]; if (b.at) ev.push({ at: b.at, t: b.nick + " hung a" + (b.glow ? " gold-ribbon" : "") + " bauble" }); });
  ev.sort(function (a, b) { return b.at - a.at; });
  var ul = $("ticker"); ul.textContent = "";
  ev.slice(0, 5).forEach(function (e) { var li = el("li"); li.appendChild(el("span", null, e.t)); li.appendChild(el("small", null, " · " + agoText(e.at))); ul.appendChild(li); });
  ul.hidden = !ev.length;
}
function agoText(t) {
  var m = Math.round((Date.now() - srvSkew - t) / 60000);
  if (m < 1) return "just now"; if (m < 60) return m + " min ago";
  var h = Math.round(m / 60); if (h < 24) return h + (h === 1 ? " hour ago" : " hours ago");
  var d = Math.round(h / 24); return d + (d === 1 ? " day ago" : " days ago");
}
function pickFav(i) {
  post("/api/fav", { moment: i }).then(function (r) { if (r.me) ME = r.me; formMsg("favMsg", ""); if (r.earned) earned(); renderGlow(); renderTray(); },
    function (e) { formMsg("favMsg", isNetErr(e) ? "Couldn’t reach the server. Try again." : e.message, true); });
}
function drawHearts() {
  var box = $("rvHearts"); if (box.childNodes.length !== 5) { box.textContent = ""; for (var i = 1; i <= 5; i++) (function (n) { var b = el("button", "heart"); b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-label", n + (n === 1 ? " heart" : " hearts")); b.addEventListener("click", function () { rvTouched = true; rvHearts = rvHearts === n ? 0 : n; drawHearts(); }); box.appendChild(b); })(i); }
  [].forEach.call(box.childNodes, function (b, i) { b.textContent = i < rvHearts ? "♥" : "♡"; b.setAttribute("aria-checked", String(i + 1 === rvHearts)); b.classList.toggle("on", i < rvHearts); });
}
$("rvText").addEventListener("input", function () { rvTouched = true; $("rvCount").textContent = String(this.value.length); });
$("reviewForm").addEventListener("submit", function (ev) {
  ev.preventDefault();
  var t = $("rvText").value.trim();
  if (!t && !rvHearts) { formMsg("rvMsg", "Write a few words or pick some hearts first.", true); return; }
  post("/api/review", { text: t.slice(0, 280), hearts: rvHearts }).then(function (r) {
    if (r.me) ME = r.me; rvTouched = false; formMsg("rvMsg", "Thank you! The hosts will love reading it."); $("rvSend").textContent = "Update my review"; if (r.earned) earned(); renderTray();
  }, function (e) { formMsg("rvMsg", isNetErr(e) ? "Couldn’t reach the server. Try again." : e.message, true); });
});
$("tourAgain").addEventListener("click", function () { runTour(true); });


/* ---------- sticker zones: pair numbers, typed codes, reveals ---------- */
var ZONE_NAME = { piano: "At the piano", garden: "In the garden", coals: "By the coals" };
var ZONE_SVG = {
  piano: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 6v7M11 6v7M15 6v7M19 6v7M3 13h18"/>',
  garden: '<path d="M12 3.5l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/>',
  coals: '<path d="M12 3c1 3 4.5 5 4.5 9.2A4.5 4.5 0 0112 17a4.5 4.5 0 01-4.5-4.8c0-2 1-3.2 2-4.2.2 1.6 1 2.6 2 3 .3-2.6-.6-5.3.5-8z"/><path d="M5 20.5h14"/>'
};
var ZONE_ICON = { piano: "🎹", garden: "🌟", coals: "🔥" };
// reveal content lives in /zones.js (games branch); load it only if it is there, otherwise use a plain reveal
fetch("/zones.js", { method: "HEAD", credentials: "same-origin" }).then(function (r) {
  if (r.ok && /javascript/.test(r.headers.get("Content-Type") || "")) { var sc = document.createElement("script"); sc.src = "/zones.js"; document.body.appendChild(sc); }
}, function () {});
function seenSet() { try { return JSON.parse(store.get("ckc-seen") || "{}"); } catch (e) { return {}; } }
function markSeen(key) { var s = seenSet(); s[key] = 1; store.set("ckc-seen", JSON.stringify(s)); }
function showReveal(zone, n, k, sp) {
  spiritLine(sp);
  var key = n + "|" + zone + "|" + k; markSeen(key);
  var r = null;
  try { if (window.CKCZones && CKCZones.reveal) r = CKCZones.reveal(zone, n, k, { now: C.liveNow(S.now, sinceHost()), PERF: PERF, PIECE: PIECE }); } catch (e) { r = null; }
  if (!r) r = { icon: ZONE_ICON[zone] || "✨", title: k > 1 ? "Back again!" : "You found a zone!", body: (ZONE_NAME[zone] || "A zone") + ": your scan lit a light on the tree." };
  // drawn zone icon (emoji look different on every phone)
  $("rvIcon").innerHTML = '<svg viewBox="0 0 24 24" class="rvsvg" aria-hidden="true">' + (ZONE_SVG[zone] || ZONE_SVG.garden) + "</svg>";
  $("rvZone").textContent = (ZONE_NAME[zone] || "") + (n && n !== "me" ? " · No. " + n : "");
  $("rvTitle").textContent = r.title || ""; $("rvBody").textContent = r.body || "";
  $("rvSecret").hidden = !r.secret; $("rvSecret").textContent = r.secret || "";
  $("reveal").hidden = false; $("rvOk").focus();
  if (navigator.vibrate) try { navigator.vibrate([20, 40, 20]); } catch (e) {}
}
$("rvOk").addEventListener("click", function () { $("reveal").hidden = true; });
function checkVisits() {
  // catches scans missed while offline or polling: show the newest one not seen yet
  if (!ME || !ME.visits) return;
  var seen = seenSet(), latest = null;
  Object.keys(ME.visits).forEach(function (n) {
    ME.visits[n].forEach(function (v) { var key = n + "|" + v.zone + "|" + v.k; if (!seen[key]) { seen[key] = 1; if (!latest || v.at > latest.at) latest = { n: n === "me" ? "me" : +n, zone: v.zone, k: v.k, at: v.at }; } });
  });
  store.set("ckc-seen", JSON.stringify(seen));
  if (latest && $("reveal").hidden) showReveal(latest.zone, latest.n, latest.k);
}
var LABELS = [["me", "Me"], ["spouse", "Spouse"], ["child", "Child"], ["niece", "Niece/nephew"], ["guest", "Guest"]];
var famLabel = "";
LABELS.forEach(function (L) {
  var b = el("button", "chip", L[1]); b.type = "button"; b.setAttribute("aria-pressed", "false"); b.dataset.label = L[0];
  b.addEventListener("click", function () { famLabel = famLabel === L[0] ? "" : L[0]; paintLabels(); $("famN").focus(); });
  $("famLabels").appendChild(b);
});
function paintLabels() { [].forEach.call($("famLabels").querySelectorAll("button"), function (b) { b.setAttribute("aria-pressed", b.dataset.label === famLabel ? "true" : "false"); }); }
function labelName(k) { for (var i = 0; i < LABELS.length; i++) if (LABELS[i][0] === k) return LABELS[i][1]; return ""; }
function famNumbers() { var l = (ME.sticker ? [ME.sticker] : []); (ME.cards || []).forEach(function (n) { if (l.indexOf(n) < 0) l.push(n); }); return l; }
/* ---------- Christmas spirit: this phone's own meter. It only nudges: an empty meter blocks nothing. ---------- */
var ZONE_WORDS = { piano: "the piano", garden: "the garden", coals: "the coals" };
function spiritOn() { var A = acts(); return !!(A.spirit && (A.zones || A.share) && ME && ME.spirit); }
function spiritLevel() {
  if (!spiritOn()) return 100;
  var sp = ME.spirit, ms = ME.spiritMs == null ? 4500000 : ME.spiritMs; // 0: the afterglow, the meter holds
  return Math.max(0, Math.min(100, sp.v - (ms ? (Date.now() - (sp.t + clockSkew)) / ms * 100 : 0)));
}
var clockSkew = 0;
function spiritWord(v) { return v >= 90 ? "Full" : v >= 25 ? "Good" : v > 0 ? "Running low" : "Empty"; }
function renderSpirit() {
  var on = spiritOn(); $("spiritCard").hidden = !on;
  if (!on) { spiritBanner(false); if (ME) { $("shareLow").hidden = true; $("shareShow").hidden = false; } renderJump(); return; }
  var A = acts(), v = Math.round(spiritLevel()), fresh = !(ME.spirit.v > 0); // fresh: never filled yet
  var cls = v >= 90 ? "full" : v >= 25 ? (v < 60 ? "mid" : "") : v > 0 ? "low" : "empty";
  $("spiritBar").setAttribute("aria-valuenow", String(v)); $("spiritBar").setAttribute("aria-valuetext", v + "%, " + spiritWord(v));
  $("spiritCard").className = "card spiritcard " + cls;
  globeShow(v);
  $("spiritTxt").textContent = v >= 90 ? "Full of Christmas spirit!" : v >= 25 ? "It runs down slowly. Top it up now and then." : v > 0 ? "Running low. Time for a top-up." : "Empty! Go and refill. (It only nudges: nothing is blocked, but you need 15% to give the cheer.)";
  // the ways to fill it, only the ones that are really on this screen
  $("spShare").hidden = !A.share;
  var last = ME.spirit.z;
  $("spZones").hidden = !A.zones;
  $("spZonesL").textContent = A.share ? (A.stickers ? "Or tap your card on a zone tablet:" : "Or type the zone code at a sign:") : (A.stickers ? "Tap your card on a zone tablet:" : "Type the zone code at a sign:");
  [].forEach.call(document.querySelectorAll("#spZones .zchip"), function (b) { var l = b.dataset.z === last; b.classList.toggle("last", l); b.setAttribute("aria-label", b.textContent + (l ? ", your last zone: try another" : "")); });
  renderAlertBtn();
  renderGive(v);
  renderJump();
  spiritWatch(v);
}
/* The snow globe: every rise in this phone's spirit (a zone, a share either way round, a jump, a tablet read)
 * plays the "Fill it up" top-up; the slow run-down just updates it. */
var GLOBE = null, globeV = null, globeBusy = 0;
function globeShow(v) {
  if (!window.CKCGlobe) { $("spiritPct").textContent = v + "%"; $("spiritState").textContent = spiritWord(v); return; }
  if (!GLOBE) GLOBE = CKCGlobe.mount($("spiritBar"), { pct: $("spiritPct"), word: $("spiritState"), value: v, style: CKCGlobe.look() });
  if (globeV === v) return;
  if (globeV != null && v > globeV + 1 && !$("reveal").hidden) { clearTimeout(globeShow.w); globeShow.w = setTimeout(function () { globeShow(Math.round(spiritLevel())); }, 400); return; } // a zone reveal is up: pop once it closes
  if (globeV != null && v > globeV + 1) { GLOBE.topUp(globeV, v, { card: $("spiritCard") }); globeBusy = Date.now() + 2600; }
  else if (Date.now() > globeBusy) GLOBE.set(v);
  else { clearTimeout(globeShow.t); globeShow.t = setTimeout(function () { if (GLOBE && globeV != null) GLOBE.set(globeV); }, globeBusy - Date.now() + 50); } // after the top-up finishes
  globeV = v; renderSoundCue();
}
function renderSoundCue() { $("spSound").hidden = !(window.CKCGlobe && CKCGlobe.locked()); }
$("spSound").addEventListener("click", function () { if (window.CKCGlobe) CKCGlobe.unlock(); setTimeout(renderSoundCue, 200); });
document.addEventListener("pointerdown", function once() { if (window.CKCGlobe) { CKCGlobe.unlock(); setTimeout(renderSoundCue, 200); } document.removeEventListener("pointerdown", once); }, true);
if (window.CKCGlobe) {
  $("swSnd").checked = CKCGlobe.sound; $("swVib").checked = CKCGlobe.vibrate;
  $("swSnd").addEventListener("change", function () { CKCGlobe.setSound($("swSnd").checked); renderSoundCue(); });
  $("swVib").addEventListener("change", function () { CKCGlobe.setVibrate($("swVib").checked); });
  var lookLabel = function () { $("swLook").textContent = CKCGlobe.look() === "globe" ? "Change look: tree lights" : "Change look: snow globe"; };
  lookLabel();
  $("swLook").addEventListener("click", function () { // flip between the snow globe and the tree lights, kept on this phone
    CKCGlobe.look(CKCGlobe.look() === "globe" ? "lights" : "globe"); lookLabel();
    if (GLOBE) { GLOBE.destroy(); GLOBE = null; var v = globeV; globeV = null; if (v != null) globeShow(v); }
    toast(CKCGlobe.look() === "globe" ? "Your spirit meter is a snow globe now." : "Your spirit meter is the tree lights now.");
  });
  $("swVibNote").textContent = navigator.vibrate ? "Sound plays after your first tap on the page." : "This phone can’t vibrate (iPhones can’t). Sound plays after your first tap on the page.";
} else $("sndSw").hidden = true;
/* A phone below ME.giveMin can't show its code (it can still type a friend's). */
function renderGive(v) {
  var low = spiritOn() && v < ((ME && ME.giveMin) || 15);
  $("shareLow").hidden = !low; $("shareShow").hidden = low;
  if (low && !$("shareBox").hidden) hideShareBox();
}
setInterval(function () { if (ME) renderSpirit(); }, 30000);
$("spShare").addEventListener("click", function () { show("play", null, "spirit"); $("shareCard").hidden = false; if ($("shareBox").hidden) $("shareShow").click(); setTimeout(function () { $("shareCard").scrollIntoView({ block: "start", behavior: "smooth" }); }, 30); });
[].forEach.call(document.querySelectorAll("#spZones .zchip"), function (b) { b.addEventListener("click", function () { $("zonesCard").scrollIntoView({ block: "start", behavior: "smooth" }); }); });

/* ---------- low-spirit alert: a phone notification if allowed, otherwise a banner at the top of every tab ----------
 * No server push: a notification can only come while this page is open or was open a short while ago. */
var spPrev = null, spAlertAt = 0, spTouched = false, SP_GAP = 10 * 60 * 1000;
["pointerdown", "keydown"].forEach(function (t) { document.addEventListener(t, function () { spTouched = true; }, { once: true, capture: true }); });
function notifyOK() { return "Notification" in window && "serviceWorker" in navigator; }
var iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
function alertWanted() { return store.get("ckc-spalert") === "1"; }
function renderAlertBtn() {
  var b = $("spAlert"), n = $("spAlertNote"), on = alertWanted(), perm = notifyOK() ? Notification.permission : "none";
  b.textContent = on ? "Low-spirit alerts are on (tap to turn off)" : "Alert me when my spirit runs low";
  b.setAttribute("aria-pressed", String(on));
  if (!on) { n.textContent = ""; return; }
  n.textContent = perm === "granted" ? "You’ll get a phone notification when it runs low, while this page is open or was open a little while ago. Nothing is sent once you close it."
    : iOS && !standalone ? "On iPhone, notifications only work when this page is added to your Home Screen. Until then you’ll see a banner here when it runs low."
    : perm === "denied" ? "Notifications are blocked for this page in your phone’s settings, so you’ll see a banner here instead."
    : "You’ll see a banner at the top of the page when it runs low.";
}
$("spAlert").addEventListener("click", function () {
  if (alertWanted()) { store.del("ckc-spalert"); renderAlertBtn(); return; }
  store.set("ckc-spalert", "1");
  if (notifyOK() && Notification.permission === "default" && !(iOS && !standalone)) {
    try { Notification.requestPermission().then(renderAlertBtn, renderAlertBtn); } catch (e) { renderAlertBtn(); }
  }
  renderAlertBtn();
});
function quietNow() { var k = C.stage(following().now).kind; return k === "play" || k === "sing"; } // never over a performance or the sing-along
function spiritWatch(v) {
  var p = spPrev; spPrev = v;
  if (v >= 25) { spiritBanner(false); return; }
  if (p == null) return; // only when it runs down while we watch, never at load, never for a meter that starts empty
  var crossed = (p >= 25 && v < 25) ? "low" : (p > 0 && v === 0) ? "empty" : "";
  if (!crossed || quietNow() || Date.now() - spAlertAt < SP_GAP && crossed === "low") return;
  spAlertAt = Date.now();
  var text = crossed === "empty" ? "Your Christmas spirit is empty. Time for a top-up." : "Running low. Time for a top-up.";
  if (alertWanted() && notifyOK() && Notification.permission === "granted") {
    navigator.serviceWorker.ready.then(function (reg) {
      return reg.showNotification("Christmas spirit: " + v + "%", { body: text + " Share the cheer or visit a zone.", tag: "ckc-spirit", renotify: true, requireInteraction: false, silent: false, vibrate: [120, 60, 120], icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", data: { url: "/#play" } });
    }).catch(function () { spiritBanner(text, true); });
    if (document.visibilityState === "visible") spiritBanner(text, false);
    return;
  }
  spiritBanner(text, true);
}
var spBanShown = false;
function spiritBanner(text, loud) {
  var b = $("spBanner");
  if (!text) { b.hidden = true; spBanShown = false; return; }
  $("spBannerT").textContent = text; b.hidden = false; spBanShown = true;
  var r = $("ribbon"); b.style.top = (r ? r.offsetHeight : 0) + "px";
  if (!loud || !spTouched) return; // a chime only after this person has touched the page
  try { if (navigator.vibrate) navigator.vibrate([120, 60, 120]); } catch (e) {}
  try {
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    var ac = spiritBanner.ac || (spiritBanner.ac = new AC()); if (ac.state === "suspended") ac.resume();
    [784, 659].forEach(function (f, i) { var o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * 0.18; o.type = "sine"; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.55); });
  } catch (e) {}
}
$("spBannerX").addEventListener("click", function () { spiritBanner(false); });
$("spJump").addEventListener("click", function () { if ($("jumpGo").disabled) return; $("jumpGo").click(); setTimeout(function () { $("jumpCard").scrollIntoView({ block: "start", behavior: "smooth" }); }, 30); });
$("spBannerGo").addEventListener("click", function () { spiritBanner(false); show("play", null, "spirit"); setTimeout(function () { $("spiritCard").scrollIntoView({ block: "start", behavior: "smooth" }); }, 30); });
function spiritLine(sp) {
  var p = $("rvSpirit");
  if (!sp || !acts().spirit) { p.hidden = true; return; }
  p.hidden = false;
  p.textContent = sp.refilled ? "✨ Christmas spirit refilled to 100%!" : sp.same ? "Your spirit was topped up here a moment ago. Try a different zone." : "";
  if (!p.textContent) p.hidden = true;
}
function renderZones() {
  $("zonesCard").hidden = !ME || !acts().zones; refreshSegs();
  if (!ME) return;
  var ul = $("famList"); ul.textContent = "";
  var labels = ME.labels || {};
  famNumbers().forEach(function (n) {
    var lab = labels[n] || (n === ME.sticker ? "me" : "");
    var li = el("li"); li.appendChild(el("b", "famn", String(n)));
    var lb = el("button", "famtag" + (lab ? "" : " none"), lab ? labelName(lab) : "Whose? Tap to set"); lb.type = "button";
    lb.setAttribute("aria-label", "Number " + n + ": " + (lab ? labelName(lab) : "no label") + ". Tap to change");
    lb.addEventListener("click", function () {
      var i = -1; LABELS.forEach(function (L, j) { if (L[0] === lab) i = j; });
      var next = i + 1 < LABELS.length ? LABELS[i + 1][0] : "";
      zonePost("/api/me/card", { n: n, label: next }, "");
    });
    li.appendChild(lb);
    var x = el("button", "link", "Remove"); x.type = "button"; x.setAttribute("aria-label", "Remove number " + n);
    x.addEventListener("click", function () { zonePost("/api/me/card", { n: n, remove: true }, "Number " + n + " removed from this phone."); });
    li.appendChild(x); ul.appendChild(li);
  });
  ul.hidden = !famNumbers().length;
}
function zonePost(path, body, okMsg) {
  return post(path, body).then(function (r) {
    if (r.me) { ME = r.me; Object.keys(ME.visits || {}).forEach(function (n) { ME.visits[n].forEach(function (v) { markSeen(n + "|" + v.zone + "|" + v.k); }); }); renderMe(); }
    if (okMsg !== "") formMsg("zoneMsg", okMsg); return r;
  }, function (e) { formMsg("zoneMsg", isNetErr(e) ? "That didn’t send. Try again when you have signal." : e.message, true); throw e; });
}
$("famForm").addEventListener("submit", function (e) {
  e.preventDefault(); var n = parseInt($("famN").value, 10);
  if (!(n >= 1 && n <= 199)) { formMsg("zoneMsg", "Type the number printed on the card or sticker (1 to 199).", true); $("famN").focus(); return; }
  var body = { n: n }; if (famLabel) body.label = famLabel;
  var who = famLabel ? labelName(famLabel) + "’s" : "Number";
  zonePost("/api/me/card", body, "✓ " + (famLabel ? who + " number " + n : "Number " + n) + " added. Its surprises pop up on this phone.").then(function () {
    $("famN").value = ""; famLabel = ""; paintLabels();
  }, function () {});
});
$("codeForm").addEventListener("submit", function (e) {
  e.preventDefault(); var c = $("zoneCode").value.trim(); if (!c) return;
  post("/api/me/zone", { code: c }).then(function (r) {
    $("zoneCode").value = ""; formMsg("zoneMsg", "");
    var n = r.n || "me"; if (r.me) { ME = r.me; if (r.me.srv) clockSkew = Date.now() - r.me.srv; renderSpirit(); } showReveal(r.zone, n, r.k, r.spirit); loadMeSoon();
  }, function (e) { formMsg("zoneMsg", isNetErr(e) ? "That didn’t send. Try again when you have signal." : e.message, true); });
});

/* ---------- Add to Home Screen, matched to the phone ---------- */
var ua = navigator.userAgent;
var isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
var isAndroid = /Android/.test(ua);
var standalone = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
var inApp = /FBAN|FBAV|Instagram|Line\/|WhatsApp|Snapchat|GSA\//.test(ua);
var deferredPrompt = null;
window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); deferredPrompt = e; renderInstall(); });
window.addEventListener("appinstalled", function () { store.set("ckc-install", "done"); $("install").hidden = true; toast("Installed. Find Carols & Keys on your Home Screen."); });
function renderInstall(force) {
  var box = $("install"), ol = $("installSteps"), btn = $("installBtn");
  if (standalone || (!force && store.get("ckc-install"))) { box.hidden = true; return; }
  var steps = [];
  btn.hidden = true;
  if (isIOS && inApp) steps = ["Tap ••• or the compass icon and choose Open in Safari.", "In Safari, tap the Share button (the square with an arrow).", "Scroll down and tap Add to Home Screen, then Add."];
  else if (isIOS && /CriOS|FxiOS|EdgiOS/.test(ua)) steps = ["Tap the Share button (the square with an arrow) in the address bar.", "Tap Add to Home Screen, then Add.", "Don’t see it? Open this page in Safari and add it from there."];
  else if (isIOS) steps = ["Tap the Share button at the bottom of Safari (the square with an arrow).", "Scroll down and tap Add to Home Screen.", "Tap Add. Open Carols & Keys from your Home Screen."];
  else if (isAndroid && deferredPrompt) { steps = ["Tap Install the app below. It takes a second and uses almost no space."]; btn.hidden = false; }
  else if (isAndroid) steps = ["Tap the ⋮ menu at the top right of Chrome.", "Tap Install app or Add to Home screen.", "Tap Install, then open Carols & Keys from your Home Screen."];
  else { box.hidden = true; return; }
  ol.textContent = ""; steps.forEach(function (s) { ol.appendChild(el("li", null, s)); });
  $("installHow").hidden = !btn.hidden; // with an Install button there is nothing to explain
  box.hidden = false;
}
$("installBtn").addEventListener("click", function () {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  deferredPrompt.userChoice.then(function (c) { if (c.outcome === "accepted") store.set("ckc-install", "done"); deferredPrompt = null; renderInstall(); });
});
$("installX").addEventListener("click", function () { store.set("ckc-install", "later"); $("install").hidden = true; });
/* v61: floating, the install card is one line until asked: How opens the steps (an Android install button shows straight away) */
$("installHow").addEventListener("click", function () { var b = $("install"), on = !b.classList.contains("full"); b.classList.toggle("full", on); this.setAttribute("aria-expanded", on ? "true" : "false"); this.textContent = on ? "Hide" : "How"; });
if ($("installAgain")) $("installAgain").addEventListener("click", function () { store.del("ckc-install"); show("now"); renderInstall(true); if ($("install").hidden) toast(standalone ? "You’re already using the app." : "Open this page on your phone to add it."); });

/* the photo shortcut on Now opens the same camera as More > Photos */
$("nowPhoto").addEventListener("click", function () { show("more", null, "photos"); $("phCam").click(); });

/* ---------- Share the cheer: show my code (the same QR as Pass it on, plus a typed code), or type a friend's ---------- */
var shareT = 0;
function hideShareBox() { loadShareCode.shown = false; $("shareBox").hidden = true; $("shareShow").textContent = "Show my code"; clearTimeout(shareT); }
function loadShareCode() {
  clearTimeout(shareT);
  if ($("shareBox").hidden || current !== "play") { hideShareBox(); return; }
  Promise.all([getJSON("/api/qr"), post("/api/share/code", {})]).then(function (r) {
    drawQr($("shareQr"), r[0].url); $("shareCode").textContent = r[1].code;
    if (!loadShareCode.shown) { loadShareCode.shown = true; $("shareBox").scrollIntoView({ block: "nearest" }); }
    shareT = setTimeout(loadShareCode, 40000);
  }, function (e) { formMsg("shareMsg", e.message && e.status === 409 ? e.message : "Couldn’t get your code. Try again.", true); hideShareBox(); });
}
$("shareShow").addEventListener("click", function () {
  if (!$("shareBox").hidden) { hideShareBox(); return; }
  $("shareBox").hidden = false; $("shareShow").textContent = "Hide my code"; loadShareCode();
});
/* ---------- Jump to refill: count jumps with the motion sensor, then one small capped top-up from the server ----------
 * Only while this page is open and visible; it stops cleanly when the screen goes off. Shaking counts too: the
 * server caps it (JUMP_GAP, 3 a day, the next one locked until you share the cheer). */
var JMP = { on: false, n: 0, armed: true, last: 0, got: false, t0: 0, idle: 0, ac: null }, JMP_HI = 17, JMP_LO = 12, JMP_GAP = 330;
function jumpInfo() { return ME && ME.jump; }
function renderJump() {
  if (!JMP) return; // not set up yet
  var j = jumpInfo(), show = !!(ME && acts().jump && spiritOn() && j && j.on);
  $("jumpCard").hidden = !show; $("spJump").hidden = !show;
  if (!show) { if (JMP.on) jumpStop(""); return; }
  if (JMP.on) return;
  var b = $("jumpGo"), wait = j.wait - (Date.now() - (ME.srv + clockSkew));
  $("jumpOf").textContent = String(j.need); $("jumpIntro").textContent = "Tap, then jump " + j.need + " times with your phone in your hand for +" + j.add + "% Christmas spirit. Up to " + (j.n + j.left) + " times a day.";
  if (j.left <= 0) { b.disabled = true; b.textContent = "No more jumps today"; }
  else if (j.lock) { b.disabled = true; b.textContent = "Share the cheer with someone to unlock another jump"; }
  else if (wait > 0) { b.disabled = true; b.textContent = "Jump again in " + Math.ceil(wait / 60000) + " min"; }
  else { b.disabled = false; b.textContent = "Jump to refill"; }
  $("spJump").disabled = b.disabled; $("spJump").textContent = b.textContent; // the button under the meter says the same, reasons included
}
function jumpTick() {
  try {
    var C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    var ac = JMP.ac || (JMP.ac = new C()), o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
    o.type = "triangle"; o.frequency.setValueAtTime(880 + JMP.n * 40, t); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.18, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.1);
  } catch (e) {}
}
function onMotion(e) {
  var a = e.accelerationIncludingGravity; if (!a || a.x == null && a.y == null && a.z == null) return;
  JMP.got = true;
  var m = Math.sqrt((a.x || 0) * (a.x || 0) + (a.y || 0) * (a.y || 0) + (a.z || 0) * (a.z || 0)), now = Date.now();
  if (m < JMP_LO) JMP.armed = true;
  if (m > JMP_HI && JMP.armed && now - JMP.last >= JMP_GAP) {
    JMP.armed = false; JMP.last = now; JMP.idle = now; JMP.n++;
    var nb = $("jumpN"); nb.textContent = String(JMP.n); nb.classList.remove("hop"); void nb.offsetWidth; nb.classList.add("hop");
    jumpTick(); if (navigator.vibrate) { try { navigator.vibrate(25); } catch (x) {} }
    if (JMP.n >= ((jumpInfo() && jumpInfo().need) || 10)) jumpDone();
  }
}
function jumpWatch() {
  if (!JMP.on) return;
  var now = Date.now();
  if (!JMP.got && now - JMP.t0 > 2500) { jumpStop("This phone isn’t sending motion, so jumps can’t be counted here. Share the cheer or visit a zone instead.", true); return; }
  if (now - JMP.idle > 60000) { jumpStop("Stopped: no jumps for a minute. Tap to start again."); return; }
  JMP.w = setTimeout(jumpWatch, 500);
}
function jumpStart() {
  JMP.on = true; JMP.n = 0; JMP.armed = true; JMP.last = 0; JMP.got = false; JMP.t0 = JMP.idle = Date.now();
  $("jumpN").textContent = "0"; $("jumpCount").hidden = false; $("jumpGo").hidden = true; $("jumpStop").hidden = false;
  formMsg("jumpMsg", "Jump! Keep the screen on.");
  window.addEventListener("devicemotion", onMotion);
  jumpWatch();
}
function jumpStop(msg, err) {
  JMP.on = false; clearTimeout(JMP.w); window.removeEventListener("devicemotion", onMotion);
  $("jumpCount").hidden = true; $("jumpGo").hidden = false; $("jumpStop").hidden = true;
  if (msg != null) formMsg("jumpMsg", msg, !!err);
  renderJump();
}
function jumpDone() {
  var n = JMP.n; jumpStop(null); formMsg("jumpMsg", "Ten jumps! Topping up…");
  var was = Math.round(spiritLevel());
  post("/api/jump", { count: n }).then(function (r) {
    if (r.me) ME = r.me;
    var sp = r.spirit;
    formMsg("jumpMsg", sp ? "You jumped " + n + " times: +" + Math.max(0, sp.level - sp.was) + "%. Your spirit is " + sp.level + "%." : "You jumped " + n + " times!");
    if (window.CKCTopUp && sp) CKCTopUp.play({ role: "take", friend: n + " jumps", who: "From", head: "You jumped " + n + " times!", was: sp.was != null ? sp.was : was, level: sp.level });
    renderSpirit();
  }, function (e) { formMsg("jumpMsg", e.status && e.message ? e.message : "Couldn’t reach the server. Try again.", true); loadMe(); });
}
$("jumpGo").addEventListener("click", function () {
  var DM = window.DeviceMotionEvent;
  if (!DM) { formMsg("jumpMsg", "This phone can’t count jumps. Share the cheer or visit a zone instead.", true); return; }
  if (typeof DM.requestPermission === "function") { // iPhone and iPad (and newer Chrome): asked only from this tap
    DM.requestPermission().then(function (p) {
      if (p === "granted") jumpStart(); else formMsg("jumpMsg", "Motion access was turned down, so jumps can’t be counted. iPhone: close this page fully, open it again and tap Allow. Android: allow Motion sensors for this site in Chrome’s site settings.", true);
    }, function () { formMsg("jumpMsg", "This phone didn’t allow motion access. Share the cheer or visit a zone instead.", true); });
    return;
  }
  jumpStart();
});
window.__ckcSpirit = function (v) { if (ME) { ME.spirit = { v: v, t: Date.now() - clockSkew, z: ME.spirit ? ME.spirit.z : "" }; renderSpirit(); } }; // test hook: show a level without waiting
$("jumpStop").addEventListener("click", function () { jumpStop("Stopped. Tap to start again."); });
document.addEventListener("visibilitychange", function () { if (document.hidden && JMP.on) jumpStop("Stopped because the screen went off or you left the page. Tap to start again."); });
setInterval(function () { if (ME && !JMP.on && !$("jumpCard").hidden) renderJump(); }, 30000);

function shareWon(text) { var w = $("shareWon"); w.textContent = text; w.hidden = false; clearTimeout(w.t); w.t = setTimeout(function () { w.hidden = true; }, 20000); }
function shareResult(r) {
  if (r.me) { ME = r.me; if (r.me.srv) clockSkew = Date.now() - r.me.srv; renderSpirit(); }
  var sp = r.spirit && r.spirit.mine, t = "You shared the cheer with " + r.with + "!" + (sp ? (sp.was >= 99 ? " Your spirit is full: 100%." : " Your spirit: " + sp.was + "% → " + sp.level + "%.") : "") + " Two cheers lit the TV tree.";
  var th = r.spirit && r.spirit.theirs;
  if (window.CKCTopUp) CKCTopUp.play({ role: "take", friend: r.with, was: sp ? sp.was : null, level: sp ? sp.level : null, friendLevel: th ? th.level : null });
  shareWon(t); formMsg("shareMsg", r.left > 0 ? "You can share " + r.left + " more time" + (r.left === 1 ? "" : "s") + " today, with someone new each time." : "That was your last share today. Thank you!");
  if (navigator.vibrate) try { navigator.vibrate(40); } catch (e) {}
}
function loadShareResult() {
  post("/api/share/last", {}).then(function (j) {
    var l = j.last, srvNow = (j.me && j.me.srv) || Date.now(); if (!l || srvNow - l.at > 60000) return; // compared on the server's clock
    if (j.me) { ME = j.me; renderActs(); }
    show("play", null, "spirit"); // now that this phone's card can show, open the section that holds it (Spirit)
    if (l.ok) shareResult({ with: l.with, spirit: l.spirit, left: l.left, me: j.me }); else formMsg("shareMsg", l.msg, true);
    setTimeout(function () { $("shareCard").scrollIntoView({ block: "start" }); }, 50);
  }, function () {});
}
function sendShare() {
  var c = $("shareIn").value.trim(); if (!c) return;
  formMsg("shareMsg", "Sharing…");
  post("/api/share", { code: c }).then(function (r) { $("shareIn").value = ""; shareResult(r); }, function (e) { formMsg("shareMsg", e.status && e.message ? e.message : "Couldn’t reach the server. Try again.", true); });
}
$("shareGo").addEventListener("click", sendShare);
$("shareIn").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); sendShare(); } });
$("nowShare").addEventListener("click", function () { show("play", null, "spirit"); $("shareCard").scrollIntoView({ block: "start" }); if ($("shareBox").hidden) $("shareShow").click(); });

/* ---------- now playing, one tap to any player ---------- */
var HAS = {}; LYR.forEach(function (l) { HAS[l[0]] = 1; });
function pieceList(ul, P) {
  ul.textContent = "";
  P.p.forEach(function (k) {
    var d = PIECE[k], li = el("li", "piece"), det = el("details"), sm = el("summary");
    sm.appendChild(el("span", "t", d.t + ((P.v && P.v[k]) || ""))); det.appendChild(sm);
    det.appendChild(el("p", "story", d.s));
    if (HAS[k]) { var a = el("a", "words", "Read the words"); a.href = "#carol-" + k; det.appendChild(a); }
    else det.appendChild(el("p", "nolyr", "Played only. Words not printed (copyright)."));
    li.appendChild(det); ul.appendChild(li);
  });
}
var chips = [];
PERF.forEach(function (P, i) {
  var b = el("button", "pchip"); b.type = "button";
  b.appendChild(el("span", "n", P.n)); b.appendChild(el("span", null, P.name));
  b.setAttribute("aria-label", P.name + ", player " + P.n + " of " + N);
  b.addEventListener("click", function () { pvPushed = true; location.hash = "#player-" + P.n; });
  $("strip").appendChild(b); chips.push(b);
});
var picked = -1;
function renderPick() {
  var box = $("pick"), ln = C.liveNow(S.now, sinceHost()); // before the day nothing is "playing now", whatever the marker says
  chips.forEach(function (c, i) { c.setAttribute("aria-pressed", picked === i ? "true" : "false"); c.classList.toggle("now", i === ln); c.classList.toggle("done", i < ln); });
  box.hidden = picked < 0; if (picked < 0) return;
  var P = PERF[picked]; box.textContent = "";
  var h = el("div", "perf-head"); h.appendChild(el("span", "num", P.n + ".")); h.appendChild(el("h3", null, P.name));
  h.appendChild(el("span", "badge" + (picked === ln ? " on" : ""), picked === ln ? "Playing now" : ln >= 0 && picked === ln + 1 ? "Up next" : picked < ln ? "Played" : ""));
  box.appendChild(h);
  var ul = el("ul", "pieces"); pieceList(ul, P); box.appendChild(ul);
  if (P.note) box.appendChild(el("p", "story", P.note));
  var ph = el("a", "words", "Photos and videos of " + P.name + "’s performance"); ph.href = "#photos";
  ph.addEventListener("click", function () { var k = picked; setTimeout(function () { if (window.ckcPhotos) ckcPhotos.filter(k); }, 0); });
  box.appendChild(ph);
  var a = el("a", "words", "Write " + P.name + " a kind note"); a.href = "#notes";
  a.addEventListener("click", function () { setTimeout(function () { $("noteTo").value = String(picked); }, 0); });
  box.appendChild(a);
}
/* ---------- TV sound, from the Host tab ---------- */
function renderSoundCtl() {
  var d = S.sound || { vol: 50, mute: false, music: true };
  if (document.activeElement !== $("hsVol")) $("hsVol").value = d.vol;
  $("hsVolN").textContent = d.mute ? d.vol + " (muted)" : d.vol; $("hsMute").checked = d.mute; $("hsMusic").checked = d.music;
  $("hsListen").checked = !!d.listen;
  // the TV said it has no microphone, or it was refused: hide the switch quietly and say so
  var noMic = d.mic === "none" || d.mic === "denied"; $("hsListenRow").hidden = noMic && !d.listen;
  $("soundNote").textContent = noMic ? (d.mic === "none" ? "The TV has no microphone, so Listen for a cheer is off." : "The TV was not allowed to use its microphone, so Listen for a cheer is off.") : $("soundNote").textContent;
  $("soundSum").textContent = "TV sound: " + (d.mute ? "muted" : d.vol + (d.music ? ", music on" : ", music off"));
}
function soundSend(b) {
  post("/api/host/sound", b, true).then(function (j) { if (j && j.sound && (!S.sound || (j.sound.at || 0) >= (S.sound.at || 0))) { S.sound = j.sound; renderSoundCtl(); } if (!/microphone/.test($("soundNote").textContent)) formMsg("soundNote", "The TV follows straight away."); },
    function (e) { formMsg("soundNote", e.status === 403 ? "Host key not accepted." : "Couldn’t reach the server. Try again.", true); renderSoundCtl(); });
}
$("hsListen").addEventListener("change", function () { soundSend({ listen: this.checked }); });
var sleighArm = 0;
$("hsSleigh").addEventListener("click", function () {
  var k = C.stage(following().now).kind, t = performance.now();
  if (k === "play" && !(sleighArm && t - sleighArm < 4000)) { sleighArm = t; this.textContent = "Someone is playing. Tap again to fly it now"; var b = this; setTimeout(function () { b.textContent = "Santa’s sleigh!"; }, 4100); return; }
  sleighArm = 0; this.textContent = "Santa’s sleigh!";
  post("/api/host/sleigh", { big: true }, true).then(function () { formMsg("soundNote", "The sleigh is flying across the TV."); }, function (e) { formMsg("soundNote", e.status === 403 ? "Host key not accepted." : "Couldn’t reach the server. Try again.", true); });
});
$("hsVol").addEventListener("input", function () { $("hsVolN").textContent = this.value; });
$("hsVol").addEventListener("change", function () { soundSend({ vol: +this.value }); });
$("hsMute").addEventListener("change", function () { soundSend({ mute: this.checked }); });
$("hsMusic").addEventListener("change", function () { soundSend({ music: this.checked }); });

/* ---------- the programme, full screen: a player, then a piece (same shell as the carol words) ---------- */
var pvKey = null, pvPushed = false, pvScroll = 0;
function pvFind(h) {
  var m = /^player-(\d+)$/.exec(h), q = /^piece-(\d+)-(\d+)$/.exec(h), n = m ? m[1] : q ? q[1] : null, i = -1;
  PERF.forEach(function (P, k) { if (P.n === n) i = k; });
  if (i < 0) return null;
  var j = q ? (+q[2]) - 1 : -1; if (q && !PERF[i].p[j]) return null;
  return { i: i, j: j };
}
function openPV(h) {
  var f = pvFind(h); if (!f) { closePV(); return; }
  if (!pvKey) pvScroll = window.scrollY;
  pvKey = h; var P = PERF[f.i], ln = C.liveNow(S.now, sinceHost()), body = $("pvBody"); body.textContent = "";
  if (f.j < 0) { // a player
    $("pvTitle").textContent = "Programme";
    body.appendChild(el("p", "pvnum", "Player " + P.n + " of " + N));
    body.appendChild(el("h1", "pvname", P.name));
    var tag = f.i === ln ? "Playing now" : ln >= 0 && f.i === ln + 1 ? "Up next" : ln >= 0 && f.i < ln ? "Played" : "";
    if (tag) body.appendChild(el("p", "pvbadge" + (f.i === ln ? " on" : ""), tag));
    var ul = el("ul", "pvpieces");
    P.p.forEach(function (k, j) {
      var li = el("li"), b = el("button", "pvpiece"); b.type = "button";
      b.appendChild(el("span", "t", PIECE[k].t + ((P.v && P.v[k]) || "")));
      b.addEventListener("click", function () { pvPushed = true; location.hash = "#piece-" + P.n + "-" + (j + 1); });
      li.appendChild(b); ul.appendChild(li);
    });
    body.appendChild(ul);
    if (P.note) body.appendChild(el("p", "story", P.note));
    var ph = el("a", "words", "Photos and videos of " + P.name + "’s performance"); ph.href = "#photos";
    ph.addEventListener("click", function () { var k = f.i; setTimeout(function () { if (window.ckcPhotos) ckcPhotos.filter(k); }, 0); });
    body.appendChild(ph);
    var a = el("a", "words", "Write " + P.name + " a kind note"); a.href = "#notes";
    a.addEventListener("click", function () { var v = String(f.i); setTimeout(function () { $("noteTo").value = v; }, 0); });
    body.appendChild(a);
    var pv = PERF[f.i - 1], nx = PERF[f.i + 1];
    $("pvPrev").hidden = !pv; $("pvNext").hidden = !nx;
    if (pv) { $("pvPrev").textContent = "\u2039 " + pv.name; $("pvPrev").dataset.go = "player-" + pv.n; }
    if (nx) { $("pvNext").textContent = nx.name + " \u203a"; $("pvNext").dataset.go = "player-" + nx.n; }
  } else { // a piece
    var k = P.p[f.j], d = PIECE[k];
    $("pvTitle").textContent = P.name;
    body.appendChild(el("p", "pvnum", P.name + " \u00b7 piece " + (f.j + 1) + " of " + P.p.length));
    body.appendChild(el("h1", "pvname piece", d.t + ((P.v && P.v[k]) || "")));
    if (f.i === ln) body.appendChild(el("p", "pvbadge on", "Playing now"));
    body.appendChild(el("p", "story", d.s));
    if (HAS[k]) { var w = el("a", "btn alt", "Read the words"); w.href = "#carol-" + k; body.appendChild(w); }
    else body.appendChild(el("p", "nolyr", "Played only. Words not printed (copyright)."));
    var pk = P.p[f.j - 1], nk = P.p[f.j + 1];
    $("pvPrev").hidden = !pk; $("pvNext").hidden = !nk;
    if (pk) { $("pvPrev").textContent = "\u2039 " + PIECE[pk].t; $("pvPrev").dataset.go = "piece-" + P.n + "-" + f.j; }
    if (nk) { $("pvNext").textContent = PIECE[nk].t + " \u203a"; $("pvNext").dataset.go = "piece-" + P.n + "-" + (f.j + 2); }
  }
  $("pv").dataset.kind = f.j < 0 ? "player" : "piece"; $("pv").dataset.player = P.n;
  $("pv").hidden = false; document.body.classList.add("reading"); body.scrollTop = 0;
}
function closePV() {
  if (!pvKey) return;
  pvKey = null; $("pv").hidden = true; document.body.classList.remove("reading");
  var y = pvScroll; window.scrollTo(0, y); setTimeout(function () { window.scrollTo(0, y); }, 0); // back where they were in the list
}
function leavePV() { // Back: a piece goes back to its player, a player back to the programme
  if (pvPushed && /^#(player|piece)-/.test(location.hash)) { history.back(); return; }
  if ($("pv").dataset.kind === "piece") { history.replaceState(null, "", "#player-" + $("pv").dataset.player); openPV("player-" + $("pv").dataset.player); return; }
  history.replaceState(null, "", "#programme"); closePV();
}
window.addEventListener("hashchange", function () { if (!/^#(player|piece)-/.test(location.hash)) { pvPushed = false; closePV(); } });
$("pvClose").addEventListener("click", leavePV);
document.addEventListener("keydown", function (e) { if (e.key === "Escape" && pvKey) leavePV(); });
function stepPV(b) { if (b.hidden || !b.dataset.go) return; history.replaceState(null, "", "#" + b.dataset.go); openPV(b.dataset.go); }
$("pvPrev").addEventListener("click", function () { stepPV($("pvPrev")); });
$("pvNext").addEventListener("click", function () { stepPV($("pvNext")); });
(function () { // swipe left or right to browse
  var x0 = null, y0 = 0, pvb = $("pvBody");
  pvb.addEventListener("touchstart", function (e) { var t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; }, { passive: true });
  pvb.addEventListener("touchend", function (e) {
    if (x0 == null) return; var t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) stepPV(dx < 0 ? $("pvNext") : $("pvPrev"));
  }, { passive: true });
})();

/* Before the programme's day a host's Start is a practice on this phone only; the server refuses it for everyone else. */
var practice = null;
function beforeDay() { return (C.testClock || C.clock)().day < C.EVENT_DAY; }
function practising() { return practice !== null && isHost() && beforeDay(); }
function scheduleList(ul) {
  ul.textContent = "";
  C.SCHEDULE.forEach(function (r) { var li = el("li", "sched"); li.appendChild(el("time", "", r.at)); li.appendChild(el("span", "", r.what)); ul.appendChild(li); });
}
function clockText(ms) {
  try { return new Intl.DateTimeFormat("en-US", { timeZone: C.TZ, hour: "numeric", minute: "2-digit" }).format(new Date(ms)); } catch (e) { return new Date(ms).toLocaleTimeString(); }
}
var armed = { start: 0, stop: 0 }, nowKey = "";
/* ms since the host last moved the marker, on the server's clock */
var srvSkew = 0;
function sinceHost() { return S.nowAt ? Date.now() - srvSkew - S.nowAt : Infinity; }
function following() { return practising() || beforeDay() ? { now: S.now, clock: false } : C.follow(S.now, sinceHost()); }
function renderNow() {
  var pr = practising(), F = following(), idx = pr ? practice : beforeDay() ? -1 : F.now, st = C.stage(idx, { practice: pr, around: F.clock }), guests = pr ? C.stage(S.now) : st;
  nowKey = guests.kind + "|" + guests.ribbon + "|" + st.ribbon;
  document.body.dataset.stage = st.kind;
  $("nowText").textContent = (pr ? "Practice: " : "") + st.ribbon;
  var nc = $("ncName"), ul = $("ncPieces");
  if (st.kind === "play") { $("ncLabel").textContent = (pr ? "Practice · " : "") + (F.clock ? "Around now · " : "Now playing · ") + (idx + 1) + " of " + N; nc.textContent = PERF[idx].name; pieceList(ul, PERF[idx]); $("ncNext").textContent = idx + 1 < N ? "Up next: " + PERF[idx + 1].name + " (" + (idx + 2) + " of " + N + ")" : "Up next: the carol sing-along"; }
  else {
    $("ncLabel").textContent = (pr ? "Practice · " : "") + st.label; nc.textContent = st.name; $("ncNext").textContent = st.next;
    if (st.preview) scheduleList(ul); else if (st.kind === "soon") pieceList(ul, PERF[0]); else ul.textContent = "";
    if (st.kind === "sing" && !(S.sing && HAS[S.sing])) { var a = el("a", "btn", "Open the words"); a.href = "#sing"; $("ncNext").appendChild(a); }
    if (st.kind === "glow") { // the Encore hero: today's prompt, the carol of the day, and one thing to do
      $("ncNext").textContent = ""; $("ncLabel").textContent = "Encore week"; // the ribbon above already says until when
      var tp = el("p", "glowtoday"); tp.appendChild(el("span", "label", "Today")); tp.appendChild(document.createTextNode(C.challenge())); $("ncNext").appendChild(tp);
      var cd = C.carolOfDay();
      if (cd) { var cl = el("a", "glowcarol", "Carol of the day: " + cd.title); cl.href = "#sing"; $("ncNext").appendChild(cl); }
      var gr = el("p", "row glowbtns"), go = el("a", "btn", "Send a message to the performers"); go.href = "#notes"; gr.appendChild(go); $("ncNext").appendChild(gr);
    }
    if (st.kind === "end") { var r = el("p", "row"); var t1 = el("a", "btn", "Save our tree"); t1.href = "#keepTree"; var t2 = el("a", "btn alt", "Read your notes"); t2.href = "#keepsakes"; r.appendChild(t1); r.appendChild(t2); $("ncNext").appendChild(r); }
  }
  $("hsLabel").textContent = $("ncLabel").textContent; $("hsNow").textContent = nc.textContent; $("hsNext").textContent = st.kind === "play" ? $("ncNext").textContent : st.next || "";
  // the host's status line: what guests see right now, and when the marker last moved
  var hs = $("hsStatus"), live = !pr && C.liveNow(S.now, sinceHost()) >= 0;
  hs.className = "hsstatus " + (pr ? "practice" : F.clock ? "practice" : live ? "live" : "idle");
  hs.textContent = pr ? "Practice: only this phone sees it. Guests see “" + guests.ribbon + "”."
    : F.clock ? "Following the clock, tap Next to take over."
    : st.kind === "after" ? "The day is over: guests see the thank-you."
    : st.kind === "glow" ? "Encore until the end of " + C.dayName(C.afterEnd()) + ": guests see the thank-you and can keep reacting."
    : live ? "Live: guests see this" : "Not started: guests see “" + st.ribbon + "”";
  $("hsWhen").textContent = !pr && S.nowAt ? "Last changed " + clockText(S.nowAt) : "";
  var t = performance.now(), aStart = armed.start && t - armed.start < 4000, aStop = armed.stop && t - armed.stop < 4000;
  $("prev").disabled = idx < 0; $("next").disabled = idx > N;
  $("prev").textContent = idx === 0 ? "Back to not started" : "Previous player";
  $("next").textContent = F.clock ? "Next: take over" : idx < 0 ? (aStart ? "Tap again to start" : beforeDay() ? "Start a practice" : "Start recital") : idx === N - 1 ? "To the sing-along" : idx === N ? "Finish: thank you" : idx > N ? "Finished" : "Next player";
  $("next").classList.toggle("armed", idx < 0 && aStart);
  $("stopNow").hidden = idx < 0;
  $("stopNow").textContent = aStop ? "Tap again: back to not started" : pr ? "Stop the practice" : "Stop, back to not started";
  $("stopNow").classList.toggle("armed", aStop);
  renderPick(); renderSing(st); renderGlow();
}
/* ---------- now singing: the host picks the carol, every phone and the TV follow ---------- */
var lastSing = null, singBuilt = false;
function renderSing(st) {
  var k = st.kind === "sing" && S.sing && HAS[S.sing] ? S.sing : null, prev = lastSing; lastSing = k;
  // host picker, only during the sing-along
  $("singPick").hidden = st.kind !== "sing";
  if (!singBuilt && st.kind === "sing") {
    singBuilt = true;
    LYR.forEach(function (L) {
      var c = L[0], b = el("button", "alt singbtn", PIECE[c].t); b.type = "button"; b.dataset.k = c;
      b.addEventListener("click", function () {
        var nk = S.sing === c ? null : c; S.sing = nk; renderNow();
        post("/api/host/sing", { k: nk }, true).catch(function () { toast("Couldn’t reach the server. Try again."); });
      });
      $("singGrid").appendChild(b);
    });
  }
  // guests' carol requests rank first, most wanted at the top
  var votes = {}; (S.requests || []).forEach(function (r) { if (r.sung) return; LYR.forEach(function (L) { if (PIECE[L[0]].t === r.title) votes[L[0]] = (votes[L[0]] || 0) + (r.votes || 1); }); });
  var btns = [].slice.call(document.querySelectorAll(".singbtn")), order = LYR.map(function (L) { return L[0]; });
  btns.sort(function (a, b) { return (votes[b.dataset.k] || 0) - (votes[a.dataset.k] || 0) || order.indexOf(a.dataset.k) - order.indexOf(b.dataset.k); });
  btns.forEach(function (b) {
    b.setAttribute("aria-pressed", String(b.dataset.k === S.sing)); $("singGrid").appendChild(b);
    var v = votes[b.dataset.k] || 0, tag = b.querySelector(".rq");
    if (v && !tag) { tag = el("span", "rq"); b.appendChild(tag); } if (tag) { if (v) tag.textContent = v === 1 ? "1 request" : v + " requests"; else tag.remove(); }
  });
  $("singReq").hidden = !Object.keys(votes).length;
  // the Now card with the words open and large
  var ns = $("nowSing"); ns.hidden = !k; $("nowCard").hidden = !!k; // the words take the place of the sing-along card
  if (k && ns.dataset.k !== k) {
    ns.dataset.k = k; $("nsTitle").textContent = PIECE[k].t; var w = $("nsWords"); w.textContent = "";
    carolHead(k, w); LYR.filter(function (x) { return x[0] === k; })[0][1].forEach(function (v) { w.appendChild(el("p", v[1] ? "ref" : "", v[0])); });
  }
  // the Sing list marks it
  [].forEach.call(document.querySelectorAll(".carolbtn"), function (b) {
    var on = b.dataset.k === k, tag = b.querySelector(".nowtag"); b.classList.toggle("singing", on);
    if (on && !tag) b.insertBefore(el("span", "nowtag", "Now singing"), b.firstChild); else if (!on && tag) tag.remove();
  });
  // follow the host: move along unless this guest is reading a different carol of their own choosing
  if (k && k !== prev) {
    if (rdKey && rdKey !== prev && rdKey !== k) { /* leave them be: the chip below offers the way there */ }
    else if (rdKey) { history.replaceState(null, "", "#carol-" + k); openCarol(k); }
    else if (current === "sing") { singShown = k; rdPushed = true; location.hash = "#carol-" + k; }
  }
  singChip();
}
$("nsAll").addEventListener("click", function () { singShown = lastSing; });
function singChip() {
  var k = lastSing, g = $("rdGo"), show = !!(k && rdKey && rdKey !== k);
  g.hidden = !show; if (show) g.textContent = "Now singing: " + PIECE[k].t + ". Go there ›";
}
setInterval(renderNow, 30000); // the clock leads before Start, after 6 PM, and when the host's marker falls behind

/* ---------- one shared cheer (never per player) ---------- */
var pendingCheers = Math.min(300, +store.get("ckc-cheers") || 0), shownCheers = 0, cheerSending = false;
function saveCheers() { if (pendingCheers > 0) store.set("ckc-cheers", String(pendingCheers)); else store.del("ckc-cheers"); }
$("cheerBtn").addEventListener("click", function () {
  if (pendingCheers < 300) { pendingCheers++; saveCheers(); }
  shownCheers++; renderCheers(); myTree.twinkle();
  var b = $("cheerBtn"); b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop");
});
function flushCheers() {
  if (cheerSending || !live || pendingCheers <= 0) return;
  var n = Math.min(30, pendingCheers); pendingCheers -= n; cheerSending = true;
  post("/api/cheer", { n: n }).then(function () { cheerSending = false; saveCheers(); }, function (e) { cheerSending = false; if (retryable(e)) pendingCheers += n; saveCheers(); });
}
setInterval(flushCheers, 700);
function renderCheers() {
  shownCheers = Math.max(shownCheers, S.cheers + pendingCheers);
  $("cheerN").textContent = shownCheers ? shownCheers.toLocaleString() : "";
  $("cheerText").textContent = shownCheers ? "The room has cheered " + shownCheers.toLocaleString() + " times. Every cheer twinkles the TV tree." : "Every cheer twinkles the lights on the TV tree.";
}

// tab icons are drawn in index.html (coloured, festive)
(function () { var b = $("cheerBtn"); b.textContent = ""; b.appendChild(ico("cheer", 26)); b.appendChild(document.createTextNode("Cheer")); var n = el("span", "cn"); n.id = "cheerN"; b.appendChild(n); })();

/* ---------- the tree on the phone: hang your baubles ---------- */
var myTree = CKCTree.create($("pTree"), { id: "ph", names: false });
function renderLights() { myTree.setLights(CKCTree.lights(S)); myTree.setStar(!!S.star); }
function renderTree() { myTree.setTree(S.tree); renderLights(); myTree.setPick(!!(ME && ME.unhung > 0), hangAt); renderSpark(); }
function renderEarnTitle() { var b = ME ? ME.baubles | 0 : 0; $("earnT").textContent = glowOn() ? "Encore" : b ? "Earn another bauble" : "How to earn a bauble"; }
function renderEarn(n) { // the earned count and how to earn more live in the (i) sheet
  var b = ME ? ME.baubles | 0 : 0;
  $("bCount").hidden = !ME; $("earnCard").hidden = !ME;
  if (!ME) return;
  $("bCount").textContent = "You’ve earned " + b + (b === 1 ? " bauble" : " baubles") + (n ? ", " + n + " still to hang." : ", and hung " + (b === 1 ? "it." : "them all."));
  renderEarnTitle();
  var inv = (ME.invites | 0) < 12; $("earnInv").hidden = !inv; $("earnInvite").hidden = !inv;
}
/* ---------- the one line on the Tree tab: it says what to do now, and nothing else ---------- */
var holding = false, lineT = 0, lineHold = 0;
function treeLineText() {
  var n = ME ? ME.unhung | 0 : 0;
  if (!ME) return "Join to hang baubles on the family tree.";
  if (holding) return "Drop it on a glowing spot";
  if (n > 0) return n === 1 ? "1 bauble to hang" : n + " baubles to hang";
  return "";
}
function renderTreeLine() {
  if (Date.now() < lineHold) return;
  var p = $("hangMsg"), n = ME ? ME.unhung | 0 : 0;
  p.classList.remove("err"); p.textContent = "";
  if (ME && n <= 0 && !holding) { // none left: a short pointer to the how-to sheet
    var a = el("button", "link treemore", "Earn more: games, inviting, or ask the host"); a.type = "button";
    if (glowOn()) a.textContent = "Earn more: notes, photos, inviting, or ask the host";
    a.addEventListener("click", openTreeSheet); p.appendChild(a);
  } else p.textContent = treeLineText();
}
/* a passing message in the line (after hanging, or when something goes wrong), then back to the usual line */
function treeSay(msg, err, ms) { var p = $("hangMsg"); p.textContent = msg; p.classList.toggle("err", !!err); lineHold = Date.now() + (ms || 3000); clearTimeout(lineT); lineT = setTimeout(function () { lineHold = 0; renderTreeLine(); }, ms || 3000); }
function setHolding(on) {
  holding = !!on && !!(ME && ME.unhung > 0);
  myTree.setHolding(holding); document.body.classList.toggle("holding", holding);
  var g = document.querySelector("#tray .grabbtn"); if (g) g.setAttribute("aria-pressed", String(holding));
  lineHold = 0; renderTreeLine();
}
function renderTray() {
  var tray = $("tray"), n = ME ? ME.unhung : 0;
  tray.textContent = ""; tray.hidden = n <= 0;
  myTree.setPick(n > 0, hangAt);
  renderEarn(n);
  if (n <= 0) { if (holding) setHolding(false); renderTreeLine(); fitTree(); return; }
  /* the bauble: drag it to the tree, or tap it and then tap a spot */
  var gb = el("button", "grabbtn"); gb.type = "button"; gb.setAttribute("aria-label", "Pick up a bauble, then choose a spot on the tree"); gb.setAttribute("aria-pressed", String(holding));
  var s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("class", "grab"); s.setAttribute("aria-hidden", "true");
  CKCTree.bauble(s, "tr", ME.team, bColour()); gb.appendChild(s); tray.appendChild(gb);
  if (n > 1) gb.appendChild(el("span", "trayn", "×" + n));
  s.addEventListener("pointerdown", startDrag);
  gb.addEventListener("click", function () { if (dragMoved) { dragMoved = false; return; } setHolding(!holding); });
  /* pick its colour: the choice is remembered on this phone; until then each bauble takes the next colour */
  var row = el("div", "bcols"); row.setAttribute("role", "group"); row.setAttribute("aria-label", "Bauble colour");
  CKCTree.COLOURS.forEach(function (c) {
    var b = el("button", "bcol"); b.type = "button"; b.dataset.colour = c.id; b.setAttribute("aria-label", c.name); b.setAttribute("aria-pressed", String(bColour() === c.id));
    var sw = el("span"); sw.style.background = c.hex; b.appendChild(sw);
    b.addEventListener("click", function () { store.set("ckc-bcol", c.id); CKCTree.bauble(s, "tr", ME.team, c.id); [].forEach.call(row.children, function (x) { x.setAttribute("aria-pressed", String(x === b)); }); });
    row.appendChild(b);
  });
  tray.appendChild(row);
  renderTreeLine(); fitTree();
}
/* ---------- the (i) sheet: earned count, how to earn more, the Encore counts ---------- */
var sheetFocus = null;
function openTreeSheet() { sheetFocus = document.activeElement; $("treeSheet").hidden = false; document.body.classList.add("sheetopen"); $("treeSheetX").focus(); }
function closeTreeSheet() { if ($("treeSheet").hidden) return; $("treeSheet").hidden = true; document.body.classList.remove("sheetopen"); if (sheetFocus && sheetFocus.focus) sheetFocus.focus(); }
$("treeInfo").addEventListener("click", openTreeSheet);
$("treeSheetX").addEventListener("click", closeTreeSheet);
$("treeSheet").addEventListener("click", function (e) { if (e.target === this) closeTreeSheet(); });
document.addEventListener("keydown", function (e) { if (e.key === "Escape") { closeTreeSheet(); if (holding) setHolding(false); } });
/* tapping away from the tree and the tray puts a held bauble back */
document.addEventListener("click", function (e) { if (holding && !e.target.closest("#pTree, #tray")) setHolding(false); });
/* ---------- the tree fills the screen between the line and the tray, so the whole tree shows without scrolling ---------- */
function tabsTop() { // the top of the tab bar, counting the raised round button
  var t = $("tabs"); if (!t || !t.offsetParent && getComputedStyle(t).position !== "fixed") return window.innerHeight;
  var top = t.getBoundingClientRect().top; [].forEach.call(t.querySelectorAll("*"), function (c) { var r = c.getBoundingClientRect(); if (r.height && r.top < top) top = r.top; });
  return top;
}
var fitRaf = 0;
function fitTree() {
  cancelAnimationFrame(fitRaf);
  fitRaf = requestAnimationFrame(function () {
    var on = current === "tree" && segOf.tree === "tree", box = document.querySelector("#view-tree .treebox");
    document.body.classList.toggle("treefit", on);
    if (!on) { box.style.height = ""; return; }
    var vh = window.innerHeight, tt = Math.min(tabsTop(), vh), tray = $("tray");
    if (!tray.hidden) tray.style.bottom = Math.round(vh - tt + 12) + "px";
    var trayH = tray.hidden ? 0 : tray.offsetHeight + 12;
    var top = box.getBoundingClientRect().top;
    var avail = Math.floor(tt - 16 - trayH - top), w = box.clientWidth || 360; // 16: clear of the tab bar's lights and raised button
    box.style.height = Math.max(200, Math.min(avail, Math.round(w * 1.45))) + "px"; // a tall tablet doesn't get a tall empty frame
  });
}
addEventListener("resize", fitTree);
/* the raised Tree button lifts in with an animation: measure again once it has settled */
$("tabs").addEventListener("animationend", fitTree);
if (window.visualViewport) visualViewport.addEventListener("resize", fitTree);
var BCOL_ROT = ["red", "gold", "blue", "silver", "green", "purple", "pink"];
function bColour() {
  var c = store.get("ckc-bcol"), ok = CKCTree.COLOURS.some(function (x) { return x.id === c; });
  if (ok) return c;
  var h = 0, nick = (ME && ME.nick) || ""; for (var i = 0; i < nick.length; i++) h = (h * 31 + nick.charCodeAt(i)) % 997;
  var hung = ME ? Math.max(0, (ME.baubles | 0) - (ME.unhung | 0)) : 0; // baubles already hung: each one takes the next colour
  return BCOL_ROT[(h + hung) % BCOL_ROT.length];
}
var hanging = false, stillMotion = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
var BAUBLE_PX = 1.8; // the drag ghost draws the bauble at 1.8 px per tree unit
/* A tap on a spot launches the bauble from the tray; a drag launches it from where it was let go. Either way it settles from there. */
function hangAt(spot) {
  var g = document.querySelector("#tray .grab"), r = g && g.getBoundingClientRect();
  hangFrom(spot, r ? r.left + r.width / 2 : null, r ? r.top + 16 : null, r ? r.width / 40 : BAUBLE_PX);
}
function hangFrom(spot, cx, cy, pxPerUnit) {
  if (hanging || !ME || ME.unhung <= 0) return;
  hanging = true;
  var q = cx == null ? null : myTree.toLocal(cx, cy), t = myTree.spotAt(spot);
  var from = q && t ? { x: q.x - t.x, y: q.y - t.y, scale: (pxPerUnit || BAUBLE_PX) / q.ppu } : null;
  var colour = bColour();
  holding = false; myTree.setHolding(false); document.body.classList.remove("holding");
  myTree.hang(spot, ME.nick, ME.team, from, colour);
  post("/api/hang", { spot: spot, colour: colour }).then(function (r) {
    hanging = false; ME = r.me; treeSay("Hung! Look at the TV."); renderMe();
  }, function (e) {
    hanging = false; myTree.unhang(spot);
    treeSay(isNetErr(e) ? "That didn’t send. Try again when you have signal." : e.message, true, 4500); loadMe();
  });
}
var drag = null, dragMoved = false, LIFT = 56; // the dragged bauble's centre is drawn 56 px above the finger, so the finger doesn't hide it
/* the ghost is 72x94 px: its hook is 18 px from the top and the ball's centre 65 px, so the ghost's top is the ball centre less 65 */
function ghostTop(y) { return y - LIFT - 65; }
function startDrag(e) {
  e.preventDefault(); dragMoved = false;
  var gh = document.createElementNS("http://www.w3.org/2000/svg", "svg"); gh.setAttribute("class", "ghost"); CKCTree.bauble(gh, "gh", ME.team, bColour()); document.body.appendChild(gh);
  drag = { gh: gh, lastX: e.clientX, vx: 0, near: -1, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, rot: 0, live: false }; e.currentTarget.style.opacity = .25;
  gh.style.visibility = "hidden"; // shown once the finger moves; a plain tap is "pick it up", handled by the click
  moveDrag(e); addEventListener("pointermove", moveDrag); addEventListener("pointerup", endDrag, { once: true }); addEventListener("pointercancel", cancelDrag, { once: true });
}
function moveDrag(e) {
  if (!drag) return;
  drag.vx = drag.vx * .7 + (e.clientX - drag.lastX) * .3; drag.lastX = e.clientX; drag.x = e.clientX; drag.y = e.clientY;
  if (!drag.live) { if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 8) return; drag.live = true; dragMoved = true; drag.gh.style.visibility = ""; holding = true; myTree.setHolding(true); document.body.classList.add("holding"); renderTreeLine(); }
  drag.rot = Math.max(-25, Math.min(25, -drag.vx * 2.5));
  drag.gh.style.transform = "translate(" + (e.clientX - 36) + "px," + ghostTop(e.clientY) + "px) rotate(" + drag.rot + "deg)";
  var n = myTree.nearest(e.clientX, e.clientY - LIFT); // where the bauble itself is, not the finger
  if (n !== drag.near) { drag.near = n; myTree.highlight(n); if (n >= 0 && navigator.vibrate) try { navigator.vibrate(8); } catch (x) {} }
}
function endDrag() {
  removeEventListener("pointermove", moveDrag); removeEventListener("pointercancel", cancelDrag); if (!drag) return;
  var d = drag, near = d.near; drag = null; myTree.highlight(-1);
  if (!d.live) { d.gh.remove(); var g0 = document.querySelector("#tray .grab"); if (g0) g0.style.opacity = ""; return; } // a tap: the click picks it up
  if (near >= 0) { d.gh.remove(); var g = document.querySelector("#tray .grab"); if (g) g.style.opacity = ""; hangFrom(near, d.x, ghostTop(d.y) + 18, BAUBLE_PX); } // launched from the ghost's hook
  else { setHolding(false); springBack(d); treeSay("Drop it on a glowing spot.", false, 2500); }
}
function cancelDrag() { removeEventListener("pointermove", moveDrag); removeEventListener("pointerup", endDrag); if (!drag) return; var d = drag; drag = null; myTree.highlight(-1); setHolding(false); if (d.live) springBack(d); else d.gh.remove(); }
/* a drop that misses springs back to the tray instead of vanishing */
function springBack(d) {
  var g = document.querySelector("#tray .grab");
  function done() { d.gh.remove(); if (g) { g.style.opacity = ""; if (g.animate && !stillMotion) g.animate([{ transform: "scale(1.12)" }, { transform: "scale(1)" }], { duration: 260, easing: "cubic-bezier(.34,1.56,.64,1)" }); } }
  if (!g || !d.gh.animate || stillMotion) return done();
  var r = g.getBoundingClientRect(), tx = r.left + r.width * .5 - 36, ty = r.top + 16 - 18 - 2;
  var a = d.gh.animate([
    { transform: "translate(" + (d.x - 36) + "px," + ghostTop(d.y) + "px) rotate(" + d.rot + "deg) scale(1)" },
    { transform: "translate(" + tx + "px," + ty + "px) rotate(0deg) scale(" + (r.width / 40 / BAUBLE_PX) + ")" }
  ], { duration: 560, easing: "cubic-bezier(.34,1.45,.5,1)", fill: "forwards" });
  a.onfinish = done; a.oncancel = done;
}

/* ---------- your spark: your generation, who lit you, who you lit ---------- */
var spKey = "";
function renderSpark() {
  var card = $("sparkCard"), m = ME && window.CKCSpark ? CKCSpark.me(S.family || [], ME.nick) : null;
  card.hidden = !m; if (!m) return;
  var key = [m.g, m.by, m.kids.map(function (k) { return k.nick; }).join("|"), m.reached].join("~");
  if (key === spKey) return;
  var old = spKey ? spKey.split("~")[2].split("|") : null, first = !spKey; spKey = key;
  var box = $("spMe"); box.textContent = ""; box.appendChild(CKCSpark.mini(m.g, 96, { catchIn: !first }));
  $("spGen").textContent = "You’re " + (m.g === 1 ? "a " : /^[AEIOU]/.test(m.gen) ? "an " : "a ") + m.gen;
  var by = $("spBy"); by.textContent = "";
  if (m.by) { by.appendChild(el("b", null, m.by)); by.appendChild(document.createTextNode(" lit you.")); }
  else by.textContent = "You came in through the front door, so you started a spark of your own.";
  var kids = $("spKids"); kids.textContent = "";
  if (!m.kids.length) kids.appendChild(el("span", "fine", "You haven’t lit anyone yet. Show your code below to a friend who is new here."));
  m.kids.forEach(function (k, i) { var d = el("div"); d.appendChild(CKCSpark.mini(k.g, 58, { catchIn: !!old && old.indexOf(k.nick) < 0, delay: i * .3 })); d.appendChild(document.createTextNode(k.nick)); kids.appendChild(d); });
  $("spReach").textContent = String(m.reached);
  $("spReachTxt").textContent = m.reached === 1 ? "phone your spark has reached" : "phones your spark has reached";
}
/* ---------- pass it on: my rotating QR ---------- */
var qrT = null, qrExp = 0, qrSkew = 0;
function drawQr(box, url) {
  var q = qrcode(0, "M"); q.addData(url); q.make();
  var n = q.getModuleCount(), m = 2, d = "";
  for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) d += "M" + (c + m) + " " + (r + m) + "h1v1h-1z";
  box.innerHTML = '<svg viewBox="0 0 ' + (n + 2 * m) + " " + (n + 2 * m) + '" shape-rendering="crispEdges" role="img" aria-label="Join code"><rect width="100%" height="100%" fill="#fff"/><path d="' + d + '" fill="#1b1712"/></svg>';
}
function refreshQr() {
  if (!ME) return;
  clearTimeout(qrT);
  getJSON("/api/qr").then(function (j) {
    qrSkew = j.now - Date.now(); qrExp = j.expires; drawQr($("myQr"), j.url);
    qrT = setTimeout(refreshQr, Math.max(2000, qrExp - (Date.now() + qrSkew) + 300));
  }, function () { qrT = setTimeout(refreshQr, 5000); });
}
setInterval(function () { if (!qrExp) return; var left = Math.max(0, qrExp - (Date.now() + qrSkew)); $("qrBar").style.width = (left / 45000 * 100).toFixed(1) + "%"; }, 500);
document.addEventListener("visibilitychange", function () { if (!document.hidden && current === "tree") refreshQr(); });

/* ---------- leaderboard: guests and teams only ---------- */
function renderGames() {
  var t = S.teams, sc = $("scores"); sc.textContent = "";
  if (t) {
    var order = []; for (var k = 0; k < t.n; k++) order.push(k);
    order.sort(function (a, b) { return t.score[b] - t.score[a] || a - b; });
    order.forEach(function (i) {
      var li = el("li", ME && ME.team === i ? "mine" : "");
      var em = el("span", "em"); em.appendChild(ico("team", 22, i)); li.appendChild(em); li.appendChild(el("span", null, t.names[i])); li.appendChild(el("span", "pts", String(t.score[i]))); sc.appendChild(li);
    });
  }
  var lb = $("leaders"); lb.textContent = "";
  (S.leaders || []).forEach(function (g) {
    var li = el("li", ME && ME.nick === g.nick ? "mine" : "");
    var em2 = el("span", "em"); if (t) em2.appendChild(ico("team", 22, g.team)); li.appendChild(em2); li.appendChild(el("span", null, g.nick)); var pt = el("span", "pts", String(g.baubles)); pt.appendChild(ico("bauble", 20, g.team)); li.appendChild(pt); lb.appendChild(li);
  });
  $("leadersEmpty").hidden = (S.leaders || []).length > 0;
  $("treeIntro").textContent = (S.guests ? S.guests + (S.guests === 1 ? " phone has" : " phones have") + " joined. " : "") + "Every phone that joins, every cheer and every right answer lights the tree on the TV.";
  renderActs(); renderMoment(); renderQuest(); teamChips(); renderHostGames(); renderMe0();
}
/* ---------- host switches: activities on or off, and whether stickers and cards are used ---------- */
var ACT_NAMES = { stickers: "Stickers and cards", quest: "Garden Carol Quest", tune: "Name That Tune", charades: "Christmas Charades", cheer: "Room Cheer", zones: "Sticker zones", spirit: "Christmas spirit refills", share: "Share the cheer", jump: "Jump to refill" };
function acts() { return Object.assign({ stickers: true, quest: true, tune: true, charades: true, cheer: true, zones: true, spirit: true, share: true, jump: true }, S.acts || {}); }
function renderActs() {
  var A = acts(), fid = A.stickers;
  $("zonesCard").hidden = !ME || !A.zones;
  $("shareCard").hidden = !ME || !A.share; $("nowShare").hidden = !A.share; $("qrShare").hidden = !A.share;
  if (!A.share) hideShareBox();
  $("zonesH").textContent = fid ? "Your cards and stickers" : "Zone codes";
  var zb = document.querySelector('.segs[data-for="play"] button[data-seg="zones"]'); if (zb) zb.textContent = fid ? "My cards" : "Zones";
  var sb = document.querySelector('.segs[data-for="play"] button[data-seg="spirit"]'); if (sb) sb.textContent = spiritOn() ? "Spirit" : "Share the cheer";
  $("zonesFid").hidden = !fid; $("famForm").hidden = !fid; $("famList").hidden = !fid; $("zonesNoFid").hidden = fid;
  $("zoneCodeL").textContent = fid ? "No tablet? Type the zone code from the sign" : "Type the zone code from the sign";
  $("hgTile").hidden = !A.tune;
  renderSpirit();
  var off = Object.keys(ACT_NAMES).filter(function (k) { return !A[k]; });
  $("actSum").textContent = off.length ? "Activities: " + off.length + " off" : "Activities: all on";
  [].forEach.call(document.querySelectorAll('#acts input[data-act]'), function (i) { if (!i.busy) i.checked = !!A[i.dataset.act]; });
  refreshSegs();
}
[].forEach.call(document.querySelectorAll('#acts input[data-act]'), function (i) {
  i.addEventListener("change", function () {
    var k = i.dataset.act, on = i.checked, body = {}; body[k] = on; i.busy = true;
    formMsg("actNote", "Saving…");
    post("/api/host/acts", body, true).then(function (j) {
      i.busy = false; S.acts = j.acts; renderActs();
      formMsg("actNote", ACT_NAMES[k] + (on ? " switched on." : " switched off.") + " Phones, the TV and tablets update now.");
    }, function (e) { i.busy = false; i.checked = !on; formMsg("actNote", e.status === 403 ? "Host key not accepted." : "Couldn’t reach the server. Nothing changed.", true); });
  });
});
function renderMe0() { if (ME && S.teams) setChip(); }
function teamChips() {
  var box = $("teamChips"); box.textContent = "";
  var t = S.teams; if (!t || !ME) return;
  for (var i = 0; i < t.n; i++) (function (i) {
    var b = el("button", null, teamLabel(i)); b.type = "button";
    b.setAttribute("aria-pressed", ME.team === i ? "true" : "false");
    b.addEventListener("click", function () { post("/api/me/team", { team: i }).then(function (r) { ME = r.me; renderMe(); renderGames(); }, function () { toast("Couldn’t switch teams just now."); }); });
    box.appendChild(b);
  })(i);
}
function renderQuest() {
  var q = acts().quest ? S.quest : null; $("quest").hidden = !q; refreshSegs();
  if (!q) return;
  $("questCount").textContent = q.found + " of " + q.total + " stars found in the garden" + (q.found >= q.total ? ". Every star found!" : ".");
  $("questStars").textContent = Array(q.found + 1).join("★") + Array(Math.max(0, q.total - q.found) + 1).join("☆");
  var ql = $("questLines"); ql.textContent = "";
  for (var j = 0; j < q.total; j++) ql.appendChild(q.lines[j] ? el("li", null, q.lines[j]) : el("li", "hidden-line", "Still hidden…"));
}

/* ---------- play-along question (pops up on Now) ---------- */
var myAnswers = {}, lastMomentId = null;
function answer(choice) {
  var m = S.moment; if (!m || !m.open) return;
  myAnswers[m.id] = choice; renderMoment();
  post("/api/answer", { moment: m.id, choice: choice }).then(function () {
    formMsg("jiMsg", "Got it. You can change your answer until the host reveals it.");
  }, function (e) {
    if (e.status === 409) formMsg("jiMsg", e.message, true);
    else { delete myAnswers[m.id]; renderMoment(); formMsg("jiMsg", "That didn’t send. Tap your answer again.", true); }
  });
}
function renderMoment() {
  var m = S.moment, box = $("joinin");
  box.hidden = !m;
  if (!m) return;
  if (m.id !== lastMomentId) { lastMomentId = m.id; formMsg("jiMsg", ""); if (m.open) { if (current !== "now") toast(m.title + ": a question is open on the Now tab."); if (navigator.vibrate) try { navigator.vibrate([30, 60, 30]); } catch (e) {} } }
  $("jiTitle").textContent = m.title + (m.open ? " · play along" : " · answer");
  $("jiPrompt").textContent = m.prompt;
  var opts = $("jiOpts"); opts.textContent = "";
  var mine = myAnswers[m.id];
  m.options.forEach(function (o, i) {
    var b = el("button", null, o); b.type = "button";
    b.setAttribute("aria-pressed", mine === i ? "true" : "false");
    if (!m.open) {
      b.disabled = true;
      if (m.reveal === i) b.classList.add("right"); else if (m.reveal != null && m.reveal >= 0) b.classList.add("wrong");
      if (m.tally) b.appendChild(el("span", "tally", m.tally[i] + (m.tally[i] === 1 ? " guess" : " guesses")));
    } else b.addEventListener("click", function () { answer(i); });
    opts.appendChild(b);
  });
  if (m.open) { if (mine == null) formMsg("jiMsg", m.answered ? m.answered + (m.answered === 1 ? " phone has" : " phones have") + " answered." : "Tap your answer."); }
  else if (m.reveal != null && m.reveal >= 0) {
    var msg = mine == null ? "The answer was " + m.options[m.reveal] + "." : mine === m.reveal ? "You got it! A bauble is yours: hang it on the Tree tab." : "So close! It was " + m.options[m.reveal] + ".";
    formMsg("jiMsg", msg);
  } else formMsg("jiMsg", "Answers are closed.");
}

/* ---------- host mode: open the page once with #host=KEY ---------- */
var hm = location.hash.match(/(?:^#|&)host=([A-Za-z0-9_-]{4,64})/);
if (hm) {
  var k = hm[1]; history.replaceState(null, "", location.pathname + "#now"); hostKey = k;
  post("/api/host/check", {}, true).then(function () { store.set("ckc-host", k); showHost(); toast("Host mode is on for this phone."); },
    function (e) { if (isNetErr(e)) { store.set("ckc-host", k); showHost(); } else { hostKey = ""; toast("That host link didn’t work."); } });
}
function isHost() { return !!hostKey && !!store.get("ckc-host"); }
function showHost() {
  var on = isHost();
  $("host").hidden = !on; $("hostSign").hidden = on; $("hostChip").hidden = !on; if (!on) hostFly(false); document.querySelector('#tabs a[data-tab="host"]').hidden = !on; document.body.classList.toggle("ishost", on);
  $("hostEntry").textContent = on ? "Host controls" : "Hosts: sign in";
  if (on) { loadDoor(); loadHostNotes(); checkKey(); } else if (!S.notes.open) S.messages = [];
  renderWall(); renderNotes(); renderHostGames(); renderHostNotes();
}
/* the banner at the top of the Host tab says whether the server accepts this phone's host key */
function keyState(ok, why) {
  var st = $("hostKeySt"); st.className = "keyst " + (ok === true ? "ok" : ok === false ? "bad" : "");
  $("hostChip").classList.toggle("bad", ok === false); $("hostChip").textContent = ok === false ? "Host !" : "Host";
  if (ok === false) hostFly(true); // a key that stopped working is worth saying out loud
  st.textContent = ok === true ? "Host key accepted (checked " + clockText(Date.now()) + ")." : ok === false ? "Host key not accepted. Leave host mode and sign in again with the key from the owner." : why || "Couldn’t check the host key: no connection. Controls will work once the wifi is back.";
}
function checkKey() { $("hostKeySt").textContent = "Checking the host key…"; post("/api/host/check", {}, true).then(function () { keyState(true); }, function (e) { keyState(e.status === 403 ? false : null); }); }
function hostAct(path, body) { return post(path, body, true).catch(function (e) { if (e.status === 403) keyState(false); toast(e.status === 403 ? "Host key not accepted." : "Couldn’t reach the server."); }); }
var nowBusyUntil = 0;
function setNow(v) {
  if (performance.now() < nowBusyUntil) return; // a double tap is one step
  nowBusyUntil = performance.now() + 600;
  v = Math.max(-1, Math.min(N + 1, v));
  armed.start = armed.stop = 0;
  if (practising() || (v >= 0 && beforeDay())) {
    practice = v < 0 ? null : v; renderNow();
    $("hostNote").textContent = v < 0 ? "Practice over. Guests and the TV were never shown it." : "Practice: only this phone moves. Guests and the TV keep the programme for Saturday.";
    return;
  }
  var before = S.now, beforeAt = S.nowAt; S.now = v; S.nowAt = Date.now() - srvSkew; renderNow();
  post("/api/host/now", { now: v }, true).then(function (j) { if (j && j.nowAt) { S.nowAt = j.nowAt; renderNow(); } $("hostNote").textContent = "Moves the marker on every phone and the TV."; }, function (e) {
    if (e.status === 403) { S.now = before; S.nowAt = beforeAt; renderNow(); keyState(false); toast("Host key not accepted."); return; }
    if (e.status === 409) { S.now = before; S.nowAt = beforeAt; renderNow(); $("hostNote").textContent = "The server says it isn’t 12 December yet in Nairobi, so guests weren’t moved. Check this phone’s date."; return; }
    $("hostNote").textContent = "Couldn’t reach the server. The marker moved on this phone only.";
  });
}
// Starting and stopping change every phone and the TV, so each takes a second tap within 4 seconds.
function arm(which) { armed[which] = performance.now(); renderNow(); setTimeout(renderNow, 4100); }
$("next").addEventListener("click", function () {
  var F = following();
  if (F.clock) { setNow(F.now); return; } // take over where the clock has got to: the player guests see now
  var idx = practising() ? practice : beforeDay() ? -1 : S.now;
  if (idx < 0 && !(armed.start && performance.now() - armed.start < 4000)) { arm("start"); return; }
  setNow(idx + 1);
});
$("prev").addEventListener("click", function () { setNow((practising() ? practice : following().now) - 1); });
$("stopNow").addEventListener("click", function () {
  if (!(armed.stop && performance.now() - armed.stop < 4000)) { arm("stop"); return; }
  setNow(-1);
});
/* the printed code: on for a short while, then people come in by a friend's spark */
var doorUntil = 0;
function renderDoor() {
  var left = doorUntil - Date.now();
  $("doorSum").textContent = left > 0 ? "Door QR code: on, " + Math.ceil(left / 60000) + " min left" : "Door QR code: off";
  $("doorNote").textContent = left > 0 ? "On: switches itself off in " + Math.ceil(left / 60000) + " min." : "Off: new people join from a friend’s phone.";
}
function door(body) { return post("/api/host/door", body, true).then(function (j) { doorUntil = Date.now() + j.left; renderDoor(); }, function (e) { $("doorNote").textContent = e.status === 403 ? "Host key not accepted." : "Couldn’t reach the server."; }); }
var printDrawn = false;
function loadDoor() {
  door({});
  if (printDrawn) return;
  fetch("/api/printlink", { headers: { "X-Host-Key": hostKey }, credentials: "same-origin" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (j) { printDrawn = true; drawQr($("printQr"), j.url); }).catch(function () {});
}
$("doorOpen").addEventListener("click", function () { door({ minutes: 15 }); });
$("doorClose").addEventListener("click", function () { door({ minutes: 0 }); });
setInterval(function () { if (isHost() && doorUntil) renderDoor(); }, 10000);
/* the Host button in the band opens a small flyout under it; a tap outside, Esc or Host controls closes it */
function hostFly(open) {
  var f = $("hostOn"), c = $("hostChip"); if (!f || !c) return;
  open = open === undefined ? f.hidden : open;
  if (open) { var r = c.getBoundingClientRect(); f.style.top = Math.round(r.bottom + 8) + "px"; }
  f.hidden = !open; c.setAttribute("aria-expanded", open ? "true" : "false");
}
$("hostChip").addEventListener("click", function (e) { e.stopPropagation(); hostFly(); });
$("hostGo").addEventListener("click", function () { hostFly(false); });
document.addEventListener("click", function (e) { if (!$("hostOn").hidden && !e.target.closest("#hostOn, #hostChip")) hostFly(false); });
document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("hostOn").hidden) { hostFly(false); $("hostChip").focus(); } });
addEventListener("scroll", function () { if (!$("hostOn").hidden) hostFly(true); }, { passive: true });
function leaveHost() { store.del("ckc-host"); hostKey = ""; showHost(); toast("Host mode is off on this phone."); }
var leaveArm = 0;
$("hostOff").addEventListener("click", function () { // a second tap within 4 seconds, so a stray tap never drops the controls
  var b = this;
  if (!(leaveArm && performance.now() - leaveArm < 4000)) { leaveArm = performance.now(); b.textContent = "Tap again to leave"; setTimeout(function () { leaveArm = 0; b.textContent = "Leave host mode"; }, 4000); return; }
  leaveArm = 0; b.textContent = "Leave host mode"; leaveHost();
});
/* Host sign in on the More tab: already in as a guest, so only the host key is asked for */
document.querySelectorAll(".showkey").forEach(function (b) {
  b.addEventListener("click", function () { var i = $(b.getAttribute("data-for")); var on = i.type === "password"; i.type = on ? "text" : "password"; b.textContent = on ? "Hide key" : "Show key"; b.setAttribute("aria-pressed", on ? "true" : "false"); });
});
$("hostSignForm").addEventListener("submit", function (e) {
  e.preventDefault();
  var k = $("hsKey").value.trim(); if (!k) return;
  var before = hostKey; hostKey = k; formMsg("hsMsg", "Checking…");
  post("/api/host/check", {}, true).then(function () {
    store.set("ckc-host", k); $("hsKey").value = ""; formMsg("hsMsg", "");
    showHost(); show("host"); toast("Host mode is on for this phone.");
  }, function (err) {
    hostKey = before;
    formMsg("hsMsg", err.status === 429 ? "Too many tries. Wait a minute and try again." : err.status === 403 ? "That host key didn’t work." : "Couldn’t reach the server. Try again.", true);
  });
});
var wipeArmed = false;
$("hostWipe").addEventListener("click", function () {
  if (!wipeArmed) { wipeArmed = true; $("hostWipe").textContent = "Tap again to wipe everything"; setTimeout(function () { wipeArmed = false; $("hostWipe").textContent = "Wipe everything (start the day again)"; }, 4000); return; }
  wipeArmed = false; hostAct("/api/host/wipe", {}).then(function () { toast("Everything was wiped."); });
});
var hgA = $("hgAnswer");
C.TUNES.forEach(function (tn, i) { hgA.appendChild(new Option(tn, String(i))); });
$("hgAsk").addEventListener("click", function () {
  var ans = C.TUNES[+hgA.value];
  var pool = C.TUNES.filter(function (x) { return x !== ans; }).sort(function () { return Math.random() - .5; }).slice(0, 3);
  var opts = pool.concat([ans]).sort(function () { return Math.random() - .5; });
  hostAct("/api/host/moment", { game: "tune", title: "Name That Tune", prompt: "Which carol is the pianist playing?", options: opts, answer: opts.indexOf(ans) });
});
var starArmed = false;
function hostStarLabel() { var b = $("hostStar"); b.textContent = ""; b.appendChild(ico("star", 18)); b.appendChild(document.createTextNode("Run the star lucky draw")); }
hostStarLabel();
$("hostStar").addEventListener("click", function () {
  if (!starArmed) { starArmed = true; $("hostStar").textContent = "Tap again to draw"; setTimeout(function () { starArmed = false; hostStarLabel(); }, 4000); return; }
  starArmed = false; hostStarLabel();
  hostAct("/api/host/star", {}).then(function (j) { if (j && j.star) { S.star = j.star; renderHostStar(); } });
});
$("hgReveal").addEventListener("click", function () { hostAct("/api/host/moment/close", {}); });
$("hgClear").addEventListener("click", function () { hostAct("/api/host/moment/clear", {}); });
function renderHostGames() {
  if (!isHost()) return;
  var m = S.moment;
  $("hgNote").textContent = !m ? "No question open." : m.open ? m.answered + " phones have answered." : "Answer shown on phones.";
  var box = $("hgTeams"); box.textContent = "";
  var t = S.teams; if (!t) return;
  for (var i = 0; i < t.n; i++) (function (i) {
    var row = el("div"); row.appendChild(el("span", null, teamLabel(i) + ": " + t.score[i]));
    var minus = el("button", "alt small", "−1"), plus = el("button", "small", "+1"); minus.type = plus.type = "button";
    minus.setAttribute("aria-label", "Take a point from " + t.names[i]); plus.setAttribute("aria-label", "Give a point to " + t.names[i]);
    minus.addEventListener("click", function () { hostAct("/api/host/teams", { add: { team: i, points: -1 } }); });
    plus.addEventListener("click", function () { hostAct("/api/host/teams", { add: { team: i, points: 1 } }); });
    row.appendChild(minus); row.appendChild(plus); box.appendChild(row);
  })(i);
}

/* ---------- carols: a list, and a full-screen reader for the words ---------- */
try { history.scrollRestoration = "manual"; } catch (e) {}
var cbox = $("carols"), KEYS = LYR.map(function (L) { return L[0]; }), rdKey = null, rdPushed = false, wake = null;
LYR.forEach(function (L) {
  var li = el("li"), b = el("button", "carolbtn"); b.type = "button"; b.dataset.k = L[0]; b.id = "carol-" + L[0];
  b.appendChild(el("span", "ct", PIECE[L[0]].t));
  b.addEventListener("click", function () { rdPushed = true; location.hash = "#carol-" + L[0]; });
  li.appendChild(b); cbox.appendChild(li);
});
function lockScreen() { // keep the screen on while the words are up, where the phone allows it
  if (!navigator.wakeLock || wake || document.hidden) return;
  navigator.wakeLock.request("screen").then(function (w) { wake = w; w.addEventListener("release", function () { wake = null; }); }, function () {});
}
document.addEventListener("visibilitychange", function () { if (!document.hidden && rdKey) lockScreen(); });
function carolHead(k, box) { // key and easy chords for players
  var d = PIECE[k]; if (!d) return;
  if (d.key && d.ch) box.appendChild(el("p", "chords", "Key of " + d.key + " · easy chords: " + d.ch));
}
function openCarol(k) {
  var L = LYR.filter(function (x) { return x[0] === k; })[0]; if (!L) return;
  rdKey = k; $("rdTitle").textContent = PIECE[k].t;
  var body = $("rdBody"); body.textContent = "";
  carolHead(k, body); L[1].forEach(function (s) { body.appendChild(el("p", s[1] ? "ref" : "", s[0])); });
  var i = KEYS.indexOf(k), pv = KEYS[i - 1], nx = KEYS[i + 1];
  $("rdPrev").hidden = !pv; $("rdNext").hidden = !nx;
  if (pv) $("rdPrev").textContent = "\u2039 " + PIECE[pv].t;
  if (nx) $("rdNext").textContent = PIECE[nx].t + " \u203a";
  $("reader").hidden = false; document.body.classList.add("reading"); body.scrollTop = 0;
  lockScreen(); singChip();
}
function closeCarol() {
  if (!rdKey) return;
  rdKey = null; $("reader").hidden = true; document.body.classList.remove("reading");
  if (wake) { wake.release().catch(function () {}); wake = null; }
  window.scrollTo(0, 0); setTimeout(function () { window.scrollTo(0, 0); }, 0); // after the browser's own Back scroll
}
function leaveReader() { // Close: same as Back when we opened it, otherwise just tidy the address
  if (rdPushed && /^#carol-/.test(location.hash)) { rdPushed = false; history.back(); }
  else { history.replaceState(null, "", "#sing"); closeCarol(); }
}
window.addEventListener("hashchange", function () { if (!/^#carol-/.test(location.hash)) { rdPushed = false; closeCarol(); } });
$("rdClose").addEventListener("click", leaveReader);
document.addEventListener("keydown", function (e) { if (e.key === "Escape" && rdKey) leaveReader(); });
function stepCarol(d) { var k = KEYS[KEYS.indexOf(rdKey) + d]; if (k) { history.replaceState(null, "", "#carol-" + k); openCarol(k); } }
$("rdPrev").addEventListener("click", function () { stepCarol(-1); });
$("rdGo").addEventListener("click", function () { if (lastSing) { history.replaceState(null, "", "#carol-" + lastSing); openCarol(lastSing); } });
$("rdNext").addEventListener("click", function () { stepCarol(1); });
var size = 1.3, sv = parseFloat(store.get("ckc-size")); if (sv >= 1 && sv <= 2) size = sv;
function applySize() { document.documentElement.style.setProperty("--lyric", size + "rem"); store.set("ckc-size", size); }
$("bigger").addEventListener("click", function () { size = Math.min(2, size + .15); applySize(); });
$("smaller").addEventListener("click", function () { size = Math.max(1, size - .15); applySize(); });
applySize();

/* ---------- carol request wall ---------- */
var pick = $("reqPick");
pick.appendChild(new Option("Choose a carol…", ""));
LYR.map(function (l) { return PIECE[l[0]].t; }).sort().forEach(function (t) { pick.appendChild(new Option(t, t)); });
pick.appendChild(new Option("Something else…", "__other"));
pick.addEventListener("change", function () { $("reqOtherWrap").hidden = pick.value !== "__other"; if (pick.value === "__other") $("reqOther").focus(); });
var voted = store.json("ckc-voted", []);
$("reqForm").addEventListener("submit", function (ev) {
  ev.preventDefault();
  var title = pick.value === "__other" ? $("reqOther").value.trim() : pick.value;
  if (!title) { formMsg("reqMsg", "Pick a carol first.", true); return; }
  var body = { title: title.slice(0, 60), cid: rid() };
  post("/api/request", body).then(function (r) {
    if (r.id && voted.indexOf(r.id) < 0) { voted.push(r.id); store.set("ckc-voted", JSON.stringify(voted)); }
    formMsg("reqMsg", r.merged ? "Already on the wall, so we added your vote." : "Added to the wall. Thank you!");
    pick.value = ""; $("reqOther").value = ""; $("reqOtherWrap").hidden = true;
  }, function (e) {
    if (isNetErr(e)) { queue("/api/request", body); formMsg("reqMsg", "Saved on this phone. It will go up when you’re back online."); pick.value = ""; }
    else formMsg("reqMsg", e.message, true);
  });
});
function renderWall() {
  var w = $("wall"); w.textContent = "";
  var list = S.requests.slice().sort(function (a, b) { return (a.sung - b.sung) || (b.votes - a.votes) || (a.at - b.at); });
  $("wallEmpty").hidden = list.length > 0;
  list.forEach(function (r) {
    var li = el("li", "req" + (r.sung ? " sung" : ""));
    var what = el("div", "what"); what.appendChild(el("b", null, r.title));
    what.appendChild(el("span", null, (r.sung ? "Sung · " : "") + (r.by ? "Asked by " + r.by : "Requested")));
    li.appendChild(what);
    var mineVote = voted.indexOf(r.id) >= 0;
    var v = el("button", "vote", "♥ " + r.votes); v.type = "button";
    v.setAttribute("aria-pressed", mineVote ? "true" : "false");
    v.setAttribute("aria-label", (mineVote ? "You voted. " : "Vote for ") + r.title + ", " + r.votes + " votes");
    v.disabled = mineVote || r.sung;
    v.addEventListener("click", function () {
      voted.push(r.id); store.set("ckc-voted", JSON.stringify(voted)); r.votes++; renderWall();
      post("/api/request/" + r.id + "/vote", {}).catch(function (e) { if (isNetErr(e)) queue("/api/request/" + r.id + "/vote", {}); });
    });
    li.appendChild(v);
    if (isHost()) {
      var hb = el("div", "hostbtns");
      var s = el("button", "link", r.sung ? "Mark as not sung" : "Mark as sung"); s.type = "button";
      s.addEventListener("click", function () { hostAct("/api/host/sung", { id: r.id }); });
      var x = el("button", "link", "Remove"); x.type = "button";
      x.addEventListener("click", function () { hostAct("/api/host/hide", { kind: "request", id: r.id }); });
      hb.appendChild(s); hb.appendChild(x); li.appendChild(hb);
    }
    w.appendChild(li);
  });
}

/* ---------- notes to players + keepsake ---------- */
var to = $("noteTo");
to.appendChild(new Option("Choose a player…", ""));
PERF.forEach(function (P, i) { to.appendChild(new Option(P.name, String(i))); });
$("noteText").addEventListener("input", function () { $("noteCount").textContent = $("noteText").value.length; });
$("noteForm").addEventListener("submit", function (ev) {
  ev.preventDefault();
  var t = $("noteText").value.trim();
  if (to.value === "") { formMsg("noteMsg", "Choose who the note is for.", true); return; }
  if (!t) { formMsg("noteMsg", "Write a few words first.", true); return; }
  var body = { to: +to.value, text: t.slice(0, 280), cid: rid() }, pname = PERF[+to.value].name;
  var done = function (msg) { formMsg("noteMsg", msg); $("noteText").value = ""; $("noteCount").textContent = "0"; };
  post("/api/message", body).then(function (r) { done("Sent to " + pname + ". Thank you!"); if (r && r.earned) earned(); }, function (e) {
    if (isNetErr(e)) { queue("/api/message", body); done("Saved on this phone. It will reach " + pname + " when you’re back online."); }
    else formMsg("noteMsg", e.message, true);
  });
});
var keepSel = -1, kchips = [];
PERF.forEach(function (P, i) {
  var b = el("button"); b.type = "button"; b.setAttribute("aria-pressed", "false");
  b.addEventListener("click", function () { keepSel = keepSel === i ? -1 : i; renderNotes(); });
  $("keepChips").appendChild(b); kchips.push(b);
});
function notesFor(i) { return S.messages.filter(function (m) { return m.to === i; }); }
function sealedForMe() { return !S.notes.open && !isHost(); }
function renderHostNotes() {
  var n = S.notes.count || 0, open = S.notes.open;
  $("hnSum").textContent = "Notes to players: " + (open ? "open" : "sealed") + " (" + n + ")";
  $("hnOpen").textContent = open ? "Seal the notes again" : "Open the notes for everyone";
  $("hnOpen").classList.toggle("alt", open);
  $("hnNote").textContent = open ? "Everyone can read the notes and save keepsakes now." : "Guests can’t read the notes until you open them. You can read them on the More tab.";
}
$("hnOpen").addEventListener("click", function () { hostAct("/api/host/notes", { open: !S.notes.open }).then(function (j) { if (j) { S.notes = j.open !== undefined ? { open: j.open, count: j.count, counts: j.counts } : S.notes; renderHostNotes(); } }); });
function renderNotes() {
  var sealed = sealedForMe();
  kchips.forEach(function (b, i) {
    var n = sealed ? (S.notes.counts[i] || 0) : notesFor(i).length; b.textContent = PERF[i].name + " ";
    b.appendChild(el("span", "n", "(" + n + ")"));
    b.setAttribute("aria-pressed", keepSel === i ? "true" : "false");
  });
  $("keepView").hidden = keepSel < 0;
  if (keepSel < 0) return;
  var list = sealed ? [] : notesFor(keepSel), ul = $("keepList"); ul.textContent = "";
  var waiting = S.notes.counts[keepSel] || 0;
  $("keepSealed").hidden = !sealed;
  $("keepSealed").textContent = waiting ? (waiting === 1 ? "1 note is" : waiting + " notes are") + " waiting for " + PERF[keepSel].name + ". The hosts will open them at the end." : "Notes stay sealed until the hosts open them at the end.";
  $("keepEmpty").hidden = sealed || list.length > 0;
  $("keepSave").disabled = $("keepCopy").disabled = !list.length;
  list.forEach(function (m) {
    var li = el("li"); li.appendChild(el("p", null, m.text)); li.appendChild(el("span", "from", "— " + m.by));
    if (isHost()) { var x = el("button", "link", "Remove"); x.type = "button"; x.addEventListener("click", function () { hostAct("/api/host/hide", { kind: "message", id: m.id }); }); li.appendChild(x); }
    ul.appendChild(li);
  });
}
function keepText(i) {
  return "Notes for " + PERF[i].name + "\nCarols, Keys & Coals · 12 December 2026\n\n" +
    notesFor(i).map(function (m) { return "“" + m.text + "”\n— " + m.by; }).join("\n\n") + "\n";
}
$("keepCopy").addEventListener("click", function () {
  var t = keepText(keepSel);
  var ok = function () { formMsg("keepMsg", "Copied. Paste it into a note or message to keep it."); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, fallback); else fallback();
  function fallback() {
    var ta = el("textarea"); ta.value = t; document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); ok(); } catch (e) { formMsg("keepMsg", "Couldn’t copy. Try Save as picture.", true); }
    ta.remove();
  }
});
function saveImage(blob, file, title, msgId, okText) {
  if (navigator.canShare && window.File) {
    var f = new File([blob], file, { type: "image/png" });
    if (navigator.canShare({ files: [f] })) {
      navigator.share({ files: [f], title: title }).then(function () { formMsg(msgId, okText); }, function (e) { if (e && e.name !== "AbortError") dl(); });
      return;
    }
  }
  dl();
  function dl() {
    var url = URL.createObjectURL(blob), a = el("a"); a.href = url; a.download = file; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    formMsg(msgId, "Picture saved to your downloads.");
  }
}
$("familyName").value = store.get("ckc-family") || "";
$("familyName").addEventListener("input", function () { var v = $("familyName").value.trim(); if (v) store.set("ckc-family", v); else store.del("ckc-family"); });
$("treeSave").addEventListener("click", function () {
  var b = $("treeSave"); b.disabled = true; formMsg("treeSaveMsg", "Making your picture…");
  CKCTree.picture(S, { mine: ME ? ME.nick : "", family: $("familyName").value.trim() }).then(function (blob) {
    b.disabled = false; formMsg("treeSaveMsg", "");
    saveImage(blob, "Carols-Keys-Coals-tree.png", "Our Carols, Keys & Coals tree", "treeSaveMsg", "Saved. Merry Christmas!");
  }, function () { b.disabled = false; formMsg("treeSaveMsg", "Couldn’t make the picture. Take a screenshot of the TV instead.", true); });
});
$("keepSave").addEventListener("click", function () {
  var i = keepSel, name = PERF[i].name;
  drawKeepsake(i).then(function (blob) {
    var file = "Notes-for-" + name + ".png";
    if (navigator.canShare && window.File) {
      var f = new File([blob], file, { type: "image/png" });
      if (navigator.canShare({ files: [f] })) {
        navigator.share({ files: [f], title: "Notes for " + name }).then(function () { formMsg("keepMsg", "Saved. Merry Christmas, " + name + "!"); }, function (e) { if (e && e.name !== "AbortError") download(blob, file); });
        return;
      }
    }
    download(blob, file);
  }, function () { formMsg("keepMsg", "Couldn’t make the picture. Use Copy the words instead.", true); });
  function download(blob, file) {
    var url = URL.createObjectURL(blob), a = el("a"); a.href = url; a.download = file; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    formMsg("keepMsg", "Picture saved to your downloads.");
  }
});
function wrap(ctx, text, maxW) {
  var out = [];
  String(text).split("\n").forEach(function (para) {
    var words = para.split(/\s+/), line = "";
    words.forEach(function (w) {
      var test = line ? line + " " + w : w;
      if (ctx.measureText(test).width > maxW && line) { out.push(line); line = w; } else line = test;
      while (ctx.measureText(line).width > maxW && line.length > 1) { var cut = line.length - 1; while (cut > 1 && ctx.measureText(line.slice(0, cut)).width > maxW) cut--; out.push(line.slice(0, cut)); line = line.slice(cut); }
    });
    out.push(line);
  });
  return out;
}
function drawKeepsake(i) {
  return new Promise(function (resolve, reject) {
    var W = 1080, pad = 90, inner = W - pad * 2, serif = 'Georgia, "Times New Roman", serif', sans = "system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
    var cv = document.createElement("canvas"), ctx = cv.getContext("2d");
    if (!ctx) return reject();
    var notes = notesFor(i), blocks = [];
    ctx.font = "38px " + serif;
    notes.forEach(function (m) { blocks.push({ lines: wrap(ctx, "“" + m.text + "”", inner - 40), by: "— " + m.by }); });
    var H = 520 + blocks.reduce(function (h, b) { return h + b.lines.length * 54 + 110; }, 0) + 160;
    cv.width = W; cv.height = H;
    ctx.fillStyle = "#F8F1E0"; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#B8872B"; ctx.lineWidth = 6; ctx.strokeRect(30, 30, W - 60, H - 60);
    ctx.lineWidth = 2; ctx.strokeRect(46, 46, W - 92, H - 92);
    ctx.fillStyle = "#1F4D36"; ctx.fillRect(46, 46, W - 92, 14);
    ctx.textAlign = "center";
    ctx.fillStyle = "#7A5710"; ctx.font = "600 28px " + sans; ctx.fillText("CAROLS, KEYS & COALS · 12 DECEMBER 2026", W / 2, 160);
    ctx.fillStyle = "#7E1717"; ctx.font = "bold 84px " + serif; ctx.fillText("Notes for " + PERF[i].name, W / 2, 270);
    ctx.fillStyle = "#5E5242"; ctx.font = "italic 34px " + serif; ctx.fillText("Player " + PERF[i].n + " of " + N + " · from the garden full of family", W / 2, 330);
    ctx.strokeStyle = "#B8872B"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(W / 2 - 90, 385); ctx.lineTo(W / 2 + 90, 385); ctx.stroke();
    var y = 460; ctx.textAlign = "left";
    blocks.forEach(function (b) {
      var h = b.lines.length * 54 + 70;
      ctx.fillStyle = "#FFFAEE"; ctx.fillRect(pad, y - 44, inner, h); ctx.fillStyle = "#B8872B"; ctx.fillRect(pad, y - 44, 8, h);
      ctx.fillStyle = "#2B2118"; ctx.font = "38px " + serif;
      b.lines.forEach(function (l) { ctx.fillText(l, pad + 32, y); y += 54; });
      ctx.fillStyle = "#1F4D36"; ctx.font = "bold 30px " + sans; ctx.fillText(b.by, pad + 32, y); y += 110;
    });
    ctx.textAlign = "center"; ctx.fillStyle = "#7E1717"; ctx.font = "italic 40px " + serif;
    ctx.fillText("Merry Christmas from the Kyakas!", W / 2, H - 110);
    if (cv.toBlob) cv.toBlob(function (b) { b ? resolve(b) : reject(); }, "image/png"); else reject();
  });
}




/* ---------- photos + thanks ---------- */
$("driveLink").href = C.DRIVE;
var nl = $("names"); PERF.forEach(function (P) { nl.appendChild(el("li", null, P.name)); });
$("bow").addEventListener("click", function () {
  var items = [].slice.call(nl.children); items.forEach(function (i) { i.classList.remove("glow"); });
  items.forEach(function (it, i) { setTimeout(function () { it.classList.add("glow"); }, i * 350); });
});

/* ---------- start ---------- */
function renderAll() { keepTexts(); if ($("agSum")) renderAfterTile(); renderNow(); renderCheers(); renderWall(); renderNotes(); renderGames(); renderTree(); refreshSegs(); }
route(); renderAll(); showHost(); renderInstall(); loadMe();
if (location.protocol === "file:") setConn(false); else connect();
/* ---------- host announcement: a small card under the ribbon, dismissable, shown to late joiners while current ---------- */
var shownNotice = null;
function renderNotice() {
  var n = S.notice, box = $("notice");
  if (!n || store.get("ckc-notice-x") === n.id) { box.hidden = true; shownNotice = null; if (typeof placePill === "function") placePill(); return; }
  $("noticeText").textContent = n.text;
  setTimeout(placePill, 0);
  if (shownNotice !== n.id) {
    shownNotice = n.id; box.hidden = false;
    box.classList.remove("in"); void box.offsetWidth; box.classList.add("in");
    if (navigator.vibrate) try { navigator.vibrate([12, 60, 12]); } catch (e) {}
  }
}
/* off the Now tab the announcement is one line: a tap on it shows all of it */
$("notice").addEventListener("click", function (e) { if (e.target.closest("button") || this.dataset.swiped) return; if (current !== "now" || nowHeld() || this.classList.contains("full")) this.classList.toggle("full"); });
$("noticeX").addEventListener("click", function () { if (S.notice) store.set("ckc-notice-x", S.notice.id); $("notice").hidden = true; placePill(); });
$("annSend").addEventListener("click", function () {
  var t = $("annText").value.trim(); if (!t) { $("annNote").textContent = "Write a short message first."; return; }
  hostAct("/api/host/notice", { text: t }).then(function (j) { if (j && j.ok) { $("annText").value = ""; $("annCount").textContent = "0"; $("annNote").textContent = "Sent to every phone and the TV."; } });
});
$("annClear").addEventListener("click", function () { hostAct("/api/host/notice", { clear: true }).then(function () { $("annNote").textContent = "Announcement taken down."; }); });
$("annText").addEventListener("input", function () { $("annCount").textContent = $("annText").value.length; });

/* ---------- quiet auto-update ----------
   A new deploy ships a new sw.js. The phone checks every 5 minutes and when it comes back to the app.
   The new version takes over in the background; the page reloads only at a safe moment
   (app in the background, or the next tab change with nothing typed, no question open and no reveal showing). */
var updateReady = false, shownAt = 0; // when the phone last came back to the app (not page load)
document.addEventListener("visibilitychange", function () { if (!document.hidden) shownAt = Date.now(); });
function safeToReload() {
  if (drag || hanging) return false;
  if (!$("reveal").hidden) return false;
  if (JMP && JMP.on) return false;                          // mid-jump
  if (!$("shareBox").hidden) return false;                  // showing a code for a friend to scan
  if ($("starWin") && !$("starWin").hidden) return false;   // choosing where the star goes
  if (S.moment && S.moment.open && myAnswers[S.moment.id] == null) return false;
  // only words someone typed count: text boxes whose value differs from what the page put there (not sliders, radios or preset values)
  var f = document.querySelectorAll("textarea, input");
  for (var i = 0; i < f.length; i++) { var e = f[i]; if (!/^(textarea|text|search|email|tel|url|number|password)$/.test(e.tagName === "TEXTAREA" ? "textarea" : e.type)) continue; if (e.value && e.value !== e.defaultValue && e.id !== "familyName" && e.id !== "famN") return false; }
  return true;
}
var pill = null;
/* ---------- one banner at a time: the hosts' announcement, an update, the keep note, install steps ----------
 * Each banner still decides for itself whether it wants to show (its hidden attribute). The queue lets the first
 * one that wants to show through and holds the rest back (class qwait), with a small "1 more" badge to see the next. */
var bqSkip = [];
/* the banners above the Now cards show one at a time; the rest wait behind "N more". The update pill is a small corner button, not a banner, so it never waits. */
/* v61: the notifications float over the top of the page (#banners), one at a time; the keep-note and the install steps
   only on the Now tab. Swipe one up or sideways, or tap its own close button, to dismiss it. */
/* while a live question is open the answers come first: the keep-note and install steps wait, the announcement shrinks to one line */
function qOpen() { var j = $("joinin"); return !!j && !j.hidden; }
function nowHeld() { var w = $("welcome"); return qOpen() || (w && !w.hidden) || (segOf.now && segOf.now !== "now"); } // and the first-time welcome: its "Let's go" comes first // the Programme and Schedule sections are not where these belong
function bannerList() { var q = nowHeld(); return [$("spBanner"), $("notice"), $("keepNote"), $("install")].filter(function (b) { return b && ((current === "now" && !q) || b.id === "notice" || b.id === "spBanner"); }); }
var BANNER_X = { spBanner: "spBannerX", notice: "noticeX", keepNote: "keepNoteOk", install: "installX" };
function bannerQueue() {
  document.body.classList.toggle("bslim", !!nowHeld()); // the announcement is one line, as on the other tabs
  ["keepNote", "install"].forEach(function (id) { var b = $(id); if (b) b.classList.toggle("qhold", !!nowHeld()); });
  var want = bannerList().filter(function (b) { return !b.hidden; });
  want.sort(function (a, b) { return bqSkip.indexOf(a) - bqSkip.indexOf(b); });
  ["spBanner", "notice", "keepNote", "install"].forEach(function (id) { var b = $(id); if (b) b.classList.remove("qwait"); });
  bannerList().forEach(function (b) { b.classList.remove("qwait"); var x = b.querySelector(".bqmore"); if (x) x.remove(); });
  want.forEach(function (b, i) { if (i) b.classList.add("qwait"); });
  if (want.length > 1) {
    var m = el("button", "bqmore", (want.length - 1) + " more"); m.type = "button"; m.setAttribute("aria-label", "Show the next notice (" + (want.length - 1) + " more)");
    m.addEventListener("click", function (e) { e.stopPropagation(); bqSkip = bqSkip.filter(function (x) { return x !== want[0]; }); bqSkip.push(want[0]); bannerQueue(); });
    var lab = want[0].id === "notice" && want[0].querySelector(".label"), dismiss = want[0].querySelector("#keepNoteOk");
    if (lab) lab.appendChild(m); // the announcement: in its "From the hosts" line, so the words keep their width
    else want[0].insertBefore(m, dismiss || null); // beside the banner's own close button, never over it
  }
  placeBanners();
  if (typeof placePill === "function") placePill();
}
var banRaf = 0;
function placeBanners() { // just under the header bar, wherever it is (the Now tab's title scrolls away above it)
  cancelAnimationFrame(banRaf);
  banRaf = requestAnimationFrame(function () {
    var y = $("ribbon").getBoundingClientRect().bottom, sg = document.querySelector('.segs[data-for="' + current + '"]');
    if (sg && sg.offsetHeight && !sg.closest("[hidden]")) { var r = sg.getBoundingClientRect(); if (r.top < y + 80 && r.bottom > y) y = Math.max(y, r.bottom); } // the section buttons stay free to tap
    $("banners").style.top = Math.max(0, Math.round(y)) + 6 + "px";
  });
}
addEventListener("scroll", placeBanners, { passive: true }); addEventListener("resize", placeBanners);
(function () { // swipe a notification away: up, or to either side
  var box = $("banners"), st = null;
  box.addEventListener("pointerdown", function (e) {
    var b = e.target.closest("#banners > *"); if (!b || e.target.closest("button, a, input, select, textarea") || e.button > 0) return;
    st = { b: b, x: e.clientX, y: e.clientY, dx: 0, dy: 0, id: e.pointerId, moved: false };
  });
  addEventListener("pointermove", function (e) {
    if (!st || e.pointerId !== st.id) return;
    st.dx = e.clientX - st.x; st.dy = Math.min(0, e.clientY - st.y);
    if (!st.moved && Math.hypot(st.dx, st.dy) < 8) return;
    st.moved = true; st.b.classList.add("swiping");
    st.b.style.transform = "translate(" + st.dx + "px," + st.dy + "px)"; st.b.style.opacity = String(Math.max(.2, 1 - Math.max(Math.abs(st.dx), -st.dy) / 220));
  });
  function end(e) {
    if (!st || (e && e.pointerId !== st.id)) return;
    var d = st; st = null; d.b.classList.remove("swiping");
    if (d.moved) { d.b.dataset.swiped = "1"; setTimeout(function () { delete d.b.dataset.swiped; }, 0); }
    var gone = Math.abs(d.dx) > 80 || d.dy < -40;
    if (!gone) { d.b.style.transform = ""; d.b.style.opacity = ""; return; }
    var x = $(BANNER_X[d.b.id]);
    d.b.style.transform = Math.abs(d.dx) > 80 ? "translate(" + (d.dx > 0 ? "110%" : "-110%") + "," + d.dy + "px)" : "translate(0,-140%)"; d.b.style.opacity = "0";
    setTimeout(function () { if (x) x.click(); d.b.style.transform = ""; d.b.style.opacity = ""; }, 180);
  }
  box.addEventListener("dragstart", function (e) { e.preventDefault(); });
  addEventListener("pointerup", end); addEventListener("pointercancel", function () { if (st) { st.b.classList.remove("swiping"); st.b.style.transform = ""; st.b.style.opacity = ""; st = null; } });
})();
if (window.MutationObserver) { var bqObs = new MutationObserver(function () { bannerQueue(); }); [$("spBanner"), $("notice"), $("keepNote"), $("install"), $("joinin"), $("welcome")].forEach(function (b) { if (b) bqObs.observe(b, { attributes: true, attributeFilter: ["hidden"] }); }); }
function showUpdatePill() {
  if (pill) return;
  pill = document.createElement("button"); pill.type = "button"; pill.className = "updpill";
  pill.setAttribute("aria-label", "An update is ready. Tap to apply it.");
  pill.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5l1.2 3.3 3.3 1.2-3.3 1.2L8 10.5 6.8 7.2 3.5 6 6.8 4.8z"/></svg>';
  pill.appendChild(document.createTextNode("Update ready"));
  pill.addEventListener("click", function () { applyUpdate(true); });
  document.body.appendChild(pill); placePill(); bannerQueue();
  requestAnimationFrame(function () { pill.classList.add("in"); });
}
/* the pill sits just under the ribbon, or under the announcement card when one is showing */
function placePill() {
  if (!pill) return;
  var r = $("banners").getBoundingClientRect(), rb = $("ribbon").getBoundingClientRect(); // under the floating notification, if one shows
  pill.style.top = Math.round(r.height > 0 ? r.bottom + 8 : Math.max(0, rb.bottom) + 11) + "px";
}
function applyUpdate(force) {
  if (!updateReady || (!force && !safeToReload())) return;
  updateReady = false;
  try { sessionStorage.setItem("ckc-updated", "1"); } catch (e) {}
  location.reload();
}
window.addEventListener("hashchange", function () { applyUpdate(false); });
document.addEventListener("visibilitychange", function () { if (document.hidden) applyUpdate(false); });
try { if (sessionStorage.getItem("ckc-updated")) { sessionStorage.removeItem("ckc-updated"); setTimeout(function () { toast("Updated to the latest version."); }, 600); } } catch (e) {}
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  var hadSW = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("message", function (e) { if (e.data && e.data.open === "play") { show("play", null, "spirit"); setTimeout(function () { $("spiritCard").scrollIntoView({ block: "start" }); }, 30); } });
  navigator.serviceWorker.addEventListener("controllerchange", function () {
    if (!hadSW) { hadSW = true; return; } // first install, not an update
    updateReady = true;
    // hidden: reload now. Just back from the background (within 4 s) with nothing under way: reload before they start. Otherwise the pill, and the next safe moment.
    if (document.hidden || (Date.now() - shownAt < 4000 && safeToReload())) applyUpdate(false); else showUpdatePill();
  });
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("/sw.js").then(function (reg) {
      setInterval(function () { reg.update().catch(function () {}); }, 5 * 60 * 1000);
      document.addEventListener("visibilitychange", function () { if (!document.hidden) reg.update().catch(function () {}); });
    }).catch(function () {});
  });
}
/* ---------- host tiles open as bottom sheets; Close or a tap on the shade shuts them ---------- */
[].forEach.call(document.querySelectorAll("details.tile"), function (d) {
  d.querySelector(".sheetx").addEventListener("click", function () { d.open = false; });
  d.addEventListener("click", function (e) { if (e.target === d) d.open = false; });
});
document.addEventListener("keydown", function (e) { if (e.key === "Escape") [].forEach.call(document.querySelectorAll("details.tile[open]"), function (d) { d.open = false; }); });
/* the segment strip sticks just under the ribbon */
function setRibH() { var r = $("ribbon"); if (r) document.documentElement.style.setProperty("--ribh", r.offsetHeight + "px"); if (typeof placePill === "function") placePill(); }
setRibH(); window.addEventListener("resize", setRibH);
if (window.ResizeObserver) new ResizeObserver(setRibH).observe($("ribbon"));
/* go to whatever holds an element: its tab, its segment, and its host sheet (used by links and by the tests) */
function revealEl(e) {
  if (!e || !e.closest) return false;
  var v = e.closest(".view"); if (!v) return false;
  var seg = e.closest("[data-in]"), name = v.dataset.view;
  if (name === "host" && !isHost() && !e.closest("#hostSign")) return false;
  if (current !== name || (seg && segOf[name] !== seg.dataset.in)) show(name, null, seg ? seg.dataset.in : segOf[name]);
  var tile = e.closest("details.tile");
  [].forEach.call(document.querySelectorAll("details.tile[open]"), function (d) { if (d !== tile) d.open = false; });
  if (tile && !tile.open) tile.open = true;
  for (var d = e.parentElement; d && d !== v; d = d.parentElement) if (d.tagName === "DETAILS" && !d.classList.contains("tile") && !d.open && e !== d && !(e.tagName === "SUMMARY" && e.parentElement === d)) d.open = true;
  return true;
}
window.__ckcUpdate = function () { return { ready: updateReady, safe: safeToReload(), pill: !!(pill && pill.classList.contains("in")) }; }; // for the checks
window.ckcReveal = function (sel) { try { return revealEl(document.querySelector(sel)); } catch (x) { return false; } };
})();

/* ---------- forms on phones: while the keyboard is open the tab bar steps aside and the field stays in view ---------- */
(function () {
  var coarse = window.matchMedia && matchMedia("(pointer:coarse)").matches;
  if (!coarse) return;
  var vv = window.visualViewport;
  function typeable(t) { return !!t && (t.tagName === "TEXTAREA" || (t.tagName === "INPUT" && !/^(button|submit|checkbox|radio|range|color|file)$/.test(t.type))); }
  function update() {
    var a = document.activeElement, kb = typeable(a) && (!vv || vv.height < window.innerHeight * 0.82);
    document.body.classList.toggle("typing", kb);
    if (kb) a.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  document.addEventListener("focusin", function () { setTimeout(update, 350); });
  document.addEventListener("focusout", function () { setTimeout(update, 200); });
  if (vv) vv.addEventListener("resize", update);
  // Enter / Done submits; then the keyboard closes so the confirmation and the tab bar are in view
  document.addEventListener("submit", function () { setTimeout(function () { var a = document.activeElement; if (typeable(a)) a.blur(); }, 0); }, true);
})();

