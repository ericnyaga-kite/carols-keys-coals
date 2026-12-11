/* The spark-family layout for 1 to 60 people: no two people overlap, nobody is off the slide, and no branch runs through a name.
 * Used by test/smoke.cjs; also runs alone: node test/layout.cjs */
const fs = require("fs"), vm = require("vm"), path = require("path");
module.exports = function layoutChecks(check) {
  const ctx = {}; ctx.globalThis = ctx; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../public/spark.js"), "utf8"), ctx);
  const S = ctx.CKCSpark;
  const A = ["Frosty", "Golden", "Jolly", "Merry", "Minty", "Snowy", "Cosy", "Twinkly", "Toasty", "Starry", "Cheery", "Bouncy", "Gingery", "Sparkly", "Fuzzy", "Sleepy"];
  const B = ["Otter", "Robin", "Fox", "Owl", "Bell", "Penguin", "Elf", "Hedgehog", "Badger", "Mitten", "Cocoa", "Pinecone", "Lantern", "Squirrel", "Marshmallow", "Wren"];
  let seed = 1; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const fam = (n, pRoot) => { const f = [], used = new Set(); for (let i = 0; i < n; i++) { let nm; do nm = A[(rnd() * A.length) | 0] + " " + B[(rnd() * B.length) | 0]; while (used.has(nm)); used.add(nm); f.push([nm, i && rnd() > pRoot ? f[(rnd() * i) | 0][0] : ""]); } return f; };
  function pts(d) { const out = []; let cx = 0, cy = 0; for (const s of d.match(/[MLC][^MLC]*/g)) { const n = s.slice(1).trim().split(/[ ,]+/).map(Number); if (s[0] === "M") { cx = n[0]; cy = n[1]; out.push([cx, cy]); } else if (s[0] === "L") { for (let i = 1; i <= 20; i++) out.push([cx + (n[0] - cx) * i / 20, cy + (n[1] - cy) * i / 20]); cx = n[0]; cy = n[1]; } else { for (let i = 1; i <= 40; i++) { const t = i / 40, u = 1 - t; out.push([u * u * u * cx + 3 * u * u * t * n[0] + 3 * u * t * t * n[2] + t * t * t * n[4], u * u * u * cy + 3 * u * u * t * n[1] + 3 * u * t * t * n[3] + t * t * t * n[5]]); } cx = n[4]; cy = n[5]; } } return out; }
  for (const n of [1, 2, 3, 5, 8, 12, 20, 30, 45, 60]) for (const pr of [.3, .6, 1]) {
    seed = n * 13 + 7; const T = S.build(fam(n, pr)), L = S.layout(T), bad = [];
    if (L.failed) { check(false, "family layout n=" + n + " roots=" + pr + " fits"); continue; }
    const ns = T.order;
    for (const a of ns) if (a.rect.x < 0 || a.rect.x + a.rect.w > S.CW || a.rect.y < 126 || a.rect.y + a.rect.h > 776) bad.push("off-slide " + a.nick);
    for (let i = 0; i < ns.length; i++) for (let j = i + 1; j < ns.length; j++) { const a = ns[i].rect, b = ns[j].rect; if (a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y) bad.push("overlap " + ns[i].nick + "/" + ns[j].nick); }
    for (const e of L.edges) { const p = pts(e.d); for (const nd of ns) { if (nd === e.to || nd === e.from) continue; const r = nd.rect; if (p.some((q) => q[0] > r.x && q[0] < r.x + r.w && q[1] > r.y && q[1] < r.y + r.h)) { bad.push("branch through " + nd.nick); break; } } }
    check(!bad.length, "family layout n=" + n + " roots=" + pr + " has no overlaps or branches through names" + (bad.length ? ": " + bad.slice(0, 3).join("; ") : ""));
  }
};
if (require.main === module) { let f = 0; module.exports((ok, w) => { console.log((ok ? "ok   " : "FAIL ") + w); if (!ok) f++; }); process.exit(f ? 1 : 0); }
