# Diagnostics: Carols, Keys & Coals (live build 54cb0b7)

Run on Friday 11 December 2026 for the recital on Saturday 12 December from 1pm (Nairobi). No app code was changed.

**How it was tested.** Node `server.js` (open, and with PASSCODE/HOST_KEY/SECRET) and `wrangler dev` on `worker/index.js` with test secrets (Durable Object, SQLite). About 100 scripted API probes, 57 to 60 simulated guests with open event streams, Playwright at 320px and iPhone 13, and the TV at 1920x1080, 1280x720 and 1024x600.

**Not tested.** Real iPhone Safari, real old Android, real Cloudflare (only the local emulator), the JasTap tablet bridge and the sticker reader, and the Google Drive folder permissions. Rows marked *suspect* were read in code, not run.

Branches were compared by diff only, not run:

- `claude/polish-9-5` and `claude/invite-art` (which contains polish-9-5) do not touch the logic in `src/core.js`, `src/edge.js` or `src/room.js` apart from a few lines. They fix **none** of the blockers below.
- `claude/polish-9-5-b` is a separate line of the same work.
- Both polish branches add a lot of new drawing code (`spark.js`, a rewritten `tree.js`). That is new risk on old phones, and I could not test it there.
- `invite-art` serves `/art/*` before the passcode. That is decoration only.
- Neither branch fixes the TV truncation (S1) or the lyrics (S9).

## Findings

Severity: **B** blocks the party, **S** spoils it, **P** polish. Proof: **proved** means I ran it, **suspect** means read in code only.

| id | sev | who it hits | exact reproduction | file:line | proposed fix | min | proof |
|---|---|---|---|---|---|---|---|
| B1 | B | host, TV, everyone | Live has no HOST_KEY, so the host check is false for every request. `POST /api/host/now` (or wipe, door, star, moment) returns 403 for everyone. The host link says "That host link didn't work". The printed code can't be made. | `src/room.js:81` (`host: !!HOST_KEY && …`), `src/edge.js:62` | `wrangler secret put HOST_KEY` (24+ random characters), redeploy, open the host link once. | 5 | proved |
| B2 | B | every guest who joined before secrets are added | Join with no secrets (cookie signed with the public default secret), then add SECRET/PASSCODE/HOST_KEY. Old cookie gives `/api/me` 401 and `/api/state` 401. The phone falls back to the passcode screen and loses its nickname, baubles and chain. The installed home-screen apps (`/r/…` links) die too. | `src/auth.js:35` (`secretOf`) | Set all three secrets **before** anyone joins. Then wipe and re-join the rehearsal phones. Never change a secret on the day. | 10 | proved on wrangler |
| B3 | B | every guest while PASSCODE is unset | With no PASSCODE, `/api/login` returns 403. Opening the plain link gives no nickname, team, bauble, sticker pairing or tree spot. The TV shows no join code and the printed code needs the host key, so nobody can become a guest. Anonymous posts also work: notes, requests and cheers as "A guest". | `src/edge.js:61,78`, `src/core.js:170` | Same as B1: set PASSCODE. | 2 | proved |
| B4 | B | the first 60 to arrive at once | 70 simultaneous logins from one IP: 13 got 429 "Too many tries". Typos count against the same limit. Everyone on the home wifi shares one IP. | `src/edge.js:36-40` | Raise to 600 per minute, or count only failed attempts. | 3 | proved |
| S1 | S | TV viewers | Programme item with 3 pieces, for example Sifu. The now-playing line is cut with "…" at 1920, 1280 and 1024 wide. Neither branch fixes it. | `public/screen.css:18` | `white-space:normal`, 2-line clamp, `font-size:4.2vh`. | 5 | proved |
| S2 | S | guests with patchy wifi | Write a note offline, tap Send, reload on wifi. The note arrived **twice**. Seen once; the cause was not isolated. No idempotency key, so a lost reply followed by a retry duplicates. Notes, requests and votes all do this. | `public/app.js:43-54`, `src/core.js:266-293` | Client sends a random `cid`; server drops a repeat of the same `cid`. | 15 | proved once |
| S3 | S | host phone | Double-tap "Next player": two steps (Sifu is shown when you meant Mwenda). | `public/app.js:371-373` | Ignore taps for 600 ms. | 5 | proved |
| S4 | S | the host | Request wall holds 60 and notes 400. Rate limit is 120 per minute per IP, so one prankster fills the wall in under a minute. Host can only remove them one at a time. | `src/core.js:272,290` | At most 3 requests and 5 notes per guest. | 10 | proved (150 posts, 87 refused, wall full) |
| S5 | S | the children | **Privacy.** Every joined phone receives every note to every performer in `/api/state`. The Keepsakes tab lets anyone read any player's notes. Notes can contain real names or phone numbers. The footer says "No real names", but the performers' real first names are on the TV and phones. | `src/core.js:84`, `public/app.js:630` | Cheapest: say so in the family message. Better: hold back notes until the host reveals them (in `publicState`, only host or "reveal" gets messages). | 20 | proved |
| S6 | S | the host | Host key is wiped on Saturday if the host phone or a tablet opened the main page on Friday. Cleanup deletes `ckc-host` when the stored day differs from today. Re-opening the host link restores it. | `public/app.js:15-18` | Remove `"ckc-host"` from the list. | 2 | suspect (logic is clear; the sandbox clock is on the 11th, so it could not be shown) |
| S7 | S | the host | Wrong host keys are never counted. `/api/host/check` has no limit, and other host paths call `allow()` but ignore the result. A short HOST_KEY could be guessed by a guest. | `src/core.js:197,313` | Use a 24+ character key and return 429 when `allow` fails. | 5 | suspect |
| S8 | S | the room | Votes are only blocked on the phone (localStorage). Clear storage, or tap from other devices, and one person can vote without limit (300 per minute). | `src/core.js:277-284` | Track voters per request by guest id. | 10 | suspect |
| S9 | S | singers | **Lyrics.** The app's "We Wish You" has 5 stanzas. The family sheet has a stanza beginning "We all like our figgy pudding" and ends "So bring some out here". The app has "And bring it right here!" and "So bring it right here!". Neither branch changes it. | `public/data.js:40-41` | Copy the exact stanza text from the family sheet (I only have the two phrases). | 5 | proved |
| S10 | S | parents | A Google Drive folder link for children's photos is hard-coded in a public repo. If the folder is "anyone with the link" and the repo is public, anyone can find it. | `public/data.js:5` | Check the folder is restricted to invited people. | 5 | suspect |
| S11 | S | anyone rehearsing tonight | Anything done tonight is wiped at 00:00:05 Nairobi. Rehearsal phones keep a valid cookie but are "not joined" and must rejoin. The wipe time itself is correct and the party ends well before midnight. | `src/core.js:29`, `worker/index.js:21` | Expected. Wipe once more and re-join after the last rehearsal. | 5 | proved |
| P1 | P | small phones | "Read the words" links are 35 px tall. Other controls are 44 px or more. 320 px has no sideways scroll. | `public/styles.css` (`a.words`) | `min-height:44px` | 2 | proved |
| P2 | P | TV | At 1024x600 the TV page scrolls vertically. | `public/screen.css` | Fine for a 16:9 TV; only matters on a small tablet. | 0 | proved |
| P3 | P | host | Host panel is one long list (about 420 px collapsed). Two hosts: each phone steps from its own copy of "now", so near-simultaneous taps can repeat or skip. | `public/app.js:371` | Send the target index, not "+1"; leave the layout. | 10 | partly proved |
| P4 | P | everyone | Emoji are used as icons; `user-scalable=no` on the games pages stops pinch zoom. | `public/games/*.html` | Leave out. | 0 | proved |
| P5 | P | host | Another guest can star-draw twice; the second tap replaces the winner. It already needs two taps. | `src/core.js:352` | Leave out. | 0 | proved |

**Checked and fine.**

- Injected HTML in notes and requests renders as text (`<b>` shows as typed). The CSP is strict.
- Nicknames are server-made, so there is no injection path there.
- No path traversal and no source files exposed: `/src`, `/package.json`, `/wrangler.toml` and `/.dev.vars` all return 404.
- Bodies over 4 KB are refused with 413. Bad JSON gets 400.
- A forged or wrong cookie is refused once secrets are set.
- Host routes give 403 or 401 without the key.
- 57 guests on the Durable Object with 57 open event streams:
  - 1,140 cheers and 57 requests all succeeded.
  - About 59 events reached each client.
  - 57 answers were counted and the reveal worked.
  - The state payload is about 1.4 KB.
- Offline, then reload: the app shell loads from the service worker, the banner shows, and queued notes sent after reconnect.
- Layout at 320 px has no sideways scroll on any tab.
- Cheers: 5,700 of 6,000 arrived only because 3 of the 60 simulated guests were refused at login (B4), not because of loss.

**Cloudflare free plan** (local emulator only, so *suspect*, low risk). With `run_worker_first = true` every file counts as a Worker request. 60 guests at about 40 requests each is about 3,000 against 100,000 per day. The Durable Object is awake for the whole afternoon, about 2,300 GB-seconds against 13,000. One state row is saved at most every 2 seconds. Nothing here comes near the limits.

## Fix plan, in order, before Saturday

1. **Today, 15 min. Secrets (B1, B2, B3).**
   1. Set PASSCODE, HOST_KEY (24+ random characters) and SECRET.
   2. Redeploy.
   3. Open the host link on the host phone and the TV link on the TV.
   4. Wipe from the host panel.
   5. Rejoin every rehearsal phone.
2. **Today, 25 min. Four small code fixes (B4, S3, S6, S1)**, deployed from 54cb0b7 (plus these changes) rather than from a polish branch:
   - Login limit to 600 per minute.
   - Debounce Next.
   - Keep the host key in storage across days.
   - Wrap the TV now-playing line.
3. **Today, 5 min. Lyrics (S9).** Paste the exact stanza from the family sheet.
4. **Tonight, 20 min. Caps (S4) and notes privacy (S5)**, or tell the family that notes are visible to joined guests.
5. **Friday evening, 10 min. Rehearsal**, below. Then wipe and re-join one last time.
6. **Saturday 12:00. Cloudflare dashboard check.** Tail the Worker logs during the first arrivals.

**Leave out.**

- Merging `polish-9-5` or `invite-art` unless the rehearsal passes on your oldest phone (new drawing code, untested here).
- Idempotency keys (S2), one vote per guest (S8), host-panel redesign, TV below 16:9, an emoji-icon rewrite.

## 10-minute family rehearsal

Use two real phones (one iPhone Safari, one old Android), the TV and the tablet.

1. **TV (1 min).** Open the TV link. Ask: does it show "Waiting for the first phone"? Is the now-playing line readable from the sofa?
2. **Join (2 min).**
   - Phone A: open the link, type the passcode with a capital letter and extra space. Do you get a nickname?
   - Phone B: scan A's code from the Tree tab. Does A earn a bauble? Does the TV show the chain?
3. **Host (2 min).**
   - Open the host link on one phone.
   - Tap Next once per player. The TV must match, with no double-skips.
   - Switch the printed code on for 15 minutes, scan it on a third phone, then switch it off.
4. **Games and notes (2 min).**
   - Ask a tune question. Answer on both phones. Reveal. Does the TV show it?
   - Send one note to a player and one request.
   - Open Keepsakes: do you see notes you shouldn't?
5. **Trouble (2 min).**
   - Lock Phone A for 1 minute, reopen: is the data current?
   - Switch wifi off, send a note, switch it back on: does it send exactly once?
   - Tablet: tap a sticker in each zone.
6. **Finish (1 min).**
   - Run the star draw. Hang a bauble. Save the tree picture.
   - Open the Sing tab: check the We Wish You stanzas against the family sheet.
   - Wipe, and re-join every phone.
