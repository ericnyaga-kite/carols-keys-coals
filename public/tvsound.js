/* The TV's soundscape (ckc-v35). Everything is synthesised here with Web Audio: no audio files, no network.
 *  - event chimes: a phone joins, a light comes on, a bauble hangs, a cheer, Share the cheer, a spark milestone,
 *    the star draw, and a gentle fanfare when the recital starts or the host picks a carol;
 *  - a sleigh-bell / music-box flourish when the TV changes screen;
 *  - quiet background carols (public-domain tunes, played as a music box), a different carol per screen,
 *    only during arrival and the BBQ (before 2:45 PM) and after the sing-along. From 2:45, through the recital
 *    and the sing-along, live piano and voices rule: the music fades right out, and during a performance the
 *    event chimes are silent too.
 * All sound goes through one master gain (host volume, Mute) and a limiter, so nothing can clip or get loud.
 *   CKCSound.set({vol, mute, music})   host settings
 *   CKCSound.mode(kind)                C.stage(...).kind: decides music and chimes
 *   CKCSound.play(name)                join | light | bauble | cheer | share | milestone | star | fanfare | transition | sleigh
 *   CKCSound.screen(name)              the TV changed screen: flourish, and a different carol
 *   CKCSound.unlock()                  call from a tap; the pill asks for one
 *   CKCSound.state()                   for checks: {running, music, chimes, vol, mute, log} */
(function () {
  var AC = window.AudioContext || window.webkitAudioContext;
  var ac = null, master = null, limiter = null, fxBus = null, musicBus = null;
  var cfg = { vol: 50, mute: false, music: true }, kind = "before", log = [], last = {}, lastHeard = 0;
  var MAX_MASTER = 0.5; // volume 100 = 0.5 before the limiter: quiet by design
  function now() { return ac ? ac.currentTime : 0; }
  function ensure() {
    if (!AC) return null;
    if (!ac) {
      try { ac = new AC(); } catch (e) { return null; }
      limiter = ac.createDynamicsCompressor();
      limiter.threshold.value = -10; limiter.knee.value = 6; limiter.ratio.value = 12; limiter.attack.value = 0.003; limiter.release.value = 0.25;
      master = ac.createGain(); master.gain.value = 0;
      fxBus = ac.createGain(); musicBus = ac.createGain(); musicBus.gain.value = 0;
      fxBus.connect(master); musicBus.connect(master); master.connect(limiter); limiter.connect(ac.destination);
      ac.onstatechange = function () { applyGains(); pill(); };
      applyGains();
    }
    return ac;
  }
  function running() { return !!ac && ac.state === "running"; }
  function chimesOn() { return kind !== "play"; } // never over a performance
  function musicOn() { return cfg.music && (kind === "before" || kind === "bbq" || kind === "end" || kind === "glow" || kind === "after"); }
  function ramp(param, v, secs) { var t = now(); try { param.cancelScheduledValues(t); param.setValueAtTime(param.value, t); param.linearRampToValueAtTime(v, t + secs); } catch (e) { param.value = v; } }
  function applyGains() {
    if (!ac) return;
    ramp(master.gain, cfg.mute ? 0 : (cfg.vol / 100) * MAX_MASTER, 0.4);
    ramp(fxBus.gain, chimesOn() ? 1 : 0, 0.6);
    ramp(musicBus.gain, musicOn() ? 0.55 : 0, musicOn() ? 4 : 2.5); // fades in slowly, out a little faster
    if (musicOn()) startMusic(); else stopMusicSoon();
  }
  /* ---------- voices ---------- */
  function tone(f, t, dur, peak, type, dest) {
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = type || "sine"; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || fxBus); o.start(t); o.stop(t + dur + 0.05);
  }
  function bell(f, t, peak, dest) { // a soft bell: a few inharmonic partials
    tone(f, t, 1.4, peak, "sine", dest); tone(f * 2.76, t, 0.6, peak * 0.35, "sine", dest); tone(f * 5.4, t, 0.25, peak * 0.12, "sine", dest);
  }
  function box(f, t, peak, dest) { // a music-box pluck
    tone(f, t, 0.9, peak, "sine", dest); tone(f * 2, t, 0.35, peak * 0.3, "sine", dest); tone(f * 3, t, 0.15, peak * 0.12, "triangle", dest);
  }
  var noiseBuf = null;
  function jingle(t, peak) { // one sleigh bell: a short bright burst of filtered noise
    if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.25, ac.sampleRate); var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); }
    var s = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; bp.type = "bandpass"; bp.frequency.value = 6500 + Math.random() * 2500; bp.Q.value = 6; g.gain.value = peak;
    s.connect(bp); bp.connect(g); g.connect(fxBus); s.start(t); s.stop(t + 0.25);
  }
  var N = { C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, A4: 440, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880, B5: 987.77, C6: 1046.5, D6: 1174.66, E6: 1318.51, G6: 1567.98 };
  var SOUNDS = {
    join: function (t) { bell(N.C6, t, 0.16); bell(N.G6, t + 0.12, 0.08); },
    light: function (t) { tone(N.E6 * 2, t, 0.35, 0.05); },
    bauble: function (t) { [N.E6, N.B5 * 2, N.E6 * 2].forEach(function (f, k) { tone(f, t + k * 0.05, 1.1, 0.12 / (k + 1)); }); },
    cheer: function (t) { tone(N.G6 * 2, t, 0.18, 0.04); tone(N.E6 * 2, t + 0.05, 0.16, 0.03); },
    share: function (t) { [N.C5, N.E5, N.G5, N.C6, N.E6].forEach(function (f, k) { tone(f, t + k * 0.09, 0.9, 0.07, "triangle"); tone(f * 2, t + k * 0.09, 0.4, 0.02); }); },
    milestone: function (t) { [N.G5, N.C6, N.E6, N.G6].forEach(function (f, k) { box(f, t + k * 0.11, 0.1); }); },
    star: function (t) { SOUNDS.bauble(t); },
    fanfare: function (t) { [[N.C5, 0], [N.E5, 0.16], [N.G5, 0.32], [N.C6, 0.52]].forEach(function (p) { tone(p[0], t + p[1], 0.9, 0.09, "triangle"); tone(p[0] * 2, t + p[1], 0.5, 0.025); }); },
    transition: function (t) { for (var k = 0; k < 6; k++) jingle(t + k * 0.07 + Math.random() * 0.02, 0.05 * (1 - k / 8)); box(N.G6, t + 0.05, 0.05); box(N.E6, t + 0.2, 0.04); },
    sleigh: function (t) { for (var k = 0; k < 18; k++) jingle(t + k * 0.11 + Math.random() * 0.03, 0.06); }
  };
  var GAP = { cheer: 1.2, light: 0.4, join: 0.6, transition: 3, share: 1.5 }; // rate limits, seconds: 60 cheers are not 60 sounds
  function play(name) {
    var a = ensure(); if (!a || !SOUNDS[name]) return false;
    var t = a.currentTime, g = GAP[name] || 0.25;
    if (last[name] && t - last[name] < g) return false;
    last[name] = t;
    var heard = running() && !cfg.mute && chimesOn() && cfg.vol > 0;
    log.push({ name: name, heard: heard, at: Date.now() }); if (log.length > 60) log.shift();
    if (!heard) return false;
    lastHeard = performance.now() + (name === "sleigh" ? 2000 : name === "share" || name === "fanfare" ? 900 : 300);
    try { SOUNDS[name](t + 0.02); } catch (e) {}
    return true;
  }
  /* ---------- the background carols: public-domain tunes, one per screen ---------- */
  function seq(s) { return s.trim().split(/\s+/).map(function (x) { var p = x.split(":"); return [p[0] === "r" ? 0 : N[p[0]], +p[1]]; }); }
  var CAROLS = {
    jingle: { bpm: 104, notes: seq("E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 E5:1 G5:1 C5:1.5 D5:.5 E5:4 F5:1 F5:1 F5:1.5 F5:.5 F5:1 E5:1 E5:1 E5:.5 E5:.5 E5:1 D5:1 D5:1 E5:1 D5:2 G5:2 E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 E5:1 G5:1 C5:1.5 D5:.5 E5:4 F5:1 F5:1 F5:1.5 F5:.5 F5:1 E5:1 E5:1 E5:.5 E5:.5 G5:1 G5:1 F5:1 D5:1 C5:4 r:2") },
    deck: { bpm: 112, notes: seq("G5:1.5 F5:.5 E5:1 D5:1 C5:1 D5:1 E5:1 C5:1 D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 C5:1 B4:1 C5:2 r:2 G5:1.5 F5:.5 E5:1 D5:1 C5:1 D5:1 E5:1 C5:1 D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 C5:1 B4:1 C5:2 r:2") },
    wewish: { bpm: 120, notes: seq("G4:1 C5:1 C5:.5 D5:.5 C5:.5 B4:.5 A4:1 A4:1 A4:1 D5:1 D5:.5 E5:.5 D5:.5 C5:.5 B4:1 G4:1 G4:1 E5:1 E5:.5 F5:.5 E5:.5 D5:.5 C5:1 A4:1 G4:.5 G4:.5 A4:1 D5:1 B4:1 C5:2 r:3") },
    silent: { bpm: 84, notes: seq("G4:1.5 A4:.5 G4:1 E4:3 G4:1.5 A4:.5 G4:1 E4:3 D5:2 D5:1 B4:3 C5:2 C5:1 G4:3 A4:2 A4:1 C5:1.5 B4:.5 A4:1 G4:1.5 A4:.5 G4:1 E4:3 A4:2 A4:1 C5:1.5 B4:.5 A4:1 G4:1.5 A4:.5 G4:1 E4:3 D5:2 D5:1 F5:1.5 D5:.5 B4:1 C5:3 E5:3 C5:1 G4:1 E4:1 G4:1.5 F4:.5 D4:1 C4:3 r:3") }
  };
  var SCREEN_CAROL = { tree: "jingle", family: "deck", awards: "wewish", cheer: "silent" };
  var mus = { on: false, carol: "jingle", i: 0, t: 0, timer: 0, stopAt: 0 };
  function startMusic() {
    if (!ac || mus.on) return; mus.on = true; mus.stopAt = 0; mus.i = 0; mus.t = ac.currentTime + 0.3;
    clearInterval(mus.timer); mus.timer = setInterval(tick, 120);
  }
  function stopMusicSoon() { if (mus.on && !mus.stopAt && ac) mus.stopAt = ac.currentTime + 3; }
  function tick() { // a look-ahead scheduler: notes are queued 0.4 s ahead, so a busy page never makes them stutter
    if (!ac) return;
    if (mus.stopAt && ac.currentTime > mus.stopAt) { mus.on = false; clearInterval(mus.timer); return; }
    if (!running()) { mus.t = ac.currentTime + 0.3; return; }
    var C = CAROLS[mus.carol], beat = 60 / C.bpm;
    if (mus.t < ac.currentTime) mus.t = ac.currentTime + 0.05; // after a pause, start cleanly
    while (mus.t < ac.currentTime + 0.4) {
      var n = C.notes[mus.i];
      if (n[0]) box(n[0], mus.t, 0.11, musicBus);
      mus.t += n[1] * beat; mus.i = (mus.i + 1) % C.notes.length;
    }
  }
  function screen(name) {
    var c = SCREEN_CAROL[name]; if (c && c !== mus.carol) { mus.carol = c; mus.i = 0; if (ac) mus.t = ac.currentTime + 1.2; }
    play("transition");
  }
  /* ---------- the pill: kiosk browsers block audio until a tap ---------- */
  var pillEl = null;
  var again = false; try { again = sessionStorage.getItem("ckc-tv-sound") === "1"; } catch (e) {} // the TV just reloaded for an update with sound on
  function pill() {
    if (!pillEl) return;
    var off = !running();
    if (again && !off) { again = false; try { sessionStorage.removeItem("ckc-tv-sound"); } catch (e) {} } // autoplay allowed (Fully Kiosk): back on by itself
    if (again && off && !pillEl.classList.contains("again")) { pillEl.classList.add("again"); pillEl.textContent = "Updated: tap once to turn the sound back on"; }
    if (!off && pillEl.classList.contains("again")) { pillEl.classList.remove("again"); pillEl.textContent = "Sound off, tap to turn on"; }
    pillEl.hidden = !off;
  }
  function unlock() { var a = ensure(); if (a && a.state !== "running") { try { a.resume().then(function () { applyGains(); pill(); }, function () {}); } catch (e) {} } applyGains(); pill(); }
  function attachPill(el) {
    pillEl = el; pill();
    el.addEventListener("click", function (e) { e.stopPropagation(); unlock(); setTimeout(function () { if (running()) play("join"); pill(); }, 150); });
    // the first touch, click or key anywhere also wakes the sound
    ["pointerdown", "keydown", "touchstart"].forEach(function (ev) { document.addEventListener(ev, unlock, { capture: true, passive: true }); });
    // where the browser allows it (Fully Kiosk with autoplay on), it simply starts
    ensure(); if (ac && ac.state !== "running") { try { ac.resume().then(function () { applyGains(); pill(); }, function () {}); } catch (e) {} }
    setInterval(pill, 2000);
  }
  function set(d) {
    if (!d) return;
    if (d.vol != null) cfg.vol = Math.max(0, Math.min(100, +d.vol)); if (typeof d.mute === "boolean") cfg.mute = d.mute; if (typeof d.music === "boolean") cfg.music = d.music;
    applyGains();
  }
  function mode(k) { if (k && k !== kind) { kind = k; applyGains(); } }
  function peakProbe() { // for checks: the loudest sample after the limiter
    var a = ensure(); if (!a) return null; var an = a.createAnalyser(); an.fftSize = 2048; limiter.connect(an);
    var buf = new Float32Array(an.fftSize), peak = 0, id = setInterval(function () { an.getFloatTimeDomainData(buf); for (var i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i])); }, 20);
    return { read: function () { return peak; }, stop: function () { clearInterval(id); limiter.disconnect(an); } };
  }
  window.CKCSound = {
    sounding: function () { return performance.now() < lastHeard + 1500; }, // the TV's own chimes: the ears ignore them
    play: play, screen: screen, set: set, mode: mode, unlock: unlock, attachPill: attachPill, peakProbe: peakProbe,
    state: function () { return { running: running(), music: musicOn(), musicPlaying: mus.on && !mus.stopAt, carol: mus.carol, chimes: chimesOn(), kind: kind, vol: cfg.vol, mute: cfg.mute, musicOn: cfg.music, master: master ? master.gain.value : 0, log: log.slice() }; }
  };
})();
