/* "Listen for a cheer" (ckc-v36): the TV's optional microphone hears the room get loud. Loudness only:
 * the sound is measured on this TV with Web Audio and thrown away. Nothing is recorded, kept or sent,
 * and there is no speech recognition. Off unless a host turns it on.
 *   CKCEars.start({ onCheer, onStatus })   asks for the microphone; onStatus("ok" | "denied" | "none")
 *   CKCEars.stop()
 * How it decides: 2 s of calibration sets the room's baseline; a cheer is a rise well above it
 * (about 3x, and above a floor) held for about 1 s. While the TV's own chimes or the sleigh play,
 * the ears ignore what they hear. After a cheer it waits 90 s. */
(function () {
  var st = null;
  function stop() {
    if (!st) return;
    clearInterval(st.timer); try { st.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    try { st.ac.close(); } catch (e) {}
    st = null;
  }
  function start(o) {
    if (st) return;
    var md = navigator.mediaDevices;
    if (!md || !md.getUserMedia || !(window.AudioContext || window.webkitAudioContext)) { if (o.onStatus) o.onStatus("none"); return; }
    st = { pending: true };
    md.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false }, video: false }).then(function (stream) {
      if (!st || !st.pending) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
      var ac = new (window.AudioContext || window.webkitAudioContext)(), src = ac.createMediaStreamSource(stream), an = ac.createAnalyser();
      an.fftSize = 1024; src.connect(an); // the analyser is not connected to the speakers: nothing is played back
      var buf = new Float32Array(an.fftSize), cal = [], base = 0, loud = 0, coolUntil = 0, t0 = performance.now();
      st = { stream: stream, ac: ac, timer: 0, level: 0, base: 0 };
      st.timer = setInterval(function () {
        if (ac.state !== "running") { try { ac.resume(); } catch (e) {} }
        an.getFloatTimeDomainData(buf); var sum = 0; for (var i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        var rms = Math.sqrt(sum / buf.length), now = performance.now(); st.level = rms;
        if (now - t0 < 2000) { cal.push(rms); return; } // calibrate to the room
        if (!base) { cal.sort(function (a, b) { return a - b; }); base = Math.max(0.002, cal[cal.length >> 1] || 0.002); }
        if (window.CKCSound && CKCSound.sounding && CKCSound.sounding()) { loud = 0; return; } // the TV's own sound: ignore
        var thr = Math.max(base * 3.2, 0.03);
        if (rms > thr) loud++; else { loud = 0; base = base * 0.98 + Math.min(rms, base * 2) * 0.02; } // the baseline follows a room that slowly gets busier
        st.base = base;
        if (loud >= 10 && now > coolUntil) { loud = 0; coolUntil = now + 90000; if (o.onCheer) o.onCheer(); }
      }, 100);
      if (o.onStatus) o.onStatus("ok");
    }, function (e) {
      st = null; if (o.onStatus) o.onStatus(e && (e.name === "NotFoundError" || e.name === "OverconstrainedError") ? "none" : "denied");
    });
  }
  window.CKCEars = { start: start, stop: stop, level: function () { return st && st.level || 0; }, on: function () { return !!st; } };
})();
