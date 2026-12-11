/* Carols, Keys & Coals: sticker zones.
 *
 * Guests carry a numbered sticker on their phone (1-99); children carry a numbered
 * plastic card (101-199). A tablet at each zone reads it and the server tells the
 * phone that owns the number. This file decides what each zone reveals, so the
 * phone app and the tablets show exactly the same thing.
 *
 *   CKCZones.ZONES                    {piano|garden|coals: {icon, name, code, where}}
 *   CKCZones.fromCode("star")         -> "garden"  (typed fallback codes on the zone signs)
 *   CKCZones.reveal(zone, n, k, ctx)  -> {icon, title, body, secret}
 *        n: sticker or card number, or "me" for a phone with no sticker (typed code);  k: this number's visit count at this zone (1 = first)
 *        ctx: {now, PERF, PIECE}  (now = who is playing, from the live state; PERF/PIECE from data.js)
 *   CKCZones.group(n)                 -> {i, icon, line}  the garden carol group for a number
 *   CKCZones.isCard(n)                true for children's cards (101-199)
 *
 * Only numbers are used. Nothing here scores or compares the performers.
 */
(function () {
  "use strict";

  var ZONES = {
    piano: { icon: "🎹", name: "Piano corner", code: "PIANO", where: "by the piano" },
    garden: { icon: "🌟", name: "Garden", code: "STAR", where: "in the garden" },
    coals: { icon: "🔥", name: "Coals and treats", code: "COALS", where: "by the fire and the treats table" }
  };

  // The finale carol, traditional and public domain. Each number belongs to one line.
  var CAROL = "We Wish You a Merry Christmas";
  var LINES = [
    { icon: "🔔", line: "We wish you a merry Christmas" },
    { icon: "🎁", line: "And a happy New Year" },
    { icon: "⛄", line: "Good tidings we bring" },
    { icon: "🦌", line: "To you and your kin" },
    { icon: "🍮", line: "Now bring us some figgy pudding" },
    { icon: "🕯️", line: "And we won’t go until we’ve got some" }
  ];

  var PIANO_FACTS = [
    "A piano has 88 keys: 52 white and 36 black.",
    "When you press a key, a little felt hammer inside jumps up and hits the strings.",
    "Bartolomeo Cristofori built the first piano in Italy, around the year 1700.",
    "Its full name is pianoforte, Italian for soft-loud, because it can play both.",
    "Most notes on a piano have two or three strings, so a grand piano has over 200 strings.",
    "The pedal on the right lifts the dampers, so the notes keep ringing after you let go."
  ];

  var CHARADES = {
    kids: ["Snowman ⛄", "Reindeer 🦌", "Father Christmas 🎅", "Penguin 🐧", "Opening a present 🎁", "Eating a biscuit 🍪", "Twinkling star ⭐", "Sleeping 😴", "Donkey 🐴", "Ringing a bell 🔔", "Being very cold 🥶", "Playing the piano 🎹"],
    grown: ["Toasting marshmallows on the coals", "Wrapping a present with too much tape", "Building a snowman", "Ice skating for the first time", "Squeezing down a chimney", "Burning your tongue on a mince pie", "Decorating the tree", "Pulling a sleigh", "Singing carols at a door", "Playing in a brass band", "Three kings on camels", "Silent Night", "Jingle Bells", "Deck the Halls", "The Twelve Days of Christmas", "Good King Wenceslas"]
  };

  function isCard(n) { return n >= 101 && n <= 199; }
  // A phone with no sticker (typed code) passes n = "me": give it a number of its own,
  // kept on that phone, so its carol line and charades stay the same all evening.
  function num(n) {
    if (typeof n === "number" || /^\d+$/.test(String(n))) return +n;
    var v = 0;
    try { v = +localStorage.getItem("ckc-zone-me") || 0; if (!v) { v = 1 + Math.floor(Math.random() * 99); localStorage.setItem("ckc-zone-me", String(v)); } }
    catch (e) { v = 1 + Math.floor(Math.random() * 99); }
    return v;
  }
  function group(n) { var i = (num(n) - 1 + LINES.length * 40) % LINES.length; return { i: i, icon: LINES[i].icon, line: LINES[i].line }; }
  function fromCode(c) {
    c = String(c || "").trim().toUpperCase();
    for (var z in ZONES) if (ZONES[z].code === c) return z;
    return null;
  }

  function piano(n, k, ctx) {
    ctx = ctx || {};
    var PERF = ctx.PERF || [], PIECE = ctx.PIECE || {}, now = ctx.now;
    if (now != null && now >= 0 && now < PERF.length) {
      var p = PERF[now], keys = p.p || [], key = keys[(k - 1) % Math.max(1, keys.length)], pc = PIECE[key];
      if (pc) return {
        icon: "🎹", title: "Listen for: " + pc.t,
        body: p.name + " is at the piano. " + pc.s + (keys.length > 1 ? " Come back to the piano for the story of another piece." : ""),
        secret: false
      };
    }
    if (now != null && now === PERF.length) {
      var g = group(n);
      return { icon: "🎶", title: "Sing-along time!", body: "Your line is " + g.icon + " “" + g.line + "”. Find the others with " + g.icon + " and sing it together.", secret: false };
    }
    return { icon: "🎹", title: "Piano secret #" + (((k - 1) % PIANO_FACTS.length) + 1), body: PIANO_FACTS[(k - 1) % PIANO_FACTS.length] + " Come back for another.", secret: false };
  }

  function garden(n) {
    var g = group(n);
    return {
      icon: g.icon, title: "Your carol line",
      body: "“" + g.line + "”\n\nThis is a line from " + CAROL + ". Find the other people with " + g.icon + ": they have the same line. At the sing-along, your group sings it together, loud and proud!",
      secret: false
    };
  }

  function coals(n, k) {
    n = num(n);
    var deck = isCard(n) ? CHARADES.kids : CHARADES.grown, i = (n * 7 + (k - 1) * 5) % deck.length;
    return {
      icon: "🔥", title: "Secret charade 🤫",
      body: deck[i] + "\n\nDon’t show anyone! Act it out for the people by the fire. No talking. Come back for another one.",
      secret: true
    };
  }

  function reveal(zone, n, k, ctx) {
    k = Math.max(1, k | 0 || 1);
    if (zone === "piano") return piano(n, k, ctx);
    if (zone === "garden") return garden(n);
    if (zone === "coals") return coals(n, k);
    return { icon: "✨", title: "Hello!", body: "Thanks for joining in.", secret: false };
  }

  window.CKCZones = { ZONES: ZONES, CAROL: CAROL, LINES: LINES, reveal: reveal, group: group, isCard: isCard, fromCode: fromCode };
})();
