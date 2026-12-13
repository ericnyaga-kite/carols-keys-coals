/* A fixed starting clock for the browser tests, so they behave the same on any date.
 * Load it before a test:  node -r ./test/clock.cjs test/smoke.cjs BASE CODE KEY
 * Page clocks read CKC_TEST_AT (default: the event day, 3:30 PM Nairobi) when the test starts, then run normally.
 * Pair it with a test server whose TEST_DAY is the same day. Node's own clock is left alone.
 * CKC_TEST_AT=off runs on the real clock: use it for tests that set their own page clock
 * (rehearsal, workability, alert, star), since the two clocks would stack. */
const AT = process.env.CKC_TEST_AT || "2026-12-12T15:30:00+03:00";
if (AT !== "off") {
  const target = Date.parse(AT);
  if (isNaN(target)) throw new Error("CKC_TEST_AT is not a date: " + AT);
  const shift = `(() => {
    const D = Date, OFF = ${target - Date.now()};
    if (D.__ckcShift) return;
    function F(...a) { if (!new.target) return new D(D.now() + OFF).toString(); return a.length ? new D(...a) : new D(D.now() + OFF); }
    F.prototype = D.prototype; F.now = () => D.now() + OFF; F.UTC = D.UTC; F.parse = D.parse; F.__ckcShift = true;
    Object.setPrototypeOf(F, D); window.Date = F;
  })();`;
  const pw = require("playwright");
  const wrap = (bt) => {
    const launch = bt.launch.bind(bt);
    bt.launch = async (...a) => {
      const b = await launch(...a), nc = b.newContext.bind(b);
      b.newContext = async (...o) => { const c = await nc(...o); await c.addInitScript(shift); return c; };
      b.newPage = async (...o) => { const c = await b.newContext(...o); const p = await c.newPage(); p.context = () => c; return p; };
      return b;
    };
  };
  wrap(pw.chromium);
}
