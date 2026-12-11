/* Sticker number map shared by the zone tablets: tag id -> printed number.
 * Kept on each tablet (localStorage "ckc-numbers") and on the recital server
 * (CKCLive.tags), so numbering the roll once on one tablet is enough. */
(function () {
  'use strict';
  var N = window.CKCNumbers = {};
  N.map = CKC.load('ckc-numbers', {});
  N.save = function () { CKC.save('ckc-numbers', N.map); };
  N.of = function (id) { return N.map[id] || null; };
  N.idOf = function (n) { for (var k in N.map) if (N.map[k] === n) return k; return null; };
  N.set = function (id, n) { var old = N.idOf(n); if (old) delete N.map[old]; N.map[id] = n; N.save(); };
  N.canShare = function () { return !!(window.CKCLive && window.CKCLive.tags); };
  // send ours, take the server's (server wins for ids it knows)
  N.sync = function (cb) {
    if (!N.canShare()) { if (cb) cb(false); return; }
    window.CKCLive.tags(N.map).then(function (j) {
      if (j && j.tags) { Object.keys(j.tags).forEach(function (k) { N.map[k] = j.tags[k] | 0; }); N.save(); if (cb) cb(true); }
      else if (cb) cb(false);
    });
  };
})();
