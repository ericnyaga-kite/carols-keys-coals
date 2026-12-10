(function () {
  "use strict";
  var f = document.getElementById("gate"), code = document.getElementById("code"), msg = document.getElementById("msg");
  var hash = location.hash, m = hash.match(/(?:^#|&)code=([^&]+)/);
  function go(v) {
    msg.textContent = "Checking…"; msg.classList.remove("err");
    fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ passcode: v }), credentials: "same-origin" })
      .then(function (r) {
        if (r.ok) { var rest = hash.replace(/(?:^#|&)code=[^&]+/, "").replace(/^&/, ""); history.replaceState(null, "", "/" + (rest ? "#" + rest.replace(/^#/, "") : "")); location.reload(); return; }
        msg.classList.add("err");
        msg.textContent = r.status === 429 ? "Too many tries. Wait a minute and try again." : "That passcode didn’t work. Check with the hosts.";
      }, function () { msg.classList.add("err"); msg.textContent = "No connection. Try again in a moment."; });
  }
  f.addEventListener("submit", function (e) { e.preventDefault(); if (code.value.trim()) go(code.value); });
  if (m) { code.value = decodeURIComponent(m[1]); go(code.value); } else code.focus();
})();
