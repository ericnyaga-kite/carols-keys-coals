/* Programme, piece notes and public-domain lyrics.
 * Ported from the Carols, Keys & Coals recital page. Keep PERF length in step with PLAYERS in server.js. */
window.CKC = {
  EVENT_DAY: "2026-12-12",
  TZ: "Africa/Nairobi",
  DRIVE: "https://drive.google.com/drive/folders/16OVoGqPVbfnaTfJuhm0ccLpgqJcKDz4L",
  PERF: [
    { n: "1", name: "Mwenda", p: ["god-rest", "joy", "away"] },
    { n: "2", name: "Sifu", p: ["what-child", "o-little", "first-noel"], v: { "o-little": " (Traditional)" } },
    { n: "3", name: "Shangwe", p: ["silent", "angels", "o-little"], v: { "o-little": " (Modern)" } },
    { n: "4", name: "Kainyu", p: ["o-holy", "hark", "sugar"] },
    { n: "5", name: "Tutu", p: ["somewhere"] },
    { n: "6", name: "Biko", p: ["have-yourself"] },
    { n: "7", name: "Tina", p: ["wewish"], note: "Leads straight into the sing-along." }
  ],
  PIECE: {
    "god-rest": { t: "God Rest Ye Merry Gentlemen", s: "An old English carol. The earliest printed copy we know of is from about 1760. In it, “rest” meant “keep”, so it wishes you well: God keep you merry." },
    "joy": { t: "Joy to the World", s: "Isaac Watts wrote the words in 1719, based on Psalm 98." },
    "away": { t: "Away in a Manger", s: "Often said to be by Martin Luther, but it is now thought to be American, from around 1885. The writer is unknown." },
    "what-child": { t: "What Child Is This?", s: "William Chatterton Dix wrote the words in 1865. They are sung to Greensleeves, an English tune from the 1500s." },
    "o-little": { t: "O Little Town of Bethlehem", s: "Phillips Brooks visited Bethlehem in 1865 and wrote the poem in 1868. His church organist, Lewis Redner, wrote the tune." },
    "first-noel": { t: "The First Noel", s: "The words were printed in 1823 in a collection of old carols, and again in 1833, which helped make the carol popular." },
    "silent": { t: "Silent Night", s: "Joseph Mohr wrote the words in 1816. It was first sung on Christmas Eve 1818 in Oberndorf, Austria, with Mohr on guitar and a tune by Franz Gruber." },
    "angels": { t: "Angels We Have Heard on High", s: "A French carol, “Les anges dans nos campagnes”. The English words by James Chadwick were printed in the early 1860s." },
    "o-holy": { t: "O Holy Night", s: "A French poem by Placide Cappeau, set to music by Adolphe Adam. John Sullivan Dwight made the English words in 1855." },
    "hark": { t: "Hark! The Herald Angels Sing", s: "Charles Wesley published the words in 1739. The tune comes from Felix Mendelssohn, adapted for the carol in the 1850s by William Cummings." },
    "sugar": { t: "Dance of the Sugar Plum Fairy", s: "Tchaikovsky wrote it for the ballet The Nutcracker, first staged in December 1892. He met the bell-like celesta in Paris in 1891 and wanted it in the score." },
    "somewhere": { t: "Somewhere in My Memory", s: "John Williams wrote the music for the 1990 film Home Alone, with words by Leslie Bricusse. It was nominated for an Oscar for Best Original Song." },
    "have-yourself": { t: "Have Yourself a Merry Little Christmas", s: "Written by Hugh Martin and Ralph Blane, and sung by Judy Garland in the 1944 film Meet Me in St. Louis." },
    "wewish": { t: "We Wish You a Merry Christmas", s: "A traditional song from the West Country of England. Arthur Warrell’s 1935 arrangement helped make it famous. “Figgy pudding” there meant a raisin or plum pudding." }
  },
  /* Name That Tune answers for the host phone (same public-domain list as the tablet game). */
  TUNES: ["Jingle Bells", "Silent Night", "Deck the Halls", "We Wish You a Merry Christmas", "Joy to the World", "O Christmas Tree",
    "The First Noel", "Hark! The Herald Angels Sing", "Good King Wenceslas", "O Come, All Ye Faithful", "Away in a Manger",
    "O Little Town of Bethlehem", "Angels We Have Heard on High", "God Rest Ye Merry Gentlemen", "What Child Is This?", "O Holy Night"],
  /* Traditional, public-domain texts only. A second item of 1 marks a refrain.
     Words follow the family lyrics sheet; What Child Is This? is not on that sheet. */
  LYR: [
    ["wewish", [
      ["We wish you a Merry Christmas,\nWe wish you a Merry Christmas,\nWe wish you a Merry Christmas,\nAnd a Happy New Year!\nGood tidings we bring to you and your kin,\nGood tidings for Christmas and a Happy New Year!", 1],
      ["Oh, bring us some figgy pudding,\nOh, bring us some figgy pudding,\nOh, bring us some figgy pudding,\nAnd bring it right here!"],
      ["We wish you a Merry Christmas,\nWe wish you a Merry Christmas,\nWe wish you a Merry Christmas,\nAnd a Happy New Year!\nGood tidings we bring to you and your kin,\nGood tidings for Christmas and a Happy New Year!", 1],
      ["We won’t go until we get some,\nWe won’t go until we get some,\nWe won’t go until we get some,\nSo bring some out here!"],
      ["We wish you a Merry Christmas,\nWe wish you a Merry Christmas,\nWe wish you a Merry Christmas,\nAnd a Happy New Year!\nGood tidings we bring to you and your kin,\nGood tidings for Christmas and a Happy New Year!", 1],
      ["We all like our figgy pudding,\nWe all like our figgy pudding,\nWe all like our figgy pudding,\nWith all its good cheer!"],
      ["We wish you a Merry Christmas,\nWe wish you a Merry Christmas,\nWe wish you a Merry Christmas,\nAnd a Happy New Year!\nGood tidings we bring to you and your kin,\nGood tidings for Christmas and a Happy New Year!", 1]]],
    ["joy", [
      ["Joy to the world! the Lord is come;\nLet earth receive her King;\nLet every heart prepare Him room,\nAnd heaven and nature sing,\nAnd heaven and nature sing,\nAnd heaven, and heaven, and nature sing."],
      ["Joy to the earth! the Savior reigns;\nLet men their songs employ;\nWhile fields and floods, rocks, hills, and plains\nRepeat the sounding joy,\nRepeat the sounding joy,\nRepeat, repeat the sounding joy."],
      ["No more let sins and sorrows grow,\nNor thorns infest the ground;\nHe comes to make His blessings flow\nFar as the curse is found,\nFar as the curse is found,\nFar as, far as the curse is found."],
      ["He rules the world with truth and grace,\nAnd makes the nations prove\nThe glories of His righteousness,\nAnd wonders of His love,\nAnd wonders of His love,\nAnd wonders, wonders of His love."]]],
    ["silent", [
      ["Silent night, holy night,\nAll is calm, all is bright\nRound yon virgin mother and Child.\nHoly Infant, so tender and mild,\nSleep in heavenly peace,\nSleep in heavenly peace."],
      ["Silent night, holy night,\nShepherds quake at the sight;\nGlories stream from heaven afar,\nHeavenly hosts sing Alleluia!\nChrist the Savior is born,\nChrist the Savior is born!"],
      ["Silent night, holy night,\nSon of God, love’s pure light;\nRadiant beams from Thy holy face,\nWith the dawn of redeeming grace,\nJesus, Lord, at Thy birth,\nJesus, Lord, at Thy birth."]]],
    ["o-little", [
      ["O little town of Bethlehem,\nHow still we see thee lie!\nAbove thy deep and dreamless sleep\nThe silent stars go by;\nYet in thy dark streets shineth\nThe everlasting Light;\nThe hopes and fears of all the years\nAre met in thee tonight."],
      ["For Christ is born of Mary,\nAnd gathered all above,\nWhile mortals sleep, the angels keep\nTheir watch of wondering love.\nO morning stars, together\nProclaim the holy birth!\nAnd praises sing to God the King,\nAnd peace to men on earth."],
      ["How silently, how silently,\nThe wondrous gift is given!\nSo God imparts to human hearts\nThe blessings of His heaven.\nNo ear may hear His coming,\nBut in this world of sin,\nWhere meek souls will receive Him still,\nThe dear Christ enters in."],
      ["O holy Child of Bethlehem!\nDescend to us, we pray;\nCast out our sin and enter in,\nBe born in us today.\nWe hear the Christmas angels\nThe great glad tidings tell;\nO come to us, abide with us,\nOur Lord Emmanuel!"]]],
    ["hark", [
      ["Hark! the herald angels sing,\n“Glory to the newborn King;\nPeace on earth, and mercy mild,\nGod and sinners reconciled!”\nJoyful, all ye nations, rise,\nJoin the triumph of the skies;\nWith the angelic host proclaim,\n“Christ is born in Bethlehem!”"],
      ["Hark! the herald angels sing,\n“Glory to the newborn King!”", 1],
      ["Christ, by highest heaven adored;\nChrist, the everlasting Lord;\nLate in time, behold Him come,\nOffspring of the Virgin’s womb:\nVeiled in flesh the Godhead see;\nHail the incarnate Deity,\nPleased as man with men to dwell,\nJesus, our Emmanuel."],
      ["Hark! the herald angels sing,\n“Glory to the newborn King!”", 1],
      ["Hail the heaven-born Prince of Peace!\nHail the Sun of Righteousness!\nLight and life to all He brings,\nRisen with healing in His wings.\nMild He lays His glory by,\nBorn that man no more may die,\nBorn to raise the sons of earth,\nBorn to give them second birth."],
      ["Hark! the herald angels sing,\n“Glory to the newborn King!”", 1]]],
    ["angels", [
      ["Angels we have heard on high\nSweetly singing o’er the plains,\nAnd the mountains in reply\nEchoing their joyous strains."],
      ["Gloria, in excelsis Deo!\nGloria, in excelsis Deo!", 1],
      ["Shepherds, why this jubilee?\nWhy your joyous strains prolong?\nWhat the gladsome tidings be\nWhich inspire your heavenly song?"],
      ["Gloria, in excelsis Deo!\nGloria, in excelsis Deo!", 1],
      ["Come to Bethlehem and see\nHim whose birth the angels sing;\nCome, adore on bended knee,\nChrist the Lord, the newborn King."],
      ["Gloria, in excelsis Deo!\nGloria, in excelsis Deo!", 1]]],
    ["first-noel", [
      ["The first Noel the angel did say\nWas to certain poor shepherds in fields as they lay;\nIn fields where they lay keeping their sheep,\nOn a cold winter’s night that was so deep."],
      ["Noel, Noel, Noel, Noel,\nBorn is the King of Israel.", 1],
      ["They looked up and saw a star\nShining in the east, beyond them far;\nAnd to the earth it gave great light,\nAnd so it continued both day and night."],
      ["Noel, Noel, Noel, Noel,\nBorn is the King of Israel.", 1],
      ["Then let us all with one accord\nSing praises to our heavenly Lord,\nThat hath made heaven and earth of naught,\nAnd with His blood mankind hath bought."],
      ["Noel, Noel, Noel, Noel,\nBorn is the King of Israel.", 1]]],
    ["away", [
      ["Away in a manger, no crib for a bed,\nThe little Lord Jesus laid down His sweet head.\nThe stars in the bright sky looked down where He lay,\nThe little Lord Jesus asleep on the hay."],
      ["The cattle are lowing, the Baby awakes,\nBut little Lord Jesus, no crying He makes.\nI love Thee, Lord Jesus! Look down from the sky,\nAnd stay by my side until morning is nigh."],
      ["Be near me, Lord Jesus, I ask Thee to stay\nClose by me forever, and love me, I pray.\nBless all the dear children in Thy tender care,\nAnd fit us for heaven, to live with Thee there."]]],
    ["god-rest", [
      ["God rest ye merry, gentlemen, let nothing you dismay,\nRemember, Christ, our Savior was born on Christmas Day\nTo save us all from Satan’s power when we were gone astray."],
      ["O tidings of comfort and joy,\nComfort and joy,\nO tidings of comfort and joy!", 1],
      ["In Bethlehem, in Israel, this blessed Babe was born,\nAnd laid within a manger upon this blessed morn;\nThe which His Mother Mary did nothing take in scorn."],
      ["O tidings of comfort and joy,\nComfort and joy,\nO tidings of comfort and joy!", 1],
      ["From God our Heavenly Father a blessed Angel came;\nAnd unto certain Shepherds brought tidings of the same:\nHow that in Bethlehem was born the Son of God by Name."],
      ["O tidings of comfort and joy,\nComfort and joy,\nO tidings of comfort and joy!", 1]]],
    ["o-holy", [
      ["O holy night! The stars are brightly shining,\nIt is the night of the dear Savior’s birth.\nLong lay the world in sin and error pining,\nTill He appeared and the soul felt its worth.\nA thrill of hope the weary world rejoices,\nFor yonder breaks a new and glorious morn."],
      ["Fall on your knees! Oh, hear the angel voices!\nO night divine, O night when Christ was born;\nO night divine, O night, O night divine!", 1],
      ["Truly He taught us to love one another;\nHis law is love and His gospel is peace.\nChains shall He break, for the slave is our brother,\nAnd in His name all oppression shall cease.\nSweet hymns of joy in grateful chorus raise we,\nLet all within us praise His holy name."],
      ["Christ is the Lord! O praise His Name forever,\nHis power and glory evermore proclaim!\nO night divine, O night, O night divine!", 1]]],
    ["what-child", [
      ["What child is this, who, laid to rest,\nOn Mary’s lap is sleeping?\nWhom angels greet with anthems sweet,\nWhile shepherds watch are keeping?"],
      ["This, this is Christ the King,\nWhom shepherds guard and angels sing;\nHaste, haste to bring Him laud,\nThe babe, the son of Mary.", 1],
      ["Why lies He in such mean estate\nWhere ox and ass are feeding?\nGood Christian, fear: for sinners here\nThe silent Word is pleading."],
      ["So bring Him incense, gold, and myrrh,\nCome, peasant, king, to own Him;\nThe King of kings salvation brings,\nLet loving hearts enthrone Him."]]]
  ]
};

/* What the day looks like right now, for the Now screen and the TV. The host's Next button leads once the
 * recital starts; before that the clock (Nairobi time) decides; after midnight it is a thank-you. */
(function (C) {
  function eat() {
    var d = new Date(), o = {};
    try { new Intl.DateTimeFormat("en-GB", { timeZone: C.TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d).forEach(function (p) { o[p.type] = p.value; }); }
    catch (e) { o = { year: d.getFullYear(), month: String(d.getMonth() + 1).padStart(2, "0"), day: String(d.getDate()).padStart(2, "0"), hour: d.getHours(), minute: d.getMinutes() }; }
    return { day: o.year + "-" + o.month + "-" + o.day, min: (+o.hour) * 60 + (+o.minute) };
  }
  C.clock = eat;
  /* The programme (Nairobi time). Everything that says what is happening reads this. */
  C.SCHEDULE = [
    { min: 13 * 60, at: "1:00 PM", what: "Arrival and BBQ feast" },
    { min: 14 * 60 + 45, at: "2:45 PM", what: "Gather round the piano" },
    { min: 15 * 60, at: "3:00 PM", what: "The recital" },
    { min: 16 * 60, at: "4:00 PM", what: "Carol sing-along and sweet treats" }
  ];
  /* The clock fallback. Each player has a slot on Saturday's clock: 3:00 to 4:00 PM split evenly across the
   * players (the programme gives no per-player times), and the sing-along from 4:00. If the host's marker is
   * more than one slot plus GRACE minutes behind the clock, and the host has not tapped for that long either,
   * phones and the TV follow the clock instead. Never backwards, never past the sing-along, only on the day,
   * only after Start, and not from 6:00 PM (the thank-you takes over then anyway).
   * since: ms since the host last moved the marker (Infinity if unknown). */
  C.RECITAL = { from: 15 * 60, to: 16 * 60 }; C.GRACE = 3;
  C.slotMin = function () { return (C.RECITAL.to - C.RECITAL.from) / C.PERF.length; };
  C.follow = function (now, since) {
    var N = C.PERF.length, t = (C.testClock || eat)(), L = C.slotMin(), keep = { now: now, clock: false };
    if (t.day !== C.EVENT_DAY || now < 0 || now >= N || t.min >= C.WRAP_MIN) return keep;
    var pos = t.min - C.RECITAL.from, lag = pos - now * L, wait = (L + C.GRACE);
    if (pos < 0 || lag <= wait || (since != null && since < wait * 60000)) return keep;
    var ci = t.min >= C.RECITAL.to ? N : Math.min(N, Math.floor(pos / L));
    return ci > now ? { now: ci, clock: true } : keep;
  };
  /* The marker as guests should treat it: -1 unless something is really on now (players, or the host's sing-along). */
  C.liveNow = function (now, since) {
    if (since !== undefined) now = C.follow(now, since).now;
    var k = C.stage(now).kind, N = C.PERF.length;
    return now >= 0 && (k === "play" || ((k === "sing" || k === "end") && now >= N)) ? now : -1;
  };
  C.scheduleLine = function () { return C.SCHEDULE.map(function (r) { return r.at + " " + r.what; }).join(" · "); };
  C.WRAP_MIN = 18 * 60; // from 6:00 PM on the day it is the thank-you, whatever the marker says
  function nextDay(d) { var x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); }
  /* now: the host's marker (-1 not started, 0..N-1 a player, N sing-along, N+1 finished).
   * opts.practice: the host's own practice before the day, so the date is ignored. */
  C.stage = function (now, opts) {
    var N = C.PERF.length, t = (C.testClock || eat)(), first = C.PERF[0].name, practice = opts && opts.practice;
    var thanks = { kind: "end", ribbon: "Thank you for coming", label: "That’s a wrap", name: "Merry Christmas, and thank you!", next: "Save your tree picture on the Tree tab, and players can save their notes on More." };
    if (!practice) {
      if (t.day > C.EVENT_DAY) return { kind: "after", ribbon: "Thank you for coming", label: "Saturday 12 December 2026", name: "Thank you for coming", next: "That was the day. Everything shared here has been cleared. Merry Christmas from the Kyakas!" };
      // Before the day nobody is ever told something is playing, whatever the marker says.
      if (t.day < C.EVENT_DAY) {
        var tmr = nextDay(t.day) === C.EVENT_DAY;
        return { kind: "before", preview: true, ribbon: tmr ? "Tomorrow, from 1:00 PM" : "Saturday 12 December, from 1:00 PM",
          label: tmr ? "Tomorrow · Saturday 12 December" : "Saturday 12 December 2026", name: tmr ? "See you tomorrow from 1:00 PM" : "See you on Saturday 12 December",
          next: "Here is the afternoon. Tap Programme above to meet the players." };
      }
    }
    if (now > N) return thanks;
    if (now === N) return { kind: "sing", ribbon: "Carol sing-along", label: "Now", name: "The grand carol sing-along", next: "" };
    if (now >= 0 && (practice || t.min < C.WRAP_MIN)) return { kind: "play", live: true, around: !!(opts && opts.around), ribbon: (opts && opts.around ? "Around now: " : "Now playing: ") + C.PERF[now].name + " · " + (now + 1) + "\u00a0of\u00a0" + N };
    if (practice) return { kind: "soon", ribbon: "Practice", label: "Practice", name: "First up: " + first, next: "Only this phone sees the practice." };
    // On the day, until the host starts, the clock leads.
    if (t.min >= C.WRAP_MIN) return thanks;
    if (t.min >= 16 * 60) return { kind: "sing", ribbon: "Sing-along and sweet treats", label: "From 4:00 PM", name: "Carol sing-along and sweet treats", next: "" };
    if (t.min < 13 * 60) return { kind: "before", preview: true, ribbon: "Today, from 1:00 PM", label: "Today", name: "See you from 1:00 PM", next: "Arrival and BBQ from 1:00 PM, then the recital at 3:00 PM." };
    if (t.min < 14 * 60 + 45) return { kind: "bbq", ribbon: "BBQ time · recital at 3:00", label: "The BBQ is on", name: "Recital at 3:00 PM", next: "First up: " + first + ". Gather round the piano at 2:45." };
    if (t.min < 15 * 60) return { kind: "soon", ribbon: "Gather round the piano", label: "2:45 PM", name: "Gather round the piano", next: "The recital starts at 3:00 PM. First up: " + first + "." };
    return { kind: "soon", ribbon: "Starting any moment", label: "Starting any moment", name: "First up: " + first, next: "Grab a seat near the piano." };
  };
})(window.CKC);
