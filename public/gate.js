(function () {
  "use strict";
  var f = document.getElementById("gate"), code = document.getElementById("code"), msg = document.getElementById("msg");
  var hash = location.hash;
  function param(k) { var m = hash.match(new RegExp("(?:^#|&)" + k + "=([^&]+)")); return m ? decodeURIComponent(m[1]) : ""; }
  var host = param("host");
  if (host) { try { localStorage.setItem("ckc-host", host); } catch (e) {} }
  else { try { host = localStorage.getItem("ckc-host") || ""; } catch (e) {} }
  if (/^#expired/.test(hash)) { msg.classList.add("err"); msg.textContent = "That join code has changed. Ask a friend to show you their code again, or type the family passcode."; }
  if (/^#closed/.test(hash)) { msg.classList.add("err"); msg.textContent = "The printed code is switched off now. Ask someone who has joined to show you their code."; }
  if (/^#busy/.test(hash)) { msg.classList.add("err"); msg.textContent = "Lots of people are joining right now. Wait a moment and scan again."; }
  function go(v) {
    msg.textContent = "Checking…"; msg.classList.remove("err");
    fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ passcode: v, host: host || undefined }), credentials: "same-origin" })
      .then(function (r) {
        if (r.ok) {
          // keep the page they asked for (e.g. /screen.html) and anything else in the hash, minus the passcode
          var rest = hash.replace(/(?:^#|&)code=[^&]+/, "").replace(/^#?&?/, "").replace(/^(expired|busy|closed|host-sign-in)$/, "");
          var path = /^\/(gate(\.html)?)?$/.test(location.pathname) ? "/" : location.pathname;
          history.replaceState(null, "", path + location.search + (rest ? "#" + rest : (path === "/" ? "#welcome" : "")));
          location.reload(); return;
        }
        msg.classList.add("err");
        msg.textContent = r.status === 429 ? "Too many tries. Wait a minute and try again." : "That passcode didn’t work. Check with the hosts.";
      }, function () { msg.classList.add("err"); msg.textContent = "No connection. Try again in a moment."; });
  }
  /* Host sign in: passcode + host key, a wrong key is an error (never a quiet guest join) */
  var hf = document.getElementById("hostForm"), hmsg = document.getElementById("hmsg");
  document.querySelectorAll(".showkey").forEach(function (b) {
    b.addEventListener("click", function () { var i = document.getElementById(b.getAttribute("data-for")); var on = i.type === "password"; i.type = on ? "text" : "password"; b.textContent = on ? "Hide key" : "Show key"; b.setAttribute("aria-pressed", on ? "true" : "false"); });
  });
  hf.addEventListener("submit", function (e) {
    e.preventDefault();
    var pc = document.getElementById("hcode").value, k = document.getElementById("hkey").value.trim();
    if (!pc.trim() || !k) return;
    hmsg.textContent = "Checking…"; hmsg.classList.remove("err");
    fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ passcode: pc, host: k, as: "host" }), credentials: "same-origin" })
      .then(function (r) {
        if (r.ok) {
          try { localStorage.setItem("ckc-host", k); } catch (x) {}
          var path = /^\/(gate(\.html)?)?$/.test(location.pathname) ? "/" : location.pathname;
          history.replaceState(null, "", path + location.search + (path === "/" ? "#now" : ""));
          location.reload(); return;
        }
        return r.json().catch(function () { return {}; }).then(function (j) {
          hmsg.classList.add("err");
          hmsg.textContent = r.status === 429 ? "Too many tries. Wait a minute and try again." : j.error === "host key" ? "That host key didn’t work." : "That passcode didn’t work.";
        });
      }, function () { hmsg.classList.add("err"); hmsg.textContent = "No connection. Try again in a moment."; });
  });
  /* the host link shows only the host form; "Joining as a guest?" switches back */
  function setMode(hostMode, focus) {
    document.body.classList.toggle("hostmode", hostMode);
    document.getElementById("guestPane").hidden = hostMode;
    document.getElementById("hostPane").hidden = !hostMode;
    window.scrollTo(0, 0);
    if (focus) document.getElementById(hostMode ? "hcode" : "code").focus();
  }
  document.getElementById("toHost").addEventListener("click", function (e) { e.preventDefault(); history.replaceState(null, "", location.pathname + location.search + "#host-sign-in"); hash = location.hash; setMode(true, true); });
  document.getElementById("toGuest").addEventListener("click", function (e) { e.preventDefault(); history.replaceState(null, "", location.pathname + location.search); hash = ""; setMode(false, true); });
  if (/^#host-sign-in/.test(hash)) setMode(true, false);
  window.addEventListener("hashchange", function () { hash = location.hash; setMode(/^#host-sign-in/.test(hash), false); });
  f.addEventListener("submit", function (e) { e.preventDefault(); if (code.value.trim()) go(code.value); });
  var c = param("code");
  if (c) { code.value = c; go(c); } else if (!/^#host-sign-in/.test(hash)) code.focus();
})();
