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
function todayKey() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
var PERSONAL = ["ckc-cid", "ckc-team", "ckc-claps", "ckc-name", "ckc-outbox", "ckc-voted", "ckc-host", "ckc-now", "ckc-day"];
(function cleanup() {
  var day = store.get("ckc-day"), t = todayKey();
  if (t > C.EVENT_DAY || (day && day !== t)) PERSONAL.forEach(store.del);
  store.set("ckc-day", t);
})();

/* ---------- toast ---------- */
var toastT;
function toast(msg) { var t = $("toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 3200); }

/* ---------- names: first name only ---------- */
function firstName(v) {
  var w = String(v || "").trim().split(/\s+/)[0] || "";
  w = w.replace(/[^\p{L}\p{M}'’-]/gu, "").slice(0, 20);
  return w ? w.charAt(0).toLocaleUpperCase() + w.slice(1) : "";
}
var nameInputs = [].slice.call(document.querySelectorAll(".firstname"));
var savedName = store.get("ckc-name") || "";
nameInputs.forEach(function (i) {
  i.value = savedName;
  i.addEventListener("input", function () { if (/\s/.test(i.value.trim())) i.value = firstName(i.value); });
  i.addEventListener("blur", function () { i.value = firstName(i.value); });
});
function rememberName(n) { if (!n) return; store.set("ckc-name", n); nameInputs.forEach(function (i) { if (!i.value) i.value = n; }); }

/* ---------- network ---------- */
var hostKey = store.get("ckc-host") || "";
function post(path, body, host) {
  var h = { "Content-Type": "application/json" };
  if (host) h["X-Host-Key"] = hostKey;
  return fetch(path, { method: "POST", headers: h, body: JSON.stringify(body || {}), cache: "no-store" }).then(function (r) {
    if (r.status === 401) { location.reload(); throw Object.assign(new Error("passcode"), { status: 401 }); }
    return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || ("HTTP " + r.status)); e.status = r.status; throw e; } return j; });
  });
}
function isNetErr(e) { return !e.status || e.status >= 500; }
function retryable(e) { return isNetErr(e) || e.status === 429; }

/* outbox: requests and notes typed while offline send when we are back */
var outbox = store.json("ckc-outbox", []);
function saveOutbox() { if (outbox.length) store.set("ckc-outbox", JSON.stringify(outbox)); else store.del("ckc-outbox"); }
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

/* ---------- live state ---------- */
var S = { now: -1, claps: Array(N).fill(0), requests: [], messages: [], teams: null, moment: null, quest: null };
var live = false, everLive = false;
function setConn(ok) {
  live = ok; if (ok) everLive = true;
  var c = $("conn");
  if (ok) { c.hidden = true; flushOutbox(); flushClaps(); return; }
  c.hidden = false;
  c.textContent = everLive ? "Reconnecting… your taps are kept and will send when you’re back." : "Live cheering is offline. The programme and words still work.";
}
function apply(type, d) {
  if (type === "state" || type === "reset") {
    S.now = d.now; S.claps = d.claps.slice(); S.requests = d.requests; S.messages = d.messages;
    S.teams = d.teams || null; S.moment = d.moment || null; S.quest = d.quest || null;
    if (type === "reset") shown = S.claps.slice();
    renderNow(); renderClaps(); renderWall(); renderNotes(); renderGames(); return;
  }
  if (type === "now") { S.now = d.now; renderNow(); }
  if (type === "claps") { S.claps = d.claps.slice(); renderClaps(true); }
  if (type === "requests") { S.requests = d.requests; renderWall(); }
  if (type === "messages") { S.messages = d.messages; renderNotes(); }
  if (type === "game") { S.teams = d.teams; S.moment = d.moment; S.quest = d.quest; renderGames(); }
}
var es = null, pollT = null;
function poll() {
  fetch("/api/state", { cache: "no-store" }).then(function (r) { if (r.status === 401) location.reload(); if (!r.ok) throw 0; return r.json(); })
    .then(function (d) { apply("state", d); setConn(true); }, function () { setConn(false); });
}
function startPolling() { if (!pollT) { poll(); pollT = setInterval(poll, 6000); } }
function stopPolling() { clearInterval(pollT); pollT = null; }
function connect() {
  if (!("EventSource" in window)) { startPolling(); return; }
  es = new EventSource("/api/events");
  ["state", "reset", "now", "claps", "requests", "messages", "game"].forEach(function (t) {
    es.addEventListener(t, function (ev) { try { apply(t, JSON.parse(ev.data)); } catch (e) {} });
  });
  es.onopen = function () { setConn(true); stopPolling(); };
  es.onerror = function () { setConn(false); startPolling(); };
}
window.addEventListener("online", function () { if (es && es.readyState === 2) { es.close(); connect(); } poll(); });

/* ---------- programme ---------- */
var HAS = {}; LYR.forEach(function (l) { HAS[l[0]] = 1; });
var perfsBox = $("perfs"), cards = [], clapCounts = [], clapBtns = [];
PERF.forEach(function (P, i) {
  var c = el("article", "perf"); c.id = "player-" + i;
  var h = el("div", "perf-head");
  h.appendChild(el("span", "num", P.n + ".")); h.appendChild(el("h3", null, P.name)); h.appendChild(el("span", "badge", ""));
  c.appendChild(h);
  var ul = el("ul", "pieces");
  P.p.forEach(function (k) {
    var d = PIECE[k], li = el("li", "piece"), det = el("details"), sm = el("summary");
    sm.appendChild(el("span", "t", d.t + ((P.v && P.v[k]) || ""))); det.appendChild(sm);
    det.appendChild(el("p", "story", d.s));
    if (HAS[k]) { var a = el("a", "words", "Read the words"); a.href = "#carol-" + k; a.addEventListener("click", function (ev) { ev.preventDefault(); openCarol(k); }); det.appendChild(a); }
    else det.appendChild(el("p", "nolyr", "Played only. Words not printed (copyright)."));
    li.appendChild(det); ul.appendChild(li);
  });
  c.appendChild(ul);
  if (P.note) c.appendChild(el("p", "story", P.note));
  var row = el("div", "clap-row");
  var b = el("button", "clap", "👏 Clap for " + P.name); b.type = "button";
  b.setAttribute("aria-label", "Clap for " + P.name);
  b.addEventListener("click", function () { clap(i); });
  var cnt = el("span", "clap-count"); cnt.setAttribute("aria-live", "off");
  row.appendChild(b); row.appendChild(cnt); c.appendChild(row);
  perfsBox.appendChild(c); cards.push(c); clapBtns.push(b); clapCounts.push(cnt);
});

/* applause: every tap counts, sent in small batches */
var pending = store.json("ckc-claps", null);
if (!Array.isArray(pending) || pending.length !== N) pending = Array(N).fill(0);
function savePending() { if (pending.some(function (x) { return x > 0; })) store.set("ckc-claps", JSON.stringify(pending)); else store.del("ckc-claps"); }
var shown = Array(N).fill(0), mine = Array(N).fill(0);
function clap(i) {
  if (pending[i] < 300) { pending[i]++; savePending(); }
  mine[i]++;
  shown[i]++;
  burst(clapBtns[i]);
  renderClaps();
  if (navigator.vibrate) try { navigator.vibrate(8); } catch (e) {}
}
var EMO = ["👏", "✨", "🎹", "🎄", "⭐"];
function burst(btn) {
  if (document.querySelectorAll(".burst").length > 24) return;
  var s = el("span", "burst", EMO[Math.floor(Math.random() * EMO.length)]);
  s.style.setProperty("--dx", (Math.random() * 60 - 30).toFixed(0) + "px");
  btn.appendChild(s);
  setTimeout(function () { s.remove(); }, 950);
}
var clapSending = false;
function flushClaps() {
  if (clapSending || !live) return;
  for (var i = 0; i < N; i++) {
    if (pending[i] > 0) {
      var n = Math.min(30, pending[i]), who = i;
      pending[who] -= n; clapSending = true;
      post("/api/clap", { player: who, n: n }).then(function () { clapSending = false; savePending(); },
        function (e) { clapSending = false; if (retryable(e)) pending[who] += n; savePending(); });
      return;
    }
  }
}
setInterval(flushClaps, 700);
var lastServer = Array(N).fill(0);
function renderClaps(fromServer) {
  for (var i = 0; i < N; i++) {
    var target = S.claps[i] + pending[i];
    if (target > shown[i]) {
      if (fromServer && S.claps[i] > lastServer[i] && cards[i]) { cards[i].classList.remove("cheer"); void cards[i].offsetWidth; cards[i].classList.add("cheer"); }
      shown[i] = target;
    }
    lastServer[i] = S.claps[i];
    var t = clapCounts[i]; t.textContent = "";
    t.appendChild(el("b", null, shown[i].toLocaleString()));
    t.appendChild(document.createTextNode(shown[i] === 1 ? " clap" : " claps"));
    if (mine[i]) t.appendChild(document.createTextNode(" · " + mine[i] + " from you"));
  }
}

/* ---------- playing now ---------- */
function renderNow() {
  var idx = S.now;
  var txt = idx < 0 ? "Starting soon" : idx >= N ? "Carol sing-along" : PERF[idx].n + ". " + PERF[idx].name;
  $("nowText").textContent = txt;
  var g = $("goLink");
  g.textContent = idx >= N ? "Words" : idx >= 0 ? "Clap" : "Programme";
  g.setAttribute("href", idx >= N ? "#sing" : idx >= 0 ? "#player-" + idx : "#programme");
  cards.forEach(function (c, i) {
    c.classList.toggle("now", i === idx); c.classList.toggle("next", i === idx + 1); c.classList.toggle("done", i < idx);
    c.querySelector(".badge").textContent = i === idx ? "Playing now" : i === idx + 1 ? "Up next" : "";
  });
  $("prev").disabled = idx < 0; $("next").disabled = idx >= N;
  $("next").textContent = idx < 0 ? "Start recital" : idx === N - 1 ? "To the sing-along" : "Next player";
}

/* ---------- host mode: open the page once with #host=KEY ---------- */
var m = location.hash.match(/^#host=([A-Za-z0-9_-]{4,64})$/);
if (m) {
  var k = m[1];
  history.replaceState(null, "", location.pathname + location.search);
  hostKey = k;
  post("/api/host/check", {}, true).then(function () { store.set("ckc-host", k); showHost(); toast("Host mode is on for this phone."); },
    function (e) { if (isNetErr(e)) { store.set("ckc-host", k); showHost(); } else { hostKey = ""; toast("That host link didn’t work."); } });
}
function isHost() { return !!hostKey && !!store.get("ckc-host"); }
function showHost() { $("host").hidden = !isHost(); renderWall(); renderNotes(); renderGames(); }
function setNow(v) {
  v = Math.max(-1, Math.min(N, v));
  var before = S.now; S.now = v; renderNow();
  post("/api/host/now", { now: v }, true).then(function () { $("hostNote").textContent = "Moves the marker on every guest’s phone."; }, function (e) {
    if (e.status === 403) { S.now = before; renderNow(); toast("Host key not accepted."); return; }
    $("hostNote").textContent = "Couldn’t reach the server. The marker moved on this phone only.";
  });
}
$("next").addEventListener("click", function () { setNow(S.now + 1); });
$("prev").addEventListener("click", function () { setNow(S.now - 1); });
$("reset").addEventListener("click", function () { setNow(-1); });
$("hostOff").addEventListener("click", function () { store.del("ckc-host"); hostKey = ""; showHost(); toast("Host mode is off on this phone."); });
function hostAct(path, body) { return post(path, body, true).catch(function (e) { toast(e.status === 403 ? "Host key not accepted." : "Couldn’t reach the server."); }); }

/* ---------- carols ---------- */
var cbox = $("carols");
LYR.forEach(function (L) {
  var d = el("details", "carol"); d.id = "carol-" + L[0];
  d.appendChild(el("summary", null, PIECE[L[0]].t));
  var b = el("div", "body");
  L[1].forEach(function (s) { b.appendChild(el("p", s[1] ? "ref" : "", s[0])); });
  d.appendChild(b); cbox.appendChild(d);
});
function openCarol(k) { var d = $("carol-" + k); if (!d) return; d.open = true; d.scrollIntoView({ behavior: "auto", block: "start" }); }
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
function formMsg(id, msg, err) { var p = $(id); p.textContent = msg; p.classList.toggle("err", !!err); }
$("reqForm").addEventListener("submit", function (ev) {
  ev.preventDefault();
  var title = pick.value === "__other" ? $("reqOther").value.trim() : pick.value;
  var by = firstName($("reqName").value);
  if (!title) { formMsg("reqMsg", "Pick a carol first.", true); return; }
  rememberName(by);
  var body = { title: title.slice(0, 60), by: by };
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
    var v = el("button", "vote" + (mineVote ? "" : ""), "♥ " + r.votes); v.type = "button";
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
      var s = el("button", "link", r.sung ? "Not sung" : "Sung"); s.type = "button";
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
  var by = firstName($("noteName").value), t = $("noteText").value.trim();
  if (to.value === "") { formMsg("noteMsg", "Choose who the note is for.", true); return; }
  if (!t) { formMsg("noteMsg", "Write a few words first.", true); return; }
  if (!by) { formMsg("noteMsg", "Add your first name.", true); $("noteName").focus(); return; }
  rememberName(by); $("noteName").value = by;
  var body = { to: +to.value, by: by, text: t.slice(0, 280) }, pname = PERF[+to.value].name;
  var done = function (msg) { formMsg("noteMsg", msg); $("noteText").value = ""; $("noteCount").textContent = "0"; };
  post("/api/message", body).then(function () { done("Sent to " + pname + ". Thank you!"); }, function (e) {
    if (isNetErr(e)) { queue("/api/message", body); done("Saved on this phone. It will reach " + pname + " when you’re back online."); }
    else formMsg("noteMsg", e.message, true);
  });
});
var keepSel = -1, chips = [];
PERF.forEach(function (P, i) {
  var b = el("button"); b.type = "button"; b.setAttribute("aria-pressed", "false");
  b.addEventListener("click", function () { keepSel = keepSel === i ? -1 : i; renderNotes(); });
  $("keepChips").appendChild(b); chips.push(b);
});
function notesFor(i) { return S.messages.filter(function (m) { return m.to === i; }); }
function renderNotes() {
  chips.forEach(function (b, i) {
    var n = notesFor(i).length; b.textContent = PERF[i].name + " ";
    b.appendChild(el("span", "n", "(" + n + ")"));
    b.setAttribute("aria-pressed", keepSel === i ? "true" : "false");
  });
  $("keepView").hidden = keepSel < 0;
  if (keepSel < 0) return;
  var list = notesFor(keepSel), ul = $("keepList"); ul.textContent = "";
  $("keepEmpty").hidden = list.length > 0;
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
    ctx.fillStyle = "#5E5242"; ctx.font = "italic 34px " + serif; ctx.fillText("Player " + PERF[i].n + " · from the garden full of family", W / 2, 330);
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


/* ---------- games: play along with the tablets ---------- */
var cid = store.get("ckc-cid");
if (!cid || !/^[a-z0-9]{8,24}$/.test(cid)) { cid = Math.random().toString(36).slice(2, 10) + Date.now().toString(36); cid = cid.replace(/[^a-z0-9]/g, "").slice(0, 20); store.set("ckc-cid", cid); }
var myTeam = parseInt(store.get("ckc-team"), 10); if (!(myTeam >= 0 && myTeam < 4)) myTeam = -1;
var myAnswers = {}; // moment id -> choice, this page only
function teamLabel(i) { var t = S.teams; return t ? t.emoji[i] + " " + t.names[i] : ""; }
function pickTeam(i) {
  myTeam = myTeam === i ? -1 : i;
  if (myTeam >= 0) store.set("ckc-team", String(myTeam)); else store.del("ckc-team");
  var m = S.moment;
  if (m && m.open && myAnswers[m.id] != null) answer(myAnswers[m.id]); // move my guess to the new team
  renderGames();
}
function teamChips(box) {
  box.textContent = "";
  var t = S.teams; if (!t) return;
  for (var i = 0; i < t.n; i++) (function (i) {
    var b = el("button", null, teamLabel(i)); b.type = "button";
    b.setAttribute("aria-pressed", myTeam === i ? "true" : "false");
    b.addEventListener("click", function () { pickTeam(i); });
    box.appendChild(b);
  })(i);
}
function answer(choice) {
  var m = S.moment; if (!m || !m.open) return;
  myAnswers[m.id] = choice; renderGames();
  post("/api/answer", { moment: m.id, cid: cid, choice: choice, team: myTeam }).then(function () {
    formMsg("jiMsg", "Got it. You can change your answer until the host reveals it.");
  }, function (e) {
    if (e.status === 409) formMsg("jiMsg", e.message, true);
    else { delete myAnswers[m.id]; renderGames(); formMsg("jiMsg", "That didn’t send. Tap your answer again.", true); }
  });
}
var lastMomentId = null;
function renderGames() {
  var t = S.teams, m = S.moment;
  if (t && myTeam >= t.n) myTeam = -1;
  // play-along card
  var box = $("joinin");
  box.hidden = !m;
  if (m) {
    if (m.id !== lastMomentId) { lastMomentId = m.id; formMsg("jiMsg", ""); if (m.open && navigator.vibrate) try { navigator.vibrate([30, 60, 30]); } catch (e) {} }
    $("jiTitle").textContent = m.title + (m.open ? " · play along" : " · answer");
    $("jiPrompt").textContent = m.prompt;
    $("jiTeamWrap").hidden = !m.open || !t;
    $("jiTeamNote").textContent = myTeam >= 0 ? "Playing for " + teamLabel(myTeam) + ". Tap to switch:" : "Pick your team so your guesses count for it:";
    teamChips($("jiTeams"));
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
    if (m.open) {
      if (mine == null) formMsg("jiMsg", m.answered ? m.answered + (m.answered === 1 ? " phone has" : " phones have") + " answered." : "Tap your answer.");
    } else if (m.reveal != null && m.reveal >= 0) {
      var msg = mine == null ? "The answer was " + m.options[m.reveal] + "." : mine === m.reveal ? "You got it! 🎉" : "So close! It was " + m.options[m.reveal] + ".";
      if (t && m.teamAnswers) {
        var won = [];
        for (var i = 0; i < t.n; i++) if (m.teamAnswers[i] && m.teamCorrect[i] * 2 > m.teamAnswers[i]) won.push(teamLabel(i));
        if (won.length) msg += " Crowd point for " + won.join(", ") + ".";
      }
      formMsg("jiMsg", msg);
    } else formMsg("jiMsg", "Answers are closed.");
  }
  // scoreboard
  var sc = $("scores"); sc.textContent = "";
  if (t) {
    var order = []; for (var k = 0; k < t.n; k++) order.push(k);
    order.sort(function (a, b) { return t.score[b] - t.score[a] || a - b; });
    order.forEach(function (i) {
      var li = el("li", myTeam === i ? "mine" : "");
      li.appendChild(el("span", "em", t.emoji[i])); li.appendChild(el("span", null, t.names[i]));
      li.appendChild(el("span", "pts", String(t.score[i]))); sc.appendChild(li);
    });
    $("myTeam").textContent = myTeam >= 0 ? "Your team: " + teamLabel(myTeam) + ". Tap to switch." : "Pick your team:";
    teamChips($("teamChips"));
  } else $("myTeam").textContent = "Scores appear here once the games start.";
  // quest progress
  var q = S.quest; $("quest").hidden = !q;
  if (q) {
    $("questCount").textContent = q.found + " of " + q.total + " stars found in the garden" + (q.found >= q.total ? ". Every star found!" : ".");
    $("questStars").textContent = Array(q.found + 1).join("★") + Array(Math.max(0, q.total - q.found) + 1).join("☆");
    var ql = $("questLines"); ql.textContent = "";
    for (var j = 0; j < q.total; j++) ql.appendChild(q.lines[j] ? el("li", null, q.lines[j]) : el("li", "hidden-line", "Still hidden…"));
  }
  renderHostGames();
}

/* host phone: run a play-along question without the tablets */
var hgA = $("hgAnswer");
C.TUNES.forEach(function (tn, i) { hgA.appendChild(new Option(tn, String(i))); });
function hostOptions(answerTitle) {
  var pool = C.TUNES.filter(function (x) { return x !== answerTitle; }).sort(function () { return Math.random() - .5; }).slice(0, 3);
  var opts = pool.concat([answerTitle]).sort(function () { return Math.random() - .5; });
  return { options: opts, answer: opts.indexOf(answerTitle) };
}
$("hgAsk").addEventListener("click", function () {
  var q = hostOptions(C.TUNES[+hgA.value]);
  hostAct("/api/host/moment", { game: "tune", title: "Name That Tune", prompt: "Which carol is the pianist playing?", options: q.options, answer: q.answer })
    .then(function (r) { if (r) $("hgNote").textContent = "Question is open on every phone."; });
});
$("hgReveal").addEventListener("click", function () { hostAct("/api/host/moment/close", {}); });
$("hgClear").addEventListener("click", function () { hostAct("/api/host/moment/clear", {}); });
function renderHostGames() {
  if (!isHost()) return;
  var m = S.moment, note = $("hgNote");
  note.textContent = !m ? "No question open." : m.open ? m.answered + " phones have answered." : "Answer shown on phones.";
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

/* ---------- photos + thanks ---------- */
$("driveLink").href = C.DRIVE;
var nl = $("names"); PERF.forEach(function (P) { nl.appendChild(el("li", null, P.name)); });
$("bow").addEventListener("click", function () {
  var items = [].slice.call(nl.children); items.forEach(function (i) { i.classList.remove("glow"); });
  items.forEach(function (it, i) { setTimeout(function () { it.classList.add("glow"); }, i * 350); });
});

/* ---------- start ---------- */
renderNow(); renderClaps(); renderWall(); renderNotes(); renderGames(); showHost();
if (location.protocol === "file:") setConn(false); else connect();
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
}
})();
