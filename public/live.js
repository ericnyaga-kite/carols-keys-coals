/* Carols, Keys & Coals: live link for the tablet games (and anything else on this site).
 *
 * Include on a game page served from the same address as the recital app:
 *   <script src="/live.js"></script>
 * The tablet must have opened the host link (/#host=KEY) once, or the page can be opened with #host=KEY.
 *
 *   CKCLive.onState(fn)                  fn({now, cheers, teams, moment, quest, tree, spark}) on every change
 *   CKCLive.clap(player, n)              sticker cheers; added to the ONE shared room total (player is ignored:
 *                                        nothing on the site counts cheers per player)
 *   CKCLive.station(team, n)             a sticker scanned at a station: lights the tree and gives team 0..3 a point
 *   CKCLive.zone(zone, n)                a zone tablet read sticker/card n (zone "piano"|"garden"|"coals");
 *                                        resolves to {k, nick, team}: k = that number's visit count in that zone.
 *                                        The paired phone gets a "zone" event and shows its reveal.
 *   CKCLive.tags(set)                    share the sticker-roll map {EPC: n}; resolves to {tags} (the whole map).
 *                                        CKCLive.tags() just fetches it.
 *   CKCLive.onZone(fn)                   fn({n, zone, k}) whenever any tablet records a zone scan
 *   CKCLive.teams({names, n, score})     push team names, count (2..4) and/or full scores
 *   CKCLive.addPoints(team, points)      +/- points for team 0..3 (e.g. a sticker buzz answered right)
 *   CKCLive.ask({game, title, prompt, options, answer})   open a question on every phone; resolves to its id
 *        game: "tune" | "charades" | "quest" | "poll";  answer: index into options (kept off the phones)
 *   CKCLive.close({answer, award})       reveal; teams whose phones were mostly right get +1 (award:false to skip)
 *   CKCLive.clear()                      take the question card off the phones
 *   CKCLive.quest({found, total, lines}) quest progress on phones;  CKCLive.quest(null) to hide it
 *   CKCLive.options(answerText, pool, k) helper: answer plus k-1 random decoys from pool, shuffled -> {options, answer}
 *   CKCLive.online                       true while connected
 *
 * Everything is fire-and-forget: if the Wi-Fi drops, calls are queued and sent when it is back,
 * so a game never waits on the network.
 */
(function () {
  "use strict";
  var KEY = "ckc-host";
  var m = location.hash.match(/(?:^#|&)host=([A-Za-z0-9_-]{4,64})/);
  if (m) { try { localStorage.setItem(KEY, m[1]); } catch (e) {} }
  function hostKey() { try { return localStorage.getItem(KEY) || ""; } catch (e) { return ""; } }

  var listeners = [], state = null, queue = [], busy = false;
  var L = window.CKCLive = { online: false };

  function send() {
    if (busy || !queue.length) return;
    busy = true;
    var job = queue[0];
    fetch(job.path, { method: "POST", headers: { "Content-Type": "application/json", "X-Host-Key": hostKey() }, body: JSON.stringify(job.body), credentials: "same-origin" })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          busy = false;
          if (r.status >= 500 || r.status === 429) { setTimeout(send, 3000); return; }
          queue.shift();
          if (job.done) job.done(r.ok ? j : null);
          if (r.status === 403) console.warn("CKCLive: host key not accepted. Open the host link on this tablet once.");
          send();
        });
      }, function () { busy = false; setTimeout(send, 3000); });
  }
  function call(path, body) {
    return new Promise(function (resolve) { if (queue.length < 200) queue.push({ path: path, body: body || {}, done: resolve }); else resolve(null); send(); });
  }

  L.onState = function (fn) { listeners.push(fn); if (state) fn(state); };
  L.clap = function (player, n) { return call("/api/host/clap", { player: player, n: n || 1 }); };
  L.station = function (team, n) { return call("/api/host/station", { team: team, n: n || 1 }); };
  L.zone = function (zone, n) { return call("/api/host/zone", { zone: zone, n: n }); };
  L.tags = function (set) { return call("/api/host/tags", { set: set || {} }); };
  var zoneFns = [];
  L.onZone = function (fn) { zoneFns.push(fn); };
  L.teams = function (t) { return call("/api/host/teams", t); };
  L.addPoints = function (team, points) { return call("/api/host/teams", { add: { team: team, points: points == null ? 1 : points } }); };
  L.ask = function (q) { return call("/api/host/moment", q).then(function (j) { return j && j.id; }); };
  L.close = function (o) { return call("/api/host/moment/close", o || {}); };
  L.clear = function () { return call("/api/host/moment/clear", {}); };
  L.quest = function (q) { return call("/api/host/quest", q ? q : { clear: true }); };
  L.options = function (answer, pool, k) {
    k = k || 4;
    var decoys = pool.filter(function (p) { return p !== answer; }).sort(function () { return Math.random() - 0.5; }).slice(0, k - 1);
    var opts = decoys.concat([answer]).sort(function () { return Math.random() - 0.5; });
    return { options: opts, answer: opts.indexOf(answer) };
  };

  function emit() { listeners.forEach(function (fn) { try { fn(state); } catch (e) {} }); }
  function merge(d) { state = Object.assign({}, state || {}, d); emit(); }
  function connect() {
    if (!window.EventSource) return;
    var es = new EventSource("/api/events");
    ["state", "reset"].forEach(function (t) { es.addEventListener(t, function (e) { try { state = JSON.parse(e.data); emit(); } catch (x) {} }); });
    ["now", "cheers", "requests", "messages", "game", "hang"].forEach(function (t) { es.addEventListener(t, function (e) { try { merge(JSON.parse(e.data)); } catch (x) {} }); });
    es.addEventListener("zone", function (e) {
      try { var d = JSON.parse(e.data); merge(d); zoneFns.forEach(function (fn) { try { fn({ n: d.n, zone: d.zone, k: d.k }); } catch (x) {} }); } catch (x) {}
    });
    es.onopen = function () { L.online = true; send(); };
    es.onerror = function () { L.online = false; };
  }
  connect();
})();
