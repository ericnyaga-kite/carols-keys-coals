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
          var rest = hash.replace(/(?:^#|&)code=[^&]+/, "").replace(/^#?&?/, "").replace(/^(expired|busy|closed)$/, "");
          var path = /^\/(gate(\.html)?)?$/.test(location.pathname) ? "/" : location.pathname;
          history.replaceState(null, "", path + (rest ? "#" + rest : (path === "/" ? "#welcome" : "")));
          location.reload(); return;
        }
        msg.classList.add("err");
        msg.textContent = r.status === 429 ? "Too many tries. Wait a minute and try again." : "That passcode didn’t work. Check with the hosts.";
      }, function () { msg.classList.add("err"); msg.textContent = "No connection. Try again in a moment."; });
  }
  f.addEventListener("submit", function (e) { e.preventDefault(); if (code.value.trim()) go(code.value); });
  var c = param("code");
  if (c) { code.value = c; go(c); } else code.focus();
})();
