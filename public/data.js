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
    "wewish": { t: "We Wish You a Merry Christmas", s: "A traditional song from the West Country of England. Arthur Warrell’s 1935 arrangement helped make it famous. “Figgy pudding” there meant a raisin or plum pudding." },
    "auld-lang-syne": { t: "Auld Lang Syne", s: "Robert Burns sent the words to a Scottish song collection in 1788, from an old song he had heard. “Auld lang syne” means “old long since”: the days gone by.", key: "F", ch: "F, C, B♭" },
    "twelve-days": { t: "The Twelve Days of Christmas", s: "Printed in England in 1780 as a memory-and-forfeits game. The tune most people sing, with the long “five gold rings”, was set by Frederic Austin in 1909.", key: "C", ch: "C, F, G, D" },
    "jingle": { t: "Jingle Bells", s: "James Lord Pierpont published it in 1857 as “The One Horse Open Sleigh”. It never mentions Christmas: it is a winter sleigh-ride song.", key: "G", ch: "G, C, D, Am" },
    "deck": { t: "Deck the Halls", s: "The tune is “Nos Galan”, an old Welsh New Year’s Eve song. Thomas Oliphant wrote English words for it in 1862.", key: "C", ch: "C, F, G" },
    "o-come-faithful": { t: "O Come, All Ye Faithful", s: "The Latin “Adeste Fideles” is usually credited to John Francis Wade in the 1740s. Frederick Oakeley made the English words in 1841.", key: "G", ch: "G, C, D, Em" },
    "three-kings": { t: "We Three Kings", s: "John Henry Hopkins Jr. wrote words and music in 1857 for a Christmas pageant in New York. It was printed in 1863.", key: "E minor (verses), G (refrain)", ch: "Em, Am, B7; refrain G, C, D" },
    "ding-dong": { t: "Ding Dong Merrily on High", s: "George Ratcliffe Woodward wrote the words, printed in 1924. The tune is much older: a French dance tune printed in 1589.", key: "G", ch: "G, C, D, Em" },
    "emmanuel": { t: "O Come, O Come, Emmanuel", s: "Based on old Latin chants sung in the days before Christmas. John Mason Neale translated it in 1851, and Thomas Helmore printed the tune in 1856.", key: "E minor", ch: "Em, Am, D, G" },
    "go-tell": { t: "Go Tell It on the Mountain", s: "An African-American spiritual. John Wesley Work Jr. of Fisk University gathered and shaped it, and it was in print by 1909.", key: "C", ch: "C, F, G" },
    "while-shepherds": { t: "While Shepherds Watched Their Flocks", s: "Nahum Tate wrote it, printed in 1700. For most of the 1700s it was the only Christmas hymn the Church of England allowed in church, where otherwise only psalms were sung.", key: "G", ch: "G, C, D, Em" },
    "o-tree": { t: "O Christmas Tree", s: "A German folk song, “O Tannenbaum”. Ernst Anschütz wrote the best-known German words in 1824. The English words are a traditional translation.", key: "C", ch: "C, F, G" },
    "midnight-clear": { t: "It Came Upon the Midnight Clear", s: "Edmund Sears, a minister in Massachusetts, wrote the words in 1849. In America it is sung to a tune by Richard Storrs Willis; in Britain, to one arranged by Arthur Sullivan.", key: "C", ch: "C, F, G, D" },
    "holly-ivy": { t: "The Holly and the Ivy", s: "A traditional English carol. The words were printed on broadsides in the early 1700s; Cecil Sharp collected the tune we sing in 1909.", key: "G", ch: "G, C, D, Em" },
    "wenceslas": { t: "Good King Wenceslas", s: "John Mason Neale wrote the words in 1853, set to a spring carol tune printed in 1582. Wenceslas was a real duke of Bohemia in the 900s; the Feast of Stephen is 26 December.", key: "G", ch: "G, C, D, Em" },
    "housetop": { t: "Up on the Housetop", s: "Benjamin Hanby wrote it in about 1864. It is one of the first songs about Santa Claus and his sleigh on the roof.", key: "C", ch: "C, F, G" },
    "jolly-nick": { t: "Jolly Old Saint Nicholas", s: "The words come from a poem by Emily Huntington Miller, printed in 1865. The tune, probably by James R. Murray, was published in 1874.", key: "C", ch: "C, F, G, Am" },
    "three-ships": { t: "I Saw Three Ships", s: "A traditional English carol, printed by William Sandys in 1833. Its cheerful dancing rhythm makes it a favourite for singing in a round of friends.", key: "G", ch: "G, C, D" },
    "wassail": { t: "Here We Come A-Wassailing", s: "A traditional English carol for going door to door at Christmas and New Year, in print by 1868. “Wassail” comes from an old greeting meaning “be well”.", key: "G", ch: "G, C, D, Em" }
  },
  /* Name That Tune answers for the host phone (same public-domain list as the tablet game). */
  TUNES: ["Jingle Bells", "Silent Night", "Deck the Halls", "We Wish You a Merry Christmas", "Joy to the World", "O Christmas Tree",
    "The First Noel", "Hark! The Herald Angels Sing", "Good King Wenceslas", "O Come, All Ye Faithful", "Away in a Manger",
    "O Little Town of Bethlehem", "Angels We Have Heard on High", "God Rest Ye Merry Gentlemen", "What Child Is This?", "O Holy Night"],
  /* Traditional, public-domain texts only. A second item of 1 marks a refrain.
     Every standard verse, from pre-1929 hymnals and carol books. */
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
      ["Where children pure and happy\nPray to the blessèd Child,\nWhere misery cries out to Thee,\nSon of the mother mild;\nWhere charity stands watching\nAnd faith holds wide the door,\nThe dark night wakes, the glory breaks,\nAnd Christmas comes once more."],
      ["O holy Child of Bethlehem!\nDescend to us, we pray;\nCast out our sin and enter in,\nBe born in us today.\nWe hear the Christmas angels\nThe great glad tidings tell;\nO come to us, abide with us,\nOur Lord Emmanuel!"]]],
    ["hark", [
      ["Hark! the herald angels sing,\n“Glory to the newborn King;\nPeace on earth, and mercy mild,\nGod and sinners reconciled!”\nJoyful, all ye nations, rise,\nJoin the triumph of the skies;\nWith the angelic host proclaim,\n“Christ is born in Bethlehem!”"],
      ["Hark! the herald angels sing,\n“Glory to the newborn King!”", 1],
      ["Christ, by highest heaven adored;\nChrist, the everlasting Lord;\nLate in time, behold Him come,\nOffspring of the Virgin’s womb:\nVeiled in flesh the Godhead see;\nHail the incarnate Deity,\nPleased as man with men to dwell,\nJesus, our Emmanuel."],
      ["Hark! the herald angels sing,\n“Glory to the newborn King!”", 1],
      ["Hail the heaven-born Prince of Peace!\nHail the Sun of Righteousness!\nLight and life to all He brings,\nRisen with healing in His wings.\nMild He lays His glory by,\nBorn that man no more may die,\nBorn to raise the sons of earth,\nBorn to give them second birth."],
      ["Hark! the herald angels sing,\n“Glory to the newborn King!”", 1],
      ["Come, Desire of nations, come,\nFix in us Thy humble home;\nRise, the woman’s conquering Seed,\nBruise in us the serpent’s head.\nAdam’s likeness now efface,\nStamp Thine image in its place:\nSecond Adam from above,\nReinstate us in Thy love."],
      ["Hark! the herald angels sing,\n“Glory to the newborn King!”", 1]]],
    ["angels", [
      ["Angels we have heard on high\nSweetly singing o’er the plains,\nAnd the mountains in reply\nEchoing their joyous strains."],
      ["Gloria, in excelsis Deo!\nGloria, in excelsis Deo!", 1],
      ["Shepherds, why this jubilee?\nWhy your joyous strains prolong?\nWhat the gladsome tidings be\nWhich inspire your heavenly song?"],
      ["Gloria, in excelsis Deo!\nGloria, in excelsis Deo!", 1],
      ["Come to Bethlehem and see\nHim whose birth the angels sing;\nCome, adore on bended knee,\nChrist the Lord, the newborn King."],
      ["Gloria, in excelsis Deo!\nGloria, in excelsis Deo!", 1],
      ["See Him in a manger laid,\nWhom the choirs of angels praise;\nMary, Joseph, lend your aid,\nWhile our hearts in love we raise."],
      ["Gloria, in excelsis Deo!\nGloria, in excelsis Deo!", 1]]],
    ["first-noel", [
      ["The first Noel the angel did say\nWas to certain poor shepherds in fields as they lay;\nIn fields where they lay keeping their sheep,\nOn a cold winter’s night that was so deep."],
      ["Noel, Noel, Noel, Noel,\nBorn is the King of Israel.", 1],
      ["They looked up and saw a star\nShining in the east, beyond them far;\nAnd to the earth it gave great light,\nAnd so it continued both day and night."],
      ["Noel, Noel, Noel, Noel,\nBorn is the King of Israel.", 1],
      ["And by the light of that same star\nThree wise men came from country far;\nTo seek for a king was their intent,\nAnd to follow the star wherever it went."],
      ["Noel, Noel, Noel, Noel,\nBorn is the King of Israel.", 1],
      ["This star drew nigh to the north-west,\nO’er Bethlehem it took its rest,\nAnd there it did both stop and stay,\nRight over the place where Jesus lay."],
      ["Noel, Noel, Noel, Noel,\nBorn is the King of Israel.", 1],
      ["Then entered in those wise men three,\nFull reverently upon their knee,\nAnd offered there, in His presence,\nTheir gold, and myrrh, and frankincense."],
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
      ["O tidings of comfort and joy,\nComfort and joy,\nO tidings of comfort and joy!", 1],
      ["“Fear not then,” said the Angel, “Let nothing you affright;\nThis day is born a Saviour of a pure Virgin bright,\nTo free all those who trust in Him from Satan’s power and might.”"],
      ["O tidings of comfort and joy,\nComfort and joy,\nO tidings of comfort and joy!", 1],
      ["The Shepherds at those tidings rejoicèd much in mind,\nAnd left their flocks a-feeding in tempest, storm and wind,\nAnd went to Bethlehem straightway, the Son of God to find."],
      ["O tidings of comfort and joy,\nComfort and joy,\nO tidings of comfort and joy!", 1],
      ["And when they came to Bethlehem where our dear Saviour lay,\nThey found Him in a manger where oxen feed on hay;\nHis Mother Mary kneeling down, unto the Lord did pray."],
      ["O tidings of comfort and joy,\nComfort and joy,\nO tidings of comfort and joy!", 1],
      ["Now to the Lord sing praises, all you within this place,\nAnd with true love and brotherhood each other now embrace;\nThis holy tide of Christmas all other doth deface."],
      ["O tidings of comfort and joy,\nComfort and joy,\nO tidings of comfort and joy!", 1]]],
    ["o-holy", [
      ["O holy night! The stars are brightly shining,\nIt is the night of the dear Savior’s birth.\nLong lay the world in sin and error pining,\nTill He appeared and the soul felt its worth.\nA thrill of hope the weary world rejoices,\nFor yonder breaks a new and glorious morn."],
      ["Fall on your knees! Oh, hear the angel voices!\nO night divine, O night when Christ was born;\nO night divine, O night, O night divine!", 1],
      ["Led by the light of Faith serenely beaming,\nWith glowing hearts by His cradle we stand.\nSo led by light of a star sweetly gleaming,\nHere came the Wise Men from Orient land.\nThe King of kings lay thus in lowly manger,\nIn all our trials born to be our friend."],
      ["He knows our need, to our weakness is no stranger,\nBehold your King! Before Him lowly bend!\nBehold your King, before Him lowly bend!", 1],
      ["Truly He taught us to love one another;\nHis law is love and His gospel is peace.\nChains shall He break, for the slave is our brother,\nAnd in His name all oppression shall cease.\nSweet hymns of joy in grateful chorus raise we,\nLet all within us praise His holy name."],
      ["Christ is the Lord! O praise His Name forever,\nHis power and glory evermore proclaim!\nO night divine, O night, O night divine!", 1]]],
    ["what-child", [
      ["What child is this, who, laid to rest,\nOn Mary’s lap is sleeping?\nWhom angels greet with anthems sweet,\nWhile shepherds watch are keeping?"],
      ["This, this is Christ the King,\nWhom shepherds guard and angels sing;\nHaste, haste to bring Him laud,\nThe babe, the son of Mary.", 1],
      ["Why lies He in such mean estate\nWhere ox and ass are feeding?\nGood Christian, fear: for sinners here\nThe silent Word is pleading."],
      ["So bring Him incense, gold, and myrrh,\nCome, peasant, king, to own Him;\nThe King of kings salvation brings,\nLet loving hearts enthrone Him."]]],
    ["auld-lang-syne", [
      ["Should auld acquaintance be forgot,\nAnd never brought to mind?\nShould auld acquaintance be forgot,\nAnd auld lang syne?"],
      ["For auld lang syne, my dear,\nFor auld lang syne,\nWe’ll tak a cup o’ kindness yet,\nFor auld lang syne.", 1],
      ["And surely ye’ll be your pint-stowp!\nAnd surely I’ll be mine!\nAnd we’ll tak a cup o’ kindness yet,\nFor auld lang syne."],
      ["For auld lang syne, my dear,\nFor auld lang syne,\nWe’ll tak a cup o’ kindness yet,\nFor auld lang syne.", 1],
      ["We twa hae run about the braes,\nAnd pou’d the gowans fine;\nBut we’ve wander’d mony a weary fit,\nSin’ auld lang syne."],
      ["For auld lang syne, my dear,\nFor auld lang syne,\nWe’ll tak a cup o’ kindness yet,\nFor auld lang syne.", 1],
      ["We twa hae paidl’d in the burn,\nFrae morning sun till dine;\nBut seas between us braid hae roar’d\nSin’ auld lang syne."],
      ["For auld lang syne, my dear,\nFor auld lang syne,\nWe’ll tak a cup o’ kindness yet,\nFor auld lang syne.", 1],
      ["And there’s a hand, my trusty fiere!\nAnd gie’s a hand o’ thine!\nAnd we’ll tak a right gude-willie waught,\nFor auld lang syne."],
      ["For auld lang syne, my dear,\nFor auld lang syne,\nWe’ll tak a cup o’ kindness yet,\nFor auld lang syne.", 1]]],
    ["twelve-days", [
      ["On the first day of Christmas\nMy true love gave to me:\nA partridge in a pear tree."],
      ["On the second day of Christmas\nMy true love gave to me:\nTwo turtle doves,\nAnd a partridge in a pear tree."],
      ["On the third day of Christmas\nMy true love gave to me:\nThree French hens,\nTwo turtle doves,\nAnd a partridge in a pear tree."],
      ["On the fourth day of Christmas\nMy true love gave to me:\nFour calling birds,\nThree French hens,\nTwo turtle doves,\nAnd a partridge in a pear tree."],
      ["On the fifth day of Christmas\nMy true love gave to me:\nFive gold rings,\nFour calling birds,\nThree French hens,\nTwo turtle doves,\nAnd a partridge in a pear tree."],
      ["On the sixth day of Christmas\nMy true love gave to me:\nSix geese a-laying,\nFive gold rings,\nFour calling birds,\nThree French hens,\nTwo turtle doves,\nAnd a partridge in a pear tree."],
      ["On the seventh day of Christmas\nMy true love gave to me:\nSeven swans a-swimming,\nSix geese a-laying,\nFive gold rings,\nFour calling birds,\nThree French hens,\nTwo turtle doves,\nAnd a partridge in a pear tree."],
      ["On the eighth day of Christmas\nMy true love gave to me:\nEight maids a-milking,\nSeven swans a-swimming,\nSix geese a-laying,\nFive gold rings,\nFour calling birds,\nThree French hens,\nTwo turtle doves,\nAnd a partridge in a pear tree."],
      ["On the ninth day of Christmas\nMy true love gave to me:\nNine ladies dancing,\nEight maids a-milking,\nSeven swans a-swimming,\nSix geese a-laying,\nFive gold rings,\nFour calling birds,\nThree French hens,\nTwo turtle doves,\nAnd a partridge in a pear tree."],
      ["On the tenth day of Christmas\nMy true love gave to me:\nTen lords a-leaping,\nNine ladies dancing,\nEight maids a-milking,\nSeven swans a-swimming,\nSix geese a-laying,\nFive gold rings,\nFour calling birds,\nThree French hens,\nTwo turtle doves,\nAnd a partridge in a pear tree."],
      ["On the eleventh day of Christmas\nMy true love gave to me:\nEleven pipers piping,\nTen lords a-leaping,\nNine ladies dancing,\nEight maids a-milking,\nSeven swans a-swimming,\nSix geese a-laying,\nFive gold rings,\nFour calling birds,\nThree French hens,\nTwo turtle doves,\nAnd a partridge in a pear tree."],
      ["On the twelfth day of Christmas\nMy true love gave to me:\nTwelve drummers drumming,\nEleven pipers piping,\nTen lords a-leaping,\nNine ladies dancing,\nEight maids a-milking,\nSeven swans a-swimming,\nSix geese a-laying,\nFive gold rings,\nFour calling birds,\nThree French hens,\nTwo turtle doves,\nAnd a partridge in a pear tree."]]],
    ["jingle", [
      ["Dashing through the snow\nIn a one-horse open sleigh,\nO’er the fields we go,\nLaughing all the way;\nBells on bob-tail ring,\nMaking spirits bright;\nWhat fun it is to ride and sing\nA sleighing song tonight!"],
      ["Jingle bells, jingle bells,\nJingle all the way!\nOh, what fun it is to ride\nIn a one-horse open sleigh, hey!\nJingle bells, jingle bells,\nJingle all the way!\nOh, what fun it is to ride\nIn a one-horse open sleigh!", 1],
      ["A day or two ago\nI thought I’d take a ride,\nAnd soon Miss Fanny Bright\nWas seated by my side;\nThe horse was lean and lank,\nMisfortune seemed his lot;\nHe got into a drifted bank,\nAnd we, we got upsot."],
      ["Jingle bells, jingle bells,\nJingle all the way!\nOh, what fun it is to ride\nIn a one-horse open sleigh, hey!\nJingle bells, jingle bells,\nJingle all the way!\nOh, what fun it is to ride\nIn a one-horse open sleigh!", 1],
      ["A day or two ago,\nThe story I must tell,\nI went out on the snow\nAnd on my back I fell;\nA gent was riding by\nIn a one-horse open sleigh;\nHe laughed as there I sprawling lie,\nBut quickly drove away."],
      ["Jingle bells, jingle bells,\nJingle all the way!\nOh, what fun it is to ride\nIn a one-horse open sleigh, hey!\nJingle bells, jingle bells,\nJingle all the way!\nOh, what fun it is to ride\nIn a one-horse open sleigh!", 1],
      ["Now the ground is white,\nGo it while you’re young;\nTake the girls tonight,\nAnd sing this sleighing song;\nJust get a bob-tailed bay,\nTwo-forty as his speed;\nHitch him to an open sleigh,\nAnd crack! you’ll take the lead."],
      ["Jingle bells, jingle bells,\nJingle all the way!\nOh, what fun it is to ride\nIn a one-horse open sleigh, hey!\nJingle bells, jingle bells,\nJingle all the way!\nOh, what fun it is to ride\nIn a one-horse open sleigh!", 1]]],
    ["deck", [
      ["Deck the halls with boughs of holly,\nFa la la la la, la la la la!\n’Tis the season to be jolly,\nFa la la la la, la la la la!\nDon we now our gay apparel,\nFa la la, la la la, la la la!\nTroll the ancient Yuletide carol,\nFa la la la la, la la la la!"],
      ["See the blazing Yule before us,\nFa la la la la, la la la la!\nStrike the harp and join the chorus,\nFa la la la la, la la la la!\nFollow me in merry measure,\nFa la la, la la la, la la la!\nWhile I tell of Yuletide treasure,\nFa la la la la, la la la la!"],
      ["Fast away the old year passes,\nFa la la la la, la la la la!\nHail the new, ye lads and lasses,\nFa la la la la, la la la la!\nSing we joyous, all together,\nFa la la, la la la, la la la!\nHeedless of the wind and weather,\nFa la la la la, la la la la!"]]],
    ["o-come-faithful", [
      ["O come, all ye faithful,\nJoyful and triumphant,\nO come ye, O come ye to Bethlehem;\nCome and behold Him,\nBorn the King of angels;"],
      ["O come, let us adore Him,\nO come, let us adore Him,\nO come, let us adore Him,\nChrist the Lord.", 1],
      ["God of God,\nLight of Light,\nLo, He abhors not the Virgin’s womb;\nVery God,\nBegotten, not created;"],
      ["O come, let us adore Him,\nO come, let us adore Him,\nO come, let us adore Him,\nChrist the Lord.", 1],
      ["See how the shepherds,\nSummoned to His cradle,\nLeaving their flocks, draw nigh to gaze;\nWe too will thither\nBend our joyful footsteps;"],
      ["O come, let us adore Him,\nO come, let us adore Him,\nO come, let us adore Him,\nChrist the Lord.", 1],
      ["Lo, star-led chieftains,\nMagi, Christ adoring,\nOffer Him incense, gold, and myrrh;\nWe to the Christ Child\nBring our hearts’ oblations;"],
      ["O come, let us adore Him,\nO come, let us adore Him,\nO come, let us adore Him,\nChrist the Lord.", 1],
      ["Sing, choirs of angels,\nSing in exultation,\nSing, all ye citizens of heaven above!\nGlory to God\nIn the highest;"],
      ["O come, let us adore Him,\nO come, let us adore Him,\nO come, let us adore Him,\nChrist the Lord.", 1],
      ["Yea, Lord, we greet Thee,\nBorn this happy morning;\nJesus, to Thee be glory given;\nWord of the Father,\nNow in flesh appearing;"],
      ["O come, let us adore Him,\nO come, let us adore Him,\nO come, let us adore Him,\nChrist the Lord.", 1]]],
    ["three-kings", [
      ["We three kings of Orient are;\nBearing gifts we traverse afar,\nField and fountain, moor and mountain,\nFollowing yonder star."],
      ["O star of wonder, star of night,\nStar with royal beauty bright,\nWestward leading, still proceeding,\nGuide us to thy perfect light.", 1],
      ["Born a King on Bethlehem’s plain,\nGold I bring to crown Him again,\nKing forever, ceasing never,\nOver us all to reign."],
      ["O star of wonder, star of night,\nStar with royal beauty bright,\nWestward leading, still proceeding,\nGuide us to thy perfect light.", 1],
      ["Frankincense to offer have I;\nIncense owns a Deity nigh;\nPrayer and praising, all men raising,\nWorship Him, God on high."],
      ["O star of wonder, star of night,\nStar with royal beauty bright,\nWestward leading, still proceeding,\nGuide us to thy perfect light.", 1],
      ["Myrrh is mine; its bitter perfume\nBreathes a life of gathering gloom;\nSorrowing, sighing, bleeding, dying,\nSealed in the stone-cold tomb."],
      ["O star of wonder, star of night,\nStar with royal beauty bright,\nWestward leading, still proceeding,\nGuide us to thy perfect light.", 1],
      ["Glorious now behold Him arise;\nKing and God and Sacrifice;\nAlleluia, Alleluia,\nSounds through the earth and skies."],
      ["O star of wonder, star of night,\nStar with royal beauty bright,\nWestward leading, still proceeding,\nGuide us to thy perfect light.", 1]]],
    ["ding-dong", [
      ["Ding dong merrily on high,\nIn heav’n the bells are ringing:\nDing dong! verily the sky\nIs riv’n with angel singing."],
      ["Gloria, Hosanna in excelsis!", 1],
      ["E’en so here below, below,\nLet steeple bells be swungen,\nAnd “Io, io, io!”\nBy priest and people sungen."],
      ["Gloria, Hosanna in excelsis!", 1],
      ["Pray you, dutifully prime\nYour matin chime, ye ringers;\nMay you beautifully rime\nYour evetime song, ye singers."],
      ["Gloria, Hosanna in excelsis!", 1]]],
    ["emmanuel", [
      ["O come, O come, Emmanuel,\nAnd ransom captive Israel,\nThat mourns in lonely exile here\nUntil the Son of God appear."],
      ["Rejoice! Rejoice! Emmanuel\nShall come to thee, O Israel.", 1],
      ["O come, thou Wisdom from on high,\nWho orderest all things mightily;\nTo us the path of knowledge show,\nAnd teach us in her ways to go."],
      ["Rejoice! Rejoice! Emmanuel\nShall come to thee, O Israel.", 1],
      ["O come, thou Rod of Jesse, free\nThine own from Satan’s tyranny;\nFrom depths of hell thy people save,\nAnd give them victory o’er the grave."],
      ["Rejoice! Rejoice! Emmanuel\nShall come to thee, O Israel.", 1],
      ["O come, thou Dayspring, come and cheer\nOur spirits by thine advent here;\nDisperse the gloomy clouds of night,\nAnd death’s dark shadows put to flight."],
      ["Rejoice! Rejoice! Emmanuel\nShall come to thee, O Israel.", 1],
      ["O come, thou Key of David, come,\nAnd open wide our heavenly home;\nMake safe the way that leads on high,\nAnd close the path to misery."],
      ["Rejoice! Rejoice! Emmanuel\nShall come to thee, O Israel.", 1],
      ["O come, O come, thou Lord of might,\nWho to thy tribes, on Sinai’s height,\nIn ancient times didst give the law\nIn cloud, and majesty, and awe."],
      ["Rejoice! Rejoice! Emmanuel\nShall come to thee, O Israel.", 1],
      ["O come, Desire of nations, bind\nAll peoples in one heart and mind;\nBid envy, strife and quarrels cease;\nFill the whole world with heaven’s peace."],
      ["Rejoice! Rejoice! Emmanuel\nShall come to thee, O Israel.", 1]]],
    ["go-tell", [
      ["While shepherds kept their watching\nO’er silent flocks by night,\nBehold, throughout the heavens\nThere shone a holy light."],
      ["Go, tell it on the mountain,\nOver the hills and everywhere;\nGo, tell it on the mountain\nThat Jesus Christ is born.", 1],
      ["The shepherds feared and trembled\nWhen lo! above the earth\nRang out the angel chorus\nThat hailed our Saviour’s birth."],
      ["Go, tell it on the mountain,\nOver the hills and everywhere;\nGo, tell it on the mountain\nThat Jesus Christ is born.", 1],
      ["Down in a lowly manger\nThe humble Christ was born,\nAnd God sent us salvation\nThat blessed Christmas morn."],
      ["Go, tell it on the mountain,\nOver the hills and everywhere;\nGo, tell it on the mountain\nThat Jesus Christ is born.", 1]]],
    ["while-shepherds", [
      ["While shepherds watched their flocks by night,\nAll seated on the ground,\nThe angel of the Lord came down,\nAnd glory shone around."],
      ["“Fear not,” said he (for mighty dread\nHad seized their troubled mind);\n“Glad tidings of great joy I bring\nTo you and all mankind."],
      ["“To you, in David’s town, this day\nIs born of David’s line\nA Saviour, who is Christ the Lord;\nAnd this shall be the sign:"],
      ["“The heavenly Babe you there shall find\nTo human view displayed,\nAll meanly wrapped in swathing bands,\nAnd in a manger laid.”"],
      ["Thus spake the seraph; and forthwith\nAppeared a shining throng\nOf angels praising God, who thus\nAddressed their joyful song:"],
      ["“All glory be to God on high,\nAnd to the earth be peace;\nGood will henceforth from heaven to men\nBegin and never cease.”"]]],
    ["o-tree", [
      ["O Christmas tree, O Christmas tree,\nHow lovely are thy branches!\nO Christmas tree, O Christmas tree,\nHow lovely are thy branches!\nNot only green when summer’s here,\nBut also when ’tis cold and drear.\nO Christmas tree, O Christmas tree,\nHow lovely are thy branches!"],
      ["O Christmas tree, O Christmas tree,\nOf all the trees most lovely;\nO Christmas tree, O Christmas tree,\nOf all the trees most lovely.\nEach year you bring to me delight,\nGleaming in the Christmas night.\nO Christmas tree, O Christmas tree,\nOf all the trees most lovely."],
      ["O Christmas tree, O Christmas tree,\nThy leaves will teach me also\nThat hope and love and faithfulness\nAre precious things I can possess.\nO Christmas tree, O Christmas tree,\nThy leaves will teach me also."]]],
    ["midnight-clear", [
      ["It came upon the midnight clear,\nThat glorious song of old,\nFrom angels bending near the earth\nTo touch their harps of gold:\n“Peace on the earth, good will to men,\nFrom heaven’s all-gracious King.”\nThe world in solemn stillness lay\nTo hear the angels sing."],
      ["Still through the cloven skies they come,\nWith peaceful wings unfurled,\nAnd still their heavenly music floats\nO’er all the weary world;\nAbove its sad and lowly plains\nThey bend on hovering wing,\nAnd ever o’er its Babel sounds\nThe blessed angels sing."],
      ["Yet with the woes of sin and strife\nThe world has suffered long;\nBeneath the angel-strain have rolled\nTwo thousand years of wrong;\nAnd man, at war with man, hears not\nThe love-song which they bring:\nO hush the noise, ye men of strife,\nAnd hear the angels sing!"],
      ["And ye, beneath life’s crushing load,\nWhose forms are bending low,\nWho toil along the climbing way\nWith painful steps and slow,\nLook now! for glad and golden hours\nCome swiftly on the wing:\nO rest beside the weary road,\nAnd hear the angels sing!"],
      ["For lo! the days are hastening on,\nBy prophet bards foretold,\nWhen with the ever-circling years\nComes round the age of gold;\nWhen peace shall over all the earth\nIts ancient splendors fling,\nAnd the whole world give back the song\nWhich now the angels sing."]]],
    ["holly-ivy", [
      ["The holly and the ivy,\nWhen they are both full grown,\nOf all the trees that are in the wood,\nThe holly bears the crown:"],
      ["O the rising of the sun,\nAnd the running of the deer,\nThe playing of the merry organ,\nSweet singing in the choir.", 1],
      ["The holly bears a blossom\nAs white as the lily flower,\nAnd Mary bore sweet Jesus Christ\nTo be our sweet Saviour:"],
      ["O the rising of the sun,\nAnd the running of the deer,\nThe playing of the merry organ,\nSweet singing in the choir.", 1],
      ["The holly bears a berry\nAs red as any blood,\nAnd Mary bore sweet Jesus Christ\nTo do poor sinners good:"],
      ["O the rising of the sun,\nAnd the running of the deer,\nThe playing of the merry organ,\nSweet singing in the choir.", 1],
      ["The holly bears a prickle\nAs sharp as any thorn,\nAnd Mary bore sweet Jesus Christ\nOn Christmas Day in the morn:"],
      ["O the rising of the sun,\nAnd the running of the deer,\nThe playing of the merry organ,\nSweet singing in the choir.", 1],
      ["The holly bears a bark\nAs bitter as any gall,\nAnd Mary bore sweet Jesus Christ\nFor to redeem us all:"],
      ["O the rising of the sun,\nAnd the running of the deer,\nThe playing of the merry organ,\nSweet singing in the choir.", 1],
      ["The holly and the ivy,\nWhen they are both full grown,\nOf all the trees that are in the wood,\nThe holly bears the crown:"],
      ["O the rising of the sun,\nAnd the running of the deer,\nThe playing of the merry organ,\nSweet singing in the choir.", 1]]],
    ["wenceslas", [
      ["Good King Wenceslas looked out\nOn the Feast of Stephen,\nWhen the snow lay round about,\nDeep and crisp and even;\nBrightly shone the moon that night,\nThough the frost was cruel,\nWhen a poor man came in sight,\nGath’ring winter fuel."],
      ["“Hither, page, and stand by me,\nIf thou know’st it, telling,\nYonder peasant, who is he?\nWhere and what his dwelling?”\n“Sire, he lives a good league hence,\nUnderneath the mountain;\nRight against the forest fence,\nBy Saint Agnes’ fountain.”"],
      ["“Bring me flesh, and bring me wine,\nBring me pine logs hither:\nThou and I will see him dine,\nWhen we bear them thither.”\nPage and monarch, forth they went,\nForth they went together;\nThrough the rude wind’s wild lament\nAnd the bitter weather."],
      ["“Sire, the night is darker now,\nAnd the wind blows stronger;\nFails my heart, I know not how;\nI can go no longer.”\n“Mark my footsteps, good my page;\nTread thou in them boldly:\nThou shalt find the winter’s rage\nFreeze thy blood less coldly.”"],
      ["In his master’s steps he trod,\nWhere the snow lay dinted;\nHeat was in the very sod\nWhich the saint had printed.\nTherefore, Christian men, be sure,\nWealth or rank possessing,\nYe who now will bless the poor,\nShall yourselves find blessing."]]],
    ["housetop", [
      ["Up on the housetop reindeer pause,\nOut jumps good old Santa Claus;\nDown through the chimney with lots of toys,\nAll for the little ones’ Christmas joys."],
      ["Ho, ho, ho! Who wouldn’t go?\nHo, ho, ho! Who wouldn’t go?\nUp on the housetop, click, click, click,\nDown through the chimney with good Saint Nick.", 1],
      ["First comes the stocking of little Nell;\nOh, dear Santa, fill it well;\nGive her a dolly that laughs and cries,\nOne that will open and shut her eyes."],
      ["Ho, ho, ho! Who wouldn’t go?\nHo, ho, ho! Who wouldn’t go?\nUp on the housetop, click, click, click,\nDown through the chimney with good Saint Nick.", 1],
      ["Next comes the stocking of little Will;\nOh, just see what a glorious fill!\nHere is a hammer and lots of tacks,\nAlso a ball and a whip that cracks."],
      ["Ho, ho, ho! Who wouldn’t go?\nHo, ho, ho! Who wouldn’t go?\nUp on the housetop, click, click, click,\nDown through the chimney with good Saint Nick.", 1]]],
    ["jolly-nick", [
      ["Jolly old Saint Nicholas,\nLean your ear this way!\nDon’t you tell a single soul\nWhat I’m going to say;\nChristmas Eve is coming soon;\nNow, you dear old man,\nWhisper what you’ll bring to me;\nTell me if you can."],
      ["When the clock is striking twelve,\nWhen I’m fast asleep,\nDown the chimney broad and black,\nWith your pack you’ll creep;\nAll the stockings you will find\nHanging in a row;\nMine will be the shortest one,\nYou’ll be sure to know."],
      ["Johnny wants a pair of skates;\nSusy wants a sled;\nNellie wants a picture book,\nYellow, blue and red;\nNow I think I’ll leave to you\nWhat to give the rest;\nChoose for me, dear Santa Claus,\nYou will know the best."]]],
    ["three-ships", [
      ["I saw three ships come sailing in,\nOn Christmas Day, on Christmas Day,\nI saw three ships come sailing in,\nOn Christmas Day in the morning."],
      ["And what was in those ships all three,\nOn Christmas Day, on Christmas Day?\nAnd what was in those ships all three,\nOn Christmas Day in the morning?"],
      ["Our Saviour Christ and his lady,\nOn Christmas Day, on Christmas Day,\nOur Saviour Christ and his lady,\nOn Christmas Day in the morning."],
      ["And all the bells on earth shall ring,\nOn Christmas Day, on Christmas Day,\nAnd all the bells on earth shall ring,\nOn Christmas Day in the morning."],
      ["And all the angels in heaven shall sing,\nOn Christmas Day, on Christmas Day,\nAnd all the angels in heaven shall sing,\nOn Christmas Day in the morning."],
      ["And all the souls on earth shall sing,\nOn Christmas Day, on Christmas Day,\nAnd all the souls on earth shall sing,\nOn Christmas Day in the morning."],
      ["Then let us all rejoice again,\nOn Christmas Day, on Christmas Day,\nThen let us all rejoice again,\nOn Christmas Day in the morning."]]],
    ["wassail", [
      ["Here we come a-wassailing\nAmong the leaves so green;\nHere we come a-wand’ring\nSo fair to be seen."],
      ["Love and joy come to you,\nAnd to you your wassail too,\nAnd God bless you, and send you\nA happy New Year,\nAnd God send you a happy New Year.", 1],
      ["We are not daily beggars\nThat beg from door to door,\nBut we are neighbours’ children\nWhom you have seen before."],
      ["Love and joy come to you,\nAnd to you your wassail too,\nAnd God bless you, and send you\nA happy New Year,\nAnd God send you a happy New Year.", 1],
      ["Good master and good mistress,\nAs you sit by the fire,\nPray think of us poor children\nWho wander in the mire."],
      ["Love and joy come to you,\nAnd to you your wassail too,\nAnd God bless you, and send you\nA happy New Year,\nAnd God send you a happy New Year.", 1],
      ["We have got a little purse\nOf stretching leather skin;\nWe want a little of your money\nTo line it well within."],
      ["Love and joy come to you,\nAnd to you your wassail too,\nAnd God bless you, and send you\nA happy New Year,\nAnd God send you a happy New Year.", 1],
      ["Bring us out a table,\nAnd spread it with a cloth;\nBring us out a mouldy cheese,\nAnd some of your Christmas loaf."],
      ["Love and joy come to you,\nAnd to you your wassail too,\nAnd God bless you, and send you\nA happy New Year,\nAnd God send you a happy New Year.", 1],
      ["God bless the master of this house,\nLikewise the mistress too,\nAnd all the little children\nThat round the table go."],
      ["Love and joy come to you,\nAnd to you your wassail too,\nAnd God bless you, and send you\nA happy New Year,\nAnd God send you a happy New Year.", 1]]]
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
  /* The afterglow: guests keep reacting for AFTER_DAYS more days after the event day (the server's EVENT_AFTER_DAYS
   * sends the real last day as afterEnd; the host can end it early). */
  C.AFTER_DAYS = 7;
  /* Favourite moments of the day, for the afterglow vote. Never a player: nothing ranks the young performers.
   * Keep the count in step with MOMENTS in src/core.js. */
  C.MOMENTS = ["The BBQ feast", "The recital", "Name That Tune", "The carol sing-along", "The star lucky draw", "Hanging baubles on the tree"];
  /* C.LOCKED: the server says the afterglow is over and the room is locked (the hosts keep the archive). */
  C.afterEnd = function () { return C.AFTER_END || nextDays(C.EVENT_DAY, C.AFTER_DAYS); };
  /* the Encore's day prompts, shared by the phones (Now) and the TV loop: today's bauble challenge and carol of the day */
  C.CHALLENGES = [
    "Pick your favourite moment of Saturday",
    "Leave a kind note for one of the players",
    "Add a photo from Saturday to the gallery",
    "Write a short review: what did you like most?",
    "Give a heart to the photos you love",
    "Hang your gold-ribbon bauble on the tree",
    "Save a picture of our tree to keep"
  ];
  C.glowDay = function () { var a = Date.parse(C.EVENT_DAY + "T12:00:00Z"), b = Date.parse((C.testClock || eat)().day + "T12:00:00Z"); return Math.max(0, Math.round((b - a) / 86400000) - 1); };
  C.challenge = function () { return C.CHALLENGES[C.glowDay() % C.CHALLENGES.length]; };
  C.carolOfDay = function () { var L = C.LYR; if (!L || !L.length) return null; var c = L[(C.glowDay() * 5) % L.length]; return { key: c[0], title: C.PIECE[c[0]].t, verse: c[1][0][0] }; };
  C.inAfterglow = function (day) { day = day || (C.testClock || eat)().day; return day > C.EVENT_DAY && day <= C.afterEnd(); };
  C.shortDay = function (d) { try { return new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).replace(",", ""); } catch (e) { return d; } };
  C.dayName = function (d) { try { return new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }); } catch (e) { return d; } };
  C.WRAP_MIN = 18 * 60; // from 6:00 PM on the day it is the thank-you, whatever the marker says
  function nextDay(d) { var x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); }
  function nextDays(d, n) { var x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
  /* now: the host's marker (-1 not started, 0..N-1 a player, N sing-along, N+1 finished).
   * opts.practice: the host's own practice before the day, so the date is ignored. */
  C.stage = function (now, opts) {
    var N = C.PERF.length, t = (C.testClock || eat)(), first = C.PERF[0].name, practice = opts && opts.practice;
    var thanks = { kind: "end", ribbon: "Thank you for coming", label: "That’s a wrap", name: "Merry Christmas, and thank you!", next: "Save your tree picture on the Tree tab, and players can save their notes on More." };
    if (!practice) {
      if (t.day > C.EVENT_DAY && t.day <= C.afterEnd() && !C.LOCKED) return { kind: "glow", ribbon: "Encore until " + C.shortDay(C.afterEnd()), label: "Encore · until " + C.dayName(C.afterEnd()), name: "Thanks for joining. Relive it!",
        next: "Encore: keep sharing until the end of " + C.dayName(C.afterEnd()) + ". Photos, notes, baubles and games are all still here." };
      if (t.day > C.EVENT_DAY || C.LOCKED) return { kind: "after", ribbon: "Thank you for coming", label: "Saturday 12 December 2026", name: "Thank you for coming",
        next: C.LOCKED ? "The Encore has ended. The hosts keep a copy of the tree, notes and photos, with nicknames only. Ask them if you’d like yours removed. Merry Christmas from the Kyakas!"
          : "That was the day. Everything shared here has been cleared. Merry Christmas from the Kyakas!" };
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
