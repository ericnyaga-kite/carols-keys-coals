/* Carols, Keys & Coals: shared tag input for the recital games.
 *
 * One place that turns every kind of "tap" into the same call:
 *   CKC.onTag(function (tag) { ... })   tag = {id, rssi, source}
 *
 * Sources, in the order they are tried:
 *   uhf  JasTap UHF bridge app (Android WebView). The app injects
 *        window.JasTapUHF and calls window.onUHFTagScanned(epc, rssi).
 *   nfc  Same app, phone-style NFC tap: it calls window.onNFCScan(value).
 *   key  A USB/Bluetooth reader that types the tag id and presses Enter.
 *   tap  On-screen buttons (every game has them, so nothing depends on
 *        the reader working on the night).
 *   sim  Add ?sim=1 to any page for a row of pretend stickers (testing).
 *
 * Stickers are remembered per tablet in localStorage under "ckc-tags":
 *   { "<id>": {kind: "station"|"team"|..., slot: 3, label: "Station 3"} }
 */
(function () {
  'use strict';
  var CKC = window.CKC = window.CKC || {};
  var listeners = [], signalFns = [];
  CKC.onSignal = function (fn) { signalFns.push(fn); };
  var STORE = 'ckc-tags', CFG = 'ckc-cfg';

  function load(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  CKC.cfg = Object.assign({ minRssi: -45, sound: true }, load(CFG, {}));
  CKC.saveCfg = function () { save(CFG, CKC.cfg); };

  /* ---------- sticker registry ---------- */
  CKC.tags = load(STORE, {});
  CKC.saveTags = function () { save(STORE, CKC.tags); };
  CKC.tagInfo = function (id) { return CKC.tags[id] || null; };
  CKC.setTag = function (id, info) {
    // one sticker = one meaning; also free the slot from any older sticker
    Object.keys(CKC.tags).forEach(function (k) {
      var t = CKC.tags[k];
      if (t.kind === info.kind && t.slot === info.slot) delete CKC.tags[k];
    });
    CKC.tags[id] = info; CKC.saveTags();
  };
  CKC.findTag = function (kind, slot) {
    for (var k in CKC.tags) if (CKC.tags[k].kind === kind && CKC.tags[k].slot === slot) return k;
    return null;
  };
  CKC.clearKind = function (kind) {
    Object.keys(CKC.tags).forEach(function (k) { if (CKC.tags[k].kind === kind) delete CKC.tags[k]; });
    CKC.saveTags();
  };

  /* ---------- one entry point ---------- */
  CKC.onTag = function (fn) { listeners.push(fn); };
  CKC.emit = function (id, rssi, source) {
    id = String(id || '').trim().toUpperCase();
    if (!id) return;
    // every UHF read, near or far, for games that use signal strength
    if (source === 'uhf') signalFns.forEach(function (fn) { try { fn(id, rssi); } catch (e) {} });
    // Far-away UHF reads are ignored, so a bag of stickers near the
    // tablet does not set things off. Taps and NFC are always "close".
    var floor = CKC.cfg.minRssi + (CKC.floorOffset || 0);
    if (source === 'uhf' && typeof rssi === 'number' && rssi < floor) {
      CKC._lastFar = { id: id, rssi: rssi, at: Date.now() };
      if (CKC.onFar) CKC.onFar(id, rssi);
      return;
    }
    if (CKC.enrolling) { CKC.enrolling(id); return; }
    var tag = { id: id, rssi: rssi, source: source, info: CKC.tagInfo(id) };
    CKC.lastTag = tag;
    listeners.slice().forEach(function (fn) { try { fn(tag); } catch (e) { console.error(e); } });
  };

  /* ---------- JasTap UHF bridge ---------- */
  CKC.hasBridge = !!window.JasTapUHF;
  window.onUHFTagScanned = function (epc, rssi) { CKC.emit(epc, rssi, 'uhf'); };
  window.onNFCScan = function (v) { CKC.emit(v, null, 'nfc'); };
  window.onUHFEvent = function (ev, data) { if (CKC.onBridgeEvent) CKC.onBridgeEvent(ev, data); };

  CKC.bridge = {
    // The app's default dedupe window is 5 minutes (made for check-in gates).
    // Games want the same sticker back within a second or two.
    start: function (dedupeSec) {
      if (!CKC.hasBridge) return;
      try {
        JasTapUHF.setDedupeWindow(dedupeSec || 2);
        JasTapUHF.clearDedupeCache();
        JasTapUHF.setBeep(!!CKC.cfg.sound);
        JasTapUHF.connect();
        setTimeout(function () { try { JasTapUHF.setGateMode(true); JasTapUHF.startScan(); } catch (e) {} }, 1500);
      } catch (e) {}
    },
    dedupe: function (sec) { try { JasTapUHF.setDedupeWindow(sec); } catch (e) {} },
    reset: function () { try { JasTapUHF.clearDedupeCache(); } catch (e) {} },
    pause: function () { try { JasTapUHF.stopScan(); } catch (e) {} },
    resume: function () { try { JasTapUHF.startScan(); } catch (e) {} },
    status: function () { try { return JSON.parse(JasTapUHF.getStatus()); } catch (e) { return null; } }
  };

  /* ---------- keyboard-wedge readers ---------- */
  var buf = '', bufAt = 0;
  document.addEventListener('keydown', function (e) {
    var el = e.target;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return;
    var now = Date.now();
    if (now - bufAt > 300) buf = '';
    bufAt = now;
    if (e.key === 'Enter') { if (buf.length >= 4) CKC.emit(buf, null, 'key'); buf = ''; return; }
    if (e.key && e.key.length === 1 && /[0-9a-zA-Z]/.test(e.key)) buf += e.key;
  });

  /* ---------- status pill ---------- */
  CKC.statusPill = function (el) {
    if (!el) return;
    function paint() {
      var s = CKC.hasBridge ? CKC.bridge.status() : null, cls = 'off', txt;
      if (!CKC.hasBridge) { txt = 'Tap mode (no reader)'; }
      else if (s && s.connected && s.scanning) { cls = 'on'; txt = 'Reader on'; }
      else if (s && s.connected) { cls = 'warn'; txt = 'Reader paused'; CKC.bridge.resume(); }
      else { cls = 'warn'; txt = 'Reader starting'; }
      el.className = 'pill ' + cls; el.textContent = txt;
    }
    paint(); setInterval(paint, 3000);
  };

  /* ---------- sounds (no files needed) ---------- */
  var ac;
  CKC.beep = function (freq, ms, type) {
    if (!CKC.cfg.sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.value = freq || 880;
      g.gain.setValueAtTime(0.0001, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.25, ac.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + (ms || 150) / 1000);
      o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + (ms || 150) / 1000 + 0.05);
    } catch (e) {}
  };
  CKC.cheer = function () { [523, 659, 784, 1047].forEach(function (f, i) { setTimeout(function () { CKC.beep(f, 180, 'triangle'); }, i * 110); }); };
  CKC.buzz = function () { CKC.beep(160, 350, 'square'); };
  CKC.audio = function () { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) {} return ac; };

  /* ---------- pretend stickers for testing: ?sim=1 ---------- */
  CKC.simIds = ['E2800001', 'E2800002', 'E2800003', 'E2800004', 'E2800005', 'E2800006', 'E2800007', 'E2800008'];
  document.addEventListener('DOMContentLoaded', function () {
    if (!/[?&]sim=1/.test(location.search)) return;
    var bar = document.createElement('div'); bar.className = 'simbar';
    bar.innerHTML = '<b>Pretend stickers</b> ';
    CKC.simIds.forEach(function (id, i) {
      var b = document.createElement('button'); b.textContent = '#' + (i + 1);
      b.title = id; b.onclick = function () { CKC.emit(id, -32, 'uhf'); };
      bar.appendChild(b);
    });
    var far = document.createElement('button'); far.textContent = 'far #1';
    far.onclick = function () { CKC.emit(CKC.simIds[0], -62, 'uhf'); };
    bar.appendChild(far);
    document.body.appendChild(bar);
  });

  /* ---------- sticker setup list ----------
   * CKC.enrolList(el, 'station', [{slot:1,label:'Star 1 🔔'}, ...], onChange)
   * Shows one row per slot. "Set" waits for the next sticker; "Scan all in
   * order" walks down the list so you can just tap stickers one by one. */
  CKC.enrolList = function (el, kind, slots, onChange) {
    var waiting = null, chain = false, taken = {};
    function stop() { waiting = null; chain = false; taken = {}; CKC.enrolling = null; paint(); }
    function wait(i) {
      waiting = i;
      CKC.enrolling = function (id) {
        // A sticker still near the reader gets read again after the dedupe
        // window; don't let it walk down the list into the next slot.
        if (taken[id]) return;
        taken[id] = 1;
        var s = slots[waiting];
        CKC.setTag(id, { kind: kind, slot: s.slot, label: s.label });
        CKC.beep(1175, 120);
        if (onChange) onChange();
        if (chain && waiting + 1 < slots.length) { wait(waiting + 1); } else stop();
      };
      paint();
    }
    function paint() {
      var h = '<div class="row mb">' +
        '<button class="btn alt" data-a="all">Scan all in order</button>' +
        (waiting !== null ? '<button class="btn red" data-a="stop">Stop</button>' : '') +
        '<button class="btn alt" data-a="clear">Forget these</button></div>';
      slots.forEach(function (s, i) {
        var id = CKC.findTag(kind, s.slot);
        h += '<div class="slot ' + (waiting === i ? 'wait' : id ? 'ok' : '') + '">' +
          '<span class="nm">' + CKC.esc(s.label) + '</span>' +
          '<span class="st">' + (waiting === i ? 'Hold the sticker near the tablet…' : id ? 'set · …' + CKC.esc(id.slice(-6)) : 'not set') + '</span>' +
          '<button class="btn alt small" data-i="' + i + '">Set</button></div>';
      });
      el.innerHTML = h;
    }
    el.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.a === 'all') { chain = true; wait(0); }
      else if (b.dataset.a === 'stop') stop();
      else if (b.dataset.a === 'clear') { CKC.clearKind(kind); stop(); if (onChange) onChange(); }
      else if (b.dataset.i) { chain = false; wait(+b.dataset.i); }
    };
    paint();
    return { stop: stop, paint: paint, setSlots: function (s) { slots = s; stop(); } };
  };

  /* ---------- live link to guests' phones (optional) ----------
   * /live.js (from the recital app) defines window.CKCLive when the games are
   * served by the recital server. Opened any other way, it is missing and
   * every CKC.live(...) call quietly does nothing, so the games still work. */
  CKC.live = function (fn) { if (!window.CKCLive) return; try { fn(window.CKCLive); } catch (e) { console.warn(e); } };

  /* ---------- small helpers ---------- */
  CKC.$ = function (id) { return document.getElementById(id); };
  CKC.esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  CKC.shuffle = function (a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  CKC.load = load; CKC.save = save;

  /* keep the games on the tablet: the recital app's offline cache also holds every game page,
     so a tablet can reopen them when the Wi-Fi or the server is down */
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    try { navigator.serviceWorker.register('/sw.js').catch(function () {}); } catch (e) {}
  }
})();
