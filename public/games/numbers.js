/* Sticker number map shared by the zone tablets: tag id -> printed number.
 * Kept on each tablet (localStorage "ckc-numbers") and on the recital server
 * (CKCLive.tags), so numbering the roll once on one tablet is enough. */
(function () {
  'use strict';
  var N = window.CKCNumbers = {};
  N.map = CKC.load('ckc-numbers', {});
  N.gone = CKC.load('ckc-numbers-gone', {}); // ids forgotten here (Redo) that the server may still hold
  N.save = function () { CKC.save('ckc-numbers', N.map); CKC.save('ckc-numbers-gone', N.gone); };
  N.forget = function (id) { delete N.map[id]; N.gone[id] = 1; N.save(); N.sync(); };
  N.of = function (id) { return N.map[id] || null; };
  N.idOf = function (n) { for (var k in N.map) if (N.map[k] === n) return k; return null; };
  N.set = function (id, n) { var old = N.idOf(n); if (old && old !== id) { delete N.map[old]; N.gone[old] = 1; } delete N.gone[id]; N.map[id] = n; N.save(); };
  N.canShare = function () { return !!(window.CKCLive && window.CKCLive.tags); };
  // send ours, take the server's (server wins for ids it knows)
  N.sync = function (cb) {
    if (!N.canShare()) { if (cb) cb(false); return; }
    var out = Object.assign({}, N.map); Object.keys(N.gone).forEach(function (k) { if (!(k in N.map)) out[k] = 0; }); // 0 = forget
    window.CKCLive.tags(out).then(function (j) {
      if (j && j.tags) {
        Object.keys(j.tags).forEach(function (k) { if (!N.gone[k]) N.map[k] = j.tags[k] | 0; });
        Object.keys(N.gone).forEach(function (k) { if (!(k in j.tags)) delete N.gone[k]; });
        N.save(); if (cb) cb(true);
      }
      else if (cb) cb(false);
    });
  };
})();
