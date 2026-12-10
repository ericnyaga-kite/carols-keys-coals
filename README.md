# Carols, Keys & Coals

Phone companion for the *Carols, Keys & Coals* Christmas piano recital and garden BBQ,
Saturday 12 December 2026. Light theme, installable (Add to Home Screen), and the programme
and carol words keep working with no signal.

**What guests get**

- The afternoon's timings and the programme of seven players, with a live *Playing now* marker.
- Short, source-checked notes on each piece, and large-print words for the public-domain carols only.
- **Applause:** a clap button on every player's card. Every tap counts, and the total updates live on every phone.
- **Carol request wall:** pick a carol (or type one), and tap a request to add a vote. Duplicates merge into votes.
- **Notes to the players:** a few kind words for any player. Each player can save all their notes as a keepsake picture, or copy the words.
- **Games, played along from phones:** guests pick a team (Bells, Trees, Snowmen, Reindeer). When a tablet game or the host opens a question (Name That Tune, charades, the quest's mystery carol), it pops up at the top of every phone. On reveal, a team whose phones were mostly right gets a crowd point, added to the same team score as the sticker buzzes. Quest progress and the team scoreboard show live on phones.
- The shared Google Drive folder for photos, and the thank-you.

**Privacy on the day**

- A single family passcode guards the page and the API. The address is an unlisted `workers.dev` name, with `noindex` everywhere and a `robots.txt` that disallows all.
- First names only (anything after the first word is dropped). No tracking, no third-party scripts.
- Live data is wiped at midnight in `EVENT_TZ`. Phones also forget the saved name and queued items the next day.
- Everything is tap based. If the signal drops, claps, requests and notes are kept on the phone and sent when it comes back.

## Layout

```
public/        the PWA (index.html, app.js, data.js, styles.css, sw.js, gate page, icons)
src/core.js    live logic shared by both servers (claps, requests, notes, host actions)
src/auth.js    passcode gate (Web Crypto)
worker/        Cloudflare Worker + one Durable Object ("Recital")
server.js      zero-dependency Node server with the same API, for local testing or a home-wifi fallback
test/smoke.cjs two-phone end-to-end check with Playwright
```

Programme and lyrics live in `public/data.js`. If the number of players changes, also change
`PLAYERS` in `src/core.js`. After editing anything in `public/`, bump `VERSION` in `public/sw.js`.

## Deploy to Cloudflare (from your own computer)

1. `npm install`
2. In `wrangler.toml`, change `name` to something unguessable, e.g. `ckc-7f3k9q`. That becomes the address `https://<name>.<your-subdomain>.workers.dev`. Check `EVENT_TZ` (default `Africa/Nairobi`).
3. `npx wrangler login`
4. Set the two secrets:
   - `npx wrangler secret put PASSCODE` (the family passcode guests type; case and extra spaces don't matter)
   - `npx wrangler secret put HOST_KEY` (a long random string, e.g. from `openssl rand -hex 12`)
5. `npx wrangler deploy`

Everything used is on Cloudflare's free plan (Workers, static assets, SQLite-backed Durable Objects).

**Links to share**

- Guests: `https://<address>/` and they type the passcode. For a QR code that skips typing: `https://<address>/#code=<passcode>`.
- Hosts (keep private): `https://<address>/#host=<HOST_KEY>`. Open it once on each host phone. It turns on the
  *Host controls* (move the *Playing now* marker, mark requests sung, remove a request or note). *Leave host mode* turns it off.

## Linking the tablet games

The sticker games (`games/` on the games branch) talk to the same live server through `public/live.js`.
Serve them from the same address (put them under `public/games/`), add `<script src="/live.js"></script>`,
and open the host link on each tablet once. The calls are documented at the top of `public/live.js`:

| Tablet game | Call | What phones see |
|---|---|---|
| Applause Meter | `CKCLive.clap(player, 1)` per sticker clap | the same per-player clap total as the phone buttons |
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
PASSCODE="silent night" HOST_KEY=testhostkey123 EVENT_TZ=Africa/Nairobi node server.js   # http://localhost:8080
```

`server.js` keeps everything in memory only. It can also run on a laptop on the home wifi as a
fallback on the day (guests open `http://<laptop-ip>:8080`).
