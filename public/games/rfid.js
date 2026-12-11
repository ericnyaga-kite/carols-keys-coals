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
    // the hosts switched stickers and cards off: every game runs on its on-screen buttons and typed numbers
    if (CKC.acts && CKC.acts.stickers === false) return;
    // every UHF read, near or far, for games that use signal strength
    if (source === 'uhf') signalFns.forEach(function (fn) { try { fn(id, rssi); } catch (e) {} });
    // numbering a sticker or card: every read goes to the deliberate capture, near or far
    if (capturing) { capturing(id, rssi, source); return; }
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
      if (CKC.acts && CKC.acts.stickers === false) { txt = 'Buttons only'; }
      else if (!CKC.hasBridge) { txt = 'Tap mode (no reader)'; }
      else if (s && s.connected && s.scanning) { cls = 'on'; txt = 'Reader on'; }
      else if (s && s.connected) { cls = 'warn'; txt = 'Reader paused'; CKC.bridge.resume(); }
      else { cls = 'warn'; txt = 'Reader starting'; }
      el.className = 'pill ' + cls; el.textContent = txt;
    }
    paint(); setInterval(paint, 3000); actFns.push(paint);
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

  /* ---------- deliberate capture: number exactly one sticker ----------
   * CKC.capture(cb) turns the reader down, listens for about a second, then calls
   * cb({ok:true, id, rssi}) only if one sticker clearly stands out by signal, or
   * cb({ok:false, why:"none"|"far"|"many"|"busy"}) and assigns nothing. Power is put back after.
   * A typed (keyboard) reader or NFC tap is one deliberate read, so it is taken at once.
   * Tunable per tablet in CKC.cfg: enrolPower (dBm), enrolFloor (dBm), enrolMargin (dB). */
  var capturing = null;
  CKC.enrolCfg = function () {
    return { power: CKC.cfg.enrolPower || 20, floor: CKC.cfg.enrolFloor != null ? CKC.cfg.enrolFloor : -42, margin: CKC.cfg.enrolMargin || 8, ms: 1000 };
  };
  CKC.isCapturing = function () { return !!capturing; };
  CKC.capture = function (cb) {
    if (capturing) { cb({ ok: false, why: 'busy' }); return; }
    var c = CKC.enrolCfg(), reads = {}, prev = null, done = false, settle = CKC.hasBridge ? 300 : 0, listening = !settle, timer;
    if (settle) setTimeout(function () { listening = true; }, settle);
    if (CKC.hasBridge) {
      var st = CKC.bridge.status(); prev = st && st.power ? st.power : 30;
      try { JasTapUHF.setPower(c.power); JasTapUHF.clearDedupeCache(); JasTapUHF.startScan(); } catch (e) {}
    }
    function finish(res) {
      if (done) return; done = true; capturing = null; clearTimeout(timer);
      if (CKC.hasBridge && prev) { try { JasTapUHF.setPower(prev); JasTapUHF.clearDedupeCache(); } catch (e) {} }
      res.cfg = c; cb(res);
    }
    capturing = function (id, rssi, source) {
      if (source !== 'uhf' || typeof rssi !== 'number') { finish({ ok: true, id: id, source: source }); return; }
      if (!listening) return; // reads from before the power came down
      var r = reads[id] || (reads[id] = { id: id, best: -999, n: 0 });
      r.n++; if (rssi > r.best) r.best = rssi;
    };
    timer = setTimeout(function () {
      var list = Object.keys(reads).map(function (k) { return reads[k]; }).sort(function (a, b) { return b.best - a.best; });
      if (!list.length) return finish({ ok: false, why: 'none' });
      var top = list[0], second = list[1];
      if (top.best < c.floor) return finish({ ok: false, why: 'far', rssi: top.best });
      if (second && top.best - second.best < c.margin) return finish({ ok: false, why: 'many', count: list.length, rssi: top.best, next: second.best });
      finish({ ok: true, id: top.id, rssi: top.best, source: 'uhf', others: list.length - 1 });
    }, settle + c.ms);
  };
  CKC.captureMsg = function (r) {
    return r.why === 'many' ? 'More than one sticker is close: move the others away, then press again.'
      : r.why === 'far' ? 'Too far away. Hold it right against the reader, then press again.'
      : r.why === 'none' ? 'Nothing read. Hold the sticker flat against the reader, then press again.'
      : r.why === 'busy' ? 'Still reading the last one…' : '';
  };

  /* ---------- sticker setup list ----------
   * CKC.enrolList(el, 'station', [{slot:1,label:'Star 1 🔔'}, ...], onChange)
   * Shows one row per slot. "Set" waits for the next sticker; "Scan all in
   * order" walks down the list so you can just tap stickers one by one. */
  CKC.enrolList = function (el, kind, slots, onChange) {
    // one row per slot; "Read" listens for one sticker, deliberately, and never moves on by itself
    var reading = null, msg = {};
    function stop() { reading = null; paint(); }
    function read(i) {
      if (reading !== null) return;
      reading = i; delete msg[i]; paint();
      CKC.capture(function (r) {
        var s = slots[i];
        if (r.ok) {
          var had = CKC.tagInfo(r.id);
          CKC.setTag(r.id, { kind: kind, slot: s.slot, label: s.label });
          CKC.beep(1175, 120);
          msg[i] = { ok: true, t: had && (had.kind !== kind || had.slot !== s.slot) ? 'Set (it was ' + had.label + ' before)' : 'Set' };
          if (onChange) onChange();
        } else { CKC.beep(330, 200); msg[i] = { ok: false, t: CKC.captureMsg(r) }; }
        reading = null; paint();
      });
    }
    function paint() {
      var h = '<p class="hint">Press Read on a row, then hold that one card or sticker against the reader. Keep the others away.</p>' +
        '<div class="row mb"><button class="btn alt" data-a="clear">Forget these</button></div>';
      slots.forEach(function (s, i) {
        var id = CKC.findTag(kind, s.slot), m = msg[i];
        h += '<div class="slot ' + (reading === i ? 'wait' : m && !m.ok ? 'bad' : id ? 'ok' : '') + '">' +
          '<span class="nm">' + CKC.esc(s.label) + '</span>' +
          '<span class="st">' + (reading === i ? 'Reading… hold it still' : m ? CKC.esc(m.t) + (m.ok && id ? ' · …' + CKC.esc(id.slice(-6)) : '') : id ? 'set · …' + CKC.esc(id.slice(-6)) : 'not set') + '</span>' +
          '<button class="btn alt small" data-i="' + i + '"' + (reading !== null ? ' disabled' : '') + '>' + (id ? 'Redo' : 'Read') + '</button></div>';
      });
      el.innerHTML = h;
    }
    el.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.a === 'clear') { CKC.clearKind(kind); msg = {}; stop(); if (onChange) onChange(); }
      else if (b.dataset.i) read(+b.dataset.i);
    };
    paint();
    return { stop: stop, paint: paint, setSlots: function (s) { slots = s; msg = {}; stop(); } };
  };

  /* ---------- live link to guests' phones (optional) ----------
   * /live.js (from the recital app) defines window.CKCLive when the games are
   * served by the recital server. Opened any other way, it is missing and
   * every CKC.live(...) call quietly does nothing, so the games still work. */
  CKC.live = function (fn) { if (!window.CKCLive) return; try { fn(window.CKCLive); } catch (e) { console.warn(e); } };

  /* ---------- host switches (Host tab on the host phone) ----------
   * acts = {stickers, quest, tune, charades, cheer, zones}, all true unless the hosts switch one off.
   * Body classes: "nofid" when stickers are off, "off-<activity>" per switched-off activity; style.css hides
   * [data-rfid] / shows [data-nofid] and hides [data-act~=...] to match. A page whose own activity
   * (<body data-act="...">) is off shows a notice with a way back to the games menu.
   * The last switches seen are kept on the tablet, so a reload with no Wi-Fi still follows them. */
  var ACTS = ['stickers', 'quest', 'tune', 'charades', 'cheer', 'zones', 'spirit'], actFns = [];
  var NAMES = { stickers: 'Stickers and cards', quest: 'Garden Carol Quest', tune: 'Name That Tune', charades: 'Christmas Charades', cheer: 'Room Cheer', zones: 'The sticker zones' };
  CKC.acts = Object.assign({ stickers: true, quest: true, tune: true, charades: true, cheer: true, zones: true, spirit: true }, load('ckc-acts', {}));
  CKC.onActs = function (fn) { actFns.push(fn); try { fn(CKC.acts); } catch (e) {} };
  function applyActs() {
    var b = document.body; if (!b) return;
    b.classList.toggle('nofid', !CKC.acts.stickers);
    ACTS.forEach(function (k) { b.classList.toggle('off-' + k, !CKC.acts[k]); });
    var mine = b.getAttribute('data-act'), off = mine && !CKC.acts[mine], box = document.getElementById('actoff');
    if (off && !box) {
      box = document.createElement('div'); box.id = 'actoff'; box.setAttribute('role', 'alert');
      box.innerHTML = '<div class="huge">🎄</div><div class="big"></div><p class="sub">The hosts can switch it back on from the Host tab.</p><a class="btn" href="index.html">Back to the games</a>';
      b.appendChild(box);
    }
    if (box) { box.hidden = !off; if (off) box.querySelector('.big').textContent = NAMES[mine] + (mine === 'zones' || mine === 'stickers' ? ' are' : ' is') + ' switched off for now'; }
    actFns.forEach(function (fn) { try { fn(CKC.acts); } catch (e) {} });
  }
  CKC.setActs = function (a) {
    if (!a || typeof a !== 'object') return;
    var changed = false;
    ACTS.forEach(function (k) { if (typeof a[k] === 'boolean' && a[k] !== CKC.acts[k]) { CKC.acts[k] = a[k]; changed = true; } });
    if (changed) { save('ckc-acts', CKC.acts); applyActs(); }
  };
  if (document.body) applyActs(); else document.addEventListener('DOMContentLoaded', applyActs);
  CKC.live(function (L) { L.onState(function (st) { if (st && st.acts) CKC.setActs(st.acts); }); });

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
