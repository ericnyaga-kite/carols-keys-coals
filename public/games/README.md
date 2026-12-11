# Recital games (RFID stickers + tablets)

Four mixed-age games for *Carols, Keys & Coals*. They are plain static pages with no build step, served by the recital app at `/games/`. Each one takes sticker reads from the JasTap UHF bridge tablet app, and each one also has big on-screen buttons, so the game still runs if the reader plays up on the night.

| Page | Game | Who it's for | Stickers needed |
|---|---|---|---|
| `index.html` | Menu, sticker tester, reader settings | the host | none |
| `quest.html` | **Garden Carol Quest**: hunt the garden for star cards; each holds a line of a mystery carol, and a hot/cold meter guides little ones | walkers to grandparents, one tablet per group | one per star card (4 to 10) |
| `tune.html` | **Name That Tune**: the pianist plays an opening phrase (or the tablet does), first team card on the reader gets to guess | 2 to 4 mixed-age teams | one per team card |
| `charades.html` | **Christmas Charades**: tap a card, the actor sees a secret picture or phrase, 60-second clock | 3 years and up, three age decks | any sticker works; three optional "deck" cards pick the age group |
| `applause.html` | **Room Cheer**: after each piece, people wave their programme sticker at the tablet to cheer; the whole room fills one meter to light a star. Nothing is counted per player or per piece | the whole audience | one per programme |

## How tag reads arrive (JasTap UHF bridge)

Taken from `pi-murmuration/android-uhf-bridge` (branch `claude/kcs-demo-card`, app v1.7), read only. The app is a full-screen WebView that:

- injects `window.JasTapUHF` with `connect()`, `startScan()`, `stopScan()`, `setGateMode(bool)`, `setDedupeWindow(sec)`, `clearDedupeCache()`, `setPower(dBm)`, `setBeep(bool)`, `getStatus()` (JSON string), `writeEpc(hex)`;
- calls `window.onUHFTagScanned(epc, rssi)` for each new tag read. RSSI runs from about −23 dBm (touching) to −65 dBm (far);
- calls `window.onNFCScan(value)` for a phone-style NFC tap, and `window.onUHFEvent(event, data)` for mode changes;
- defaults to gate mode (always scanning) with a **5-minute** dedupe window, made for check-in gates.

`rfid.js` wraps all of this so the games only ever see `CKC.onTag(fn)`. It:

- shortens the dedupe window to 1 to 3 seconds and clears it at the start of each round, or the same team card could not buzz twice in five minutes;
- ignores UHF reads weaker than a signal floor (default −45 dBm, about an arm's length; adjustable on the menu page), so a bag of stickers near the tablet doesn't set things off. Room Cheer allows 8 dB further away, for waving;
- passes every read, near or far, to `CKC.onSignal` for the quest's hot/cold meter;
- also accepts USB or Bluetooth readers that type the tag id and press Enter, and on-screen taps;
- remembers which sticker is which (star 3, team 2, ...) in the tablet's `localStorage` (`ckc-tags`);
- adds a row of pretend stickers when a page is opened with `?sim=1`, for trying the games on a laptop.

## Getting the pages onto the tablet

The bridge app opens `file:///android_asset/www/home.html` by default, but it also accepts any URL in a `pwa_url` intent extra, and the `JasTapUHF` bridge is injected into whatever page it loads. So **no app rebuild is needed**:

```bash
adb shell am start -S -n com.jastap.uhfbridge/.MainActivity --es pwa_url "https://<recital address>/games/index.html"
```

The games live under `public/`, so the recital app's server (the Cloudflare Worker, or `node server.js` at home) serves them at `/games/`. Sign each tablet in once by opening the games page with the passcode and host key, for example `https://<recital address>/games/index.html#code=<PASSCODE>&host=<HOST_KEY>` (use that as the `pwa_url` above). The tablet lands straight on the games, is not counted as a guest, and its game calls are accepted from then on. Stickers are remembered per web address, so set them up from the address you will use on the night.

Each page's script and styles are in its own `.js` and `.css` file (no inline code), because the recital app's Content-Security-Policy only allows files from the site itself.

For the night, the sturdiest option is still to bundle `games/` into the app as `assets/www/ckc/` with a card on `home.html` (as was done for the KCS demo), so the games run without Wi-Fi. That is a change to `pi-murmuration` plus a new APK build, so it waits for Eric's go-ahead. Opened that way, the phone link is simply off.

## Guests' phones (live link)

Each game page loads `/live.js` from the recital app, which defines `window.CKCLive`. `rfid.js` wraps it as `CKC.live(fn)`, which does nothing when `/live.js` isn't there, so the games work the same without the server or without Wi-Fi (calls are queued while offline).

| Game | What goes to the phones |
|---|---|
| Room Cheer | every counted cheer (sticker or button) adds to the one shared room total (`CKCLive.clap`), the same one guests' phones add to; the tablet shows that total. Nothing is counted per player. |
| Name That Tune | *Next tune* opens a 4-way "Which carol is it?" card on the phones; a right buzz adds a point to that team and reveals; *Give up* reveals. Team names and count are sent when changed. Scores shown are the shared ones, including the phones' crowd points. |
| Charades | starting the clock opens a "What are they acting?" card; finishing (guessed, pass or time up) reveals it |
| Garden Carol Quest | stars found and the lines revealed so far |

## Sticker zones (phone stickers and kids' cards)

Guests stick a numbered UHF sticker on their phone (numbers 1 to 99). Children get a numbered plastic card with a sticker (101 to 199), handed back in a box by the door. One tablet stands in each zone and reads them:

| Zone | Page | What it reveals |
|---|---|---|
| 🎹 Piano corner | `zone.html?zone=piano` | the story of a piece the current player is playing (a different piece on each visit); piano facts before the show |
| 🌟 Garden | `zone.html?zone=garden` | your line of the finale carol, *We Wish You a Merry Christmas*. The number decides the line, so six groups form; find the others with your emoji and sing your line together at the sing-along |
| 🔥 Coals and treats | `zone.html?zone=coals` | a secret charade to act out by the fire (picture-word ones for kids' cards). The tablet hides it behind "Tap to see it" |

The reveal text lives in `/zones.js`, shared with the phone app, so the phone and the tablet always say the same thing.

- **Pairing:** in the recital app (Play tab), a guest chooses *I have sticker 17*. When sticker 17 reaches a zone, the tablet says "Jolly Reindeer, check your phone!" and the phone shows the reveal. A parent can add *My kid's card 104* to follow their child's card too.
- **Kids' cards and unpaired stickers:** the reveal shows on the tablet itself.
- **No server or no Wi-Fi:** the tablet still shows every reveal on its own screen.
- **Fallbacks:** each tablet has a number pad (*No sticker? Type your number*), and each zone sign carries a code to type in the phone app (PIANO, STAR, COALS).
- **Repeat reads:** the same number at the same zone counts once every 45 seconds, so lingering by the tablet doesn't keep firing.
- **Numbering the roll:** once, before the night, open `stickers.html` on any tablet and hold the stickers to it in printed order. Press *Kids' cards start at 101* before the cards. The list goes to the recital server, and every zone tablet fetches it when it opens.

Only numbers are stored, wiped at midnight with everything else. Nothing scores or compares the performers. The phone side (pairing, reveal card, typed codes) and the server endpoints are built in the recital app.

**Before the night, test a sticker on a phone:** UHF tags detune on metal and batteries. Stick one on the back of a phone case and check it reads at about a hand's length on the *Test a sticker* box on the menu page. If not, use on-metal UHF tags for phones.

**Kit:** three UHF tablets on stands with power banks, a roll of numbered stickers for phones, about 20 plastic cards with numbered stickers, three zone signs (zone name, "hold your sticker here", and the typed code), and a card-return box by the door.

## Preparing the stickers

- **Quest**: print 6 star cards (one per line of the carol; the emoji on screen tells non-readers which one: 🔔 🕯️ 🎁 🦌 ⛄ 🌟), put a sticker on the back, and in *Set up* press **Scan all in order** and tap them 1 to 6. Hide them in the garden at about knee height, so small children find them too. Choose the carol in *Set up* or type your own lines, such as a carol from the recital programme.
- **Name That Tune**: one sticker-backed card per team in the team colour. Teams are best mixed: a child "slapper" with a grown-up "singer". The *Under-10s answer first* option gives the youngest player five seconds before the team helps.
- **Charades**: any stickers will do. Optionally mark three cards 🧸 / 🎒 / 🎓 and set them up as deck cards, so a child can pick their own deck by tapping it.
- **Room Cheer**: one sticker per printed programme. Nothing to set up; any sticker that isn't a star, team or deck card counts.

Built-in tunes and quest carols are all traditional, public-domain carols.

## Testing

`?sim=1` on any page shows pretend stickers. The live link was checked against `node server.js` from the recital app: cheers, the tune and charades questions, team points and quest progress all reached the server, with no CSP errors. The flows were checked in headless Chromium at 1280×800 and 800×1280, with a fake `JasTapUHF` that records the calls each page makes. Not yet tried on the real tablet and reader: the signal floor in particular should be tuned there, outdoors for the quest.
