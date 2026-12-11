# Carols, Keys & Coals

Phone companion for the *Carols, Keys & Coals* Christmas piano recital and garden BBQ,
Saturday 12 December 2026. Light theme, installable (Add to Home Screen), and the programme
and carol words keep working with no signal.

**Light the Spark**

A TV in the room shows a Christmas tree that lights up as the family joins in, and guests' own
phones drive it. Nothing rates the young performers: applause is one shared room total, and the
leaderboard shows guests and teams only.

- **Scan to join.** The host switches the printed code on for a few minutes (Now tab, host controls);
  after that people join from a friend's phone. Scanning opens the app, gives the phone a random
  festive nickname (no typed names) and a team (the smallest team, so teams stay even), then shows
  Add to Home Screen steps matched to the phone (iPhone: Safari Share, Add to Home Screen; Android:
  the install button or Chrome's menu).
- **Pass it on.** Every joined phone shows its own join QR on the Tree tab. It changes every 45 seconds
  and the server checks it, so screenshots and forwarded links stop working. Each new phone that joins
  through you earns you a bauble (up to 12) and adds lights. The TV shows who passed the spark to whom.
  One count per new device; joining again from the same phone changes nothing.
- **Hang your baubles.** Drag a bauble onto a glowing spot on your phone's tree (or tap a spot). It drops
  onto the TV tree with your nickname.
- **Phones move things along.** One big Cheer button (twinkles the TV lights), play-along questions
  (right answers earn a bauble and help your team), carol requests and votes, notes to the players.
  Sticker scans at the tablet stations light the tree and give the team a point.
- **The star.** The host runs a lucky draw: one ticket for everyone, plus one per bauble earned.
  The TV spins through names and lands on who puts the star on the tree.
- **TV slides.** Between questions the TV rotates through the tree, the spark family (First Spark, Candle, Lantern, Bonfire, Star: who lit whom, nicknames only), a celebration the first time a new generation is reached, and the longest chain and biggest family. A question or the star draw always comes first. Each phone's Tree tab has a *Your spark* card: your generation, who lit you, who you lit and how many phones your spark has reached.
- **Keep our tree.** The Tree tab saves a picture of the tree with every bauble and nickname, your own ringed in gold, and an optional family name that stays on the phone. Hosts can save a whole-room copy from the TV.
- **Easy to find your place.** A bottom tab bar (Now, Tree, Sing, Play, More). *Now* shows who is playing,
  their pieces and who is up next, with a one-tap strip of all seven players.
- Programme, source-checked notes on each piece, large-print words for the public-domain carols only,
  the shared Google Drive folder for photos, and the thank-you.

**Privacy on the day**

- A family passcode or a fresh join code is needed to get in. The address is an unlisted `workers.dev`
  name, with `noindex` everywhere and a `robots.txt` that disallows all.
- No real names: everyone is a festive nickname, and notes are signed with it. No tracking, no third-party scripts.
- Live data (nicknames, tree, requests, notes) is wiped at midnight in `EVENT_TZ`. Phones forget theirs the next day.
- Everything is tap based. If the signal drops, cheers, requests and notes are kept on the phone and sent when it comes back.

## Layout

```
public/          the phone app (index.html, app.js, data.js, styles.css, sw.js, gate page, icons)
public/screen.*  the TV page
public/tree.js   the tree drawing shared by the TV and phones
public/spark.*   the five spark objects (spark, candle, lantern, bonfire, star), the family layout and the TV slides
public/live.js   link for the tablet games
src/core.js      live logic (guests, nicknames, tree, cheers, requests, notes, games, star draw)
src/room.js      one live room: storage, live updates (server-sent events)
src/edge.js      front door: passcode, join links, rotating codes, install manifest
src/auth.js      signing (Web Crypto)
worker/          Cloudflare Worker + one Durable Object ("Recital")
server.js        zero-dependency Node server with the same code, for local testing or a home-wifi fallback
test/smoke.cjs   end-to-end check with Playwright: TV, an iPhone, and an Android that joins from the iPhone
```

Programme and lyrics live in `public/data.js`. If the number of players changes, also change
`PLAYERS` in `src/core.js`. After editing anything in `public/`, bump `VERSION` in `public/sw.js`.

## Deploy to Cloudflare (from your own computer)

1. `npm install`
2. In `wrangler.toml`, change `name` to something unguessable, e.g. `ckc-7f3k9q`. That becomes the address `https://<name>.<your-subdomain>.workers.dev`. Check `EVENT_TZ` (default `Africa/Nairobi`).
3. `npx wrangler login`
4. Set the secrets:
   - `npx wrangler secret put PASSCODE` (the family passcode; case and extra spaces don't matter)
   - `npx wrangler secret put HOST_KEY` (a long random string, e.g. from `openssl rand -hex 12`)
   - optional: `npx wrangler secret put SECRET` (another long random string that signs join codes and phone identities;
     without it they are signed with the passcode and host key)
5. `npx wrangler deploy`

Everything used is on Cloudflare's free plan (Workers, static assets, SQLite-backed Durable Objects).

**Links to share**

- **TV:** open `https://<address>/screen.html#code=<passcode>&host=<HOST_KEY>` once in the TV's browser (or a laptop on HDMI).
  It remembers itself after that. Tap *Turn on the chimes* once for sound. The TV is not counted as a guest.
- **Guests:** scan the printed code while the host has it on, or the code on any guest's phone. Typing `https://<address>/` and the passcode also works.
- **Hosts (keep private):** `https://<address>/#code=<passcode>&host=<HOST_KEY>` on each host phone. It turns on
  *Host controls* on the Now tab: move *Playing now*, ask Name That Tune, team points, the star lucky draw,
  mark requests sung, remove a request, note or bauble, and *Wipe everything*. *Leave host mode* turns it off.

## Linking the tablet games

The sticker games (`games/` on the games branch) talk to the same live server through `public/live.js`.
Serve them from the same address (put them under `public/games/`), add `<script src="/live.js"></script>`,
and open the host link on each tablet once. The calls are documented at the top of `public/live.js`:

| Tablet game | Call | What phones see |
|---|---|---|
| Applause Meter | `CKCLive.clap(player, 1)` per sticker clap | adds to the one shared cheer total (the player number is ignored: nothing counts per player) |
| Any station | `CKCLive.station(team)` per sticker scan | more lights on the tree, +1 for the team |
| Zone tablets (piano, garden, coals) | `CKCLive.tags({EPC: n})` to share the sticker-roll map; `CKCLive.zone(zone, n)` per scan | the phone paired with sticker `n` (1–99) or following kid's card `n` (101–199) pops a reveal from `/zones.js`. The first visit per zone lights the tree and gives the owner's team +1 |

Guests pair numbers on the Play tab (*My phone sticker*, *My kid's card*, up to 4 cards). Pairing a sticker
that another phone had moves it. If a tablet is down, the sign's typed code (PIANO, STAR, COALS) does the same.
Only numbers are stored, never names, and they are wiped at midnight with everything else.
| Name That Tune | `CKCLive.ask({game:"tune", options, answer})` on *Next tune*, `CKCLive.close()` on reveal, `CKCLive.addPoints(team)` on a right sticker buzz | a 4-way guess card, then the answer and crowd points |
| Charades | `CKCLive.ask({game:"charades", prompt:"What are they acting?", ...CKCLive.options(word, deck)})` on *Go*, `close()` on finish | a 4-way guess card |
| Garden Carol Quest | `CKCLive.quest({found, total, lines})` on each find; `ask()` for the mystery carol at the end | stars found and lines revealed so far |

If the tablets aren't available, the host phone can run Name That Tune questions and adjust team points from *Host controls*.

## Try it locally

```
printf 'PASSCODE="silent night"\nHOST_KEY=testhostkey123\n' > .dev.vars
npx wrangler dev            # real Workers runtime on http://127.0.0.1:8787
node test/smoke.cjs http://127.0.0.1:8787 "silent night" testhostkey123
```

or without Cloudflare at all:

```
PASSCODE="silent night" HOST_KEY=testhostkey123 EVENT_TZ=Africa/Nairobi node server.js   # prints the TV and host links
```

`server.js` keeps everything in memory only. It can also run on a laptop on the home wifi as a
fallback on the day (guests open `http://<laptop-ip>:8080`).
