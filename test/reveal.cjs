/* Since v19 each tab shows one segment at a time and host controls sit in sheets on the Host tab.
 * Before a test touches an element, bring it on screen the way a person would: its tab, its segment, its sheet.
 * Pages without window.ckcReveal (TV, gate, games) are left alone. */
const PATCHED = Symbol("ckc-reveal");
async function reveal(p, sel) {
  if (typeof sel !== "string") return;
  if (/data-tab=/.test(sel)) { // a person closes the open sheet before using the tab bar
    try { await p.evaluate(() => document.querySelectorAll("details.tile[open]").forEach((d) => { d.open = false; })); } catch (e) {}
    return;
  }
  try { await p.evaluate((s) => window.ckcReveal ? window.ckcReveal(s) : false, sel); } catch (e) {}
}
function install(page) {
  const proto = Object.getPrototypeOf(page);
  if (proto[PATCHED]) return; proto[PATCHED] = true;
  for (const m of ["click", "fill", "check", "selectOption", "type", "press", "tap", "dblclick", "focus"]) {
    const orig = proto[m]; if (!orig) continue;
    proto[m] = async function (sel, ...rest) { await reveal(this, sel); return orig.call(this, sel, ...rest); };
  }
  const ws = proto.waitForSelector;
  proto.waitForSelector = async function (sel, opts) {
    if (opts && opts.state && opts.state !== "visible") return ws.call(this, sel, opts);
    const t0 = Date.now(), lim = (opts && opts.timeout) || 30000;
    for (;;) {
      await reveal(this, sel);
      const left = lim - (Date.now() - t0);
      try { return await ws.call(this, sel, Object.assign({}, opts, { timeout: Math.max(50, Math.min(1000, left)) })); }
      catch (e) { if (left <= 1000) throw e; }
    }
  };
}
module.exports = { install, reveal };
