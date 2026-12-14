# Deploy Carols, Keys & Coals (for the Claude Code chat on Eric's computer)

**Release to deploy: READY TO DEPLOY, once the owner has seen the before/after screens.** Branch `claude/release-12dec` at `8f24088` (cache `ckc-v62`; this DEPLOY.md note is the only later change). It includes ckc-v61 (floating, swipeable notifications at `5b2cab1`) and everything before it. New in ckc-v62: (1) host mode is a small Host button in the green band instead of the card at the top of the Host tab; its flyout says whether the key works, opens Host controls and leaves host mode (two taps). (2) A one-way copy of host-approved photos to the organiser's Google Drive folder in a shared drive (Eric: shared drive uploads; earlier photos copied with the rest). It is OFF until the organiser sets two NEW SECRETS, `DRIVE_FOLDER` and `DRIVE_SA`, in step 6a; without them nothing changes. Also NEW: a cron trigger every 10 minutes (`[triggers]` in wrangler.toml) that carries the copy on with no host page open; it does nothing while the secrets are missing. No new bindings or vars. The gallery stays in R2; nothing is read back from Drive; only approved photos from guests who chose "Add here and copy to the Drive" (the notice now offers two equal choices, no tick box); videos and hidden or reported photos never go; each copy is marked and looked up first, so nothing is sent twice; refusals keep the photo, never block a guest, and show the hosts a count and the reason; delete, hide or report removes the app's copy and lists it for the organiser. Still NEEDED from Eric once: the R2 lifecycle rule in step 4a (31 days). Tested: all 33 test suites plus tab fit (192) and frames (91/91) on server.js and wrangler dev, including the new test/drivecopy.cjs (39 checks against a stand-in Drive that verifies the signed sign-in: off without secrets, the notice and its fit at 360x640, approval, the folder, no names or Exif/location in the copies, never twice including a lost answer, slow-down, full Drive, access removed, keep out, removal list, no secret in any answer); encorecard, glowmode and the Encore all-tab fit (128) on a fresh Encore-week server.js. Not tested against the real Google Drive: that needs the organiser's secrets; after deploy, approve one photo and check it lands in the folder. Before/after screens: https://claude.ai/artifact/JG15iFnhmCRE2q9ywesFau. Rollback: ckc-v61 at `5b2cab1`, ckc-v60 at `78f19b8`, ckc-v59 at `063dd26`.


Final for today: ckc-v38 at the sha above. Every suite passes on `wrangler dev` and `server.js` (18 of 18 each, frames 87/87). Not built, with reasons: face auto-snap for props (FaceDetector is behind a Chrome flag and absent in Safari) and props on videos (needs on-phone re-encoding). TV setup: in Fully Kiosk turn on Autoplay Videos/Audio; for Listen for a cheer also allow the microphone (optional). Test report and screenshots: project files `carols/v31/TEST-REPORT.md`. Host playbook for ckc-v38 (no passcode or key in it): https://claude.ai/artifact/ESt7xXKCvsS2nGFXJPDBEd

Host playbook for the hosts (matches ckc-v38, no passcode or key in it): https://claude.ai/artifact/ESt7xXKCvsS2nGFXJPDBEd

Run from an up-to-date `main`. Hosting: Cloudflare Workers at an unlisted workers.dev address (agreed with Eric).
Deploy main to Cloudflare Workers from this computer. Check with Eric before each step that changes anything.

1. `git clone https://github.com/ericnyaga-kite/carols-keys-coals.git && cd carols-keys-coals` (or `git pull` on main if it's already here)
2. `npm install`
3. In `wrangler.toml`, change `name = "ckc-recital-change-me"` to a fresh random name made on this computer, e.g. the output of `echo ckc-$(openssl rand -hex 4)`. This repo is public, so never commit that name: it is what keeps the address unlisted. Leave `EVENT_TZ = "Africa/Nairobi"`.
4. `npx wrangler login` (Eric signs in to Cloudflare in the browser)
4a. Once only: `npx wrangler r2 bucket create ckc-photos` (the private store for guests' photos; if it says the bucket already exists, carry on). If Cloudflare asks to turn on R2 for the account, Eric accepts it in the dashboard (the free allowance is 10 GB). Needed (Eric, once, in the dashboard): R2 › ckc-photos › Settings › Object lifecycle rules, delete objects after 31 days. The app deletes a photo 30 days after it was added only when someone opens the gallery, and after the Encore locks nobody may; this rule makes sure everything goes.
5. `npx wrangler deploy`. It prints `https://<name>.<subdomain>.workers.dev`.
6. Straight away, set the secrets (the site is open until PASSCODE is set). Ask Eric for the family passcode, and don't print it in logs:
   - `printf '%s' 'THE PASSCODE' | npx wrangler secret put PASSCODE`
   - `HOST_KEY=$(openssl rand -hex 12); printf '%s' "$HOST_KEY" | npx wrangler secret put HOST_KEY`
   - `printf '%s' "$(openssl rand -hex 24)" | npx wrangler secret put SECRET`
6a. Optional, from ckc-v62: the copy of approved photos to the organiser's Drive. It stays off until both secrets exist. Done by the organiser, or by Eric with them, on this computer only:
   - In Google Cloud: create a project, turn on the Google Drive API, create a service account, and download its JSON key. Don't share the key in chat or email.
   - In Google Drive: the photo folder must be in a **shared drive** (Workspace). Add the service account's email to the shared drive as **Content manager**. Copy the folder's id (the part after `/folders/` in its address).
   - `printf '%s' 'THE FOLDER ID' | npx wrangler secret put DRIVE_FOLDER`
   - `npx wrangler secret put DRIVE_SA < path/to/the-key.json`, then delete the key file from Downloads.
   - The cron in `wrangler.toml` (`[triggers]`, every 10 minutes) carries on copying when no host page is open. Hosts approve photos in Host › Photos › Copy to the organiser's Drive. To stop the copy: `npx wrangler secret delete DRIVE_SA`.
7. Show Eric these links on this computer only (URL-encode the passcode, so a space becomes %20):
   - TV, opened once in the TV browser: `https://<address>/screen.html#code=<passcode>&host=<HOST_KEY>`
   - Host phone (keep private): `https://<address>/#code=<passcode>&host=<HOST_KEY>`
   - Tablets: `https://<address>/games/index.html#code=<passcode>&host=<HOST_KEY>`
   - Guests: scan the printed code (while the host has it switched on) or a friend's code, or open `https://<address>/` and type the passcode
8. Check: `curl -s -o /dev/null -w "%{http_code}" https://<address>/` returns 200 and shows the passcode page, and the TV link shows the tree.

**Redeploying later:** `git pull` on main, then `npx wrangler deploy`. The secrets stay set. Keep the `name` change in `wrangler.toml` local (don't commit it), or the address will be in the repo.
**On the day:** live data wipes at midnight Nairobi time. If something goes wrong, `node server.js` on a laptop on the home Wi-Fi is the fallback (see README).

## Practice today, real keys tomorrow

You can deploy today with a **temporary passcode and host key** to show the host how everything works, then switch to the real ones on the morning of the day. No code change is needed.

- **Today:** in step 6, use a throwaway passcode (e.g. `practice`) and let `openssl` make the keys as usual. Give the host the practice links and try everything: join from the TV, pass the code on, cheer, hang baubles, a Name That Tune question, the star draw, and the sticker zones.
- **Tonight:** everything is wiped automatically at midnight (Nairobi time).
- **Tomorrow morning:** set the real values, then use the new links:
  - `printf '%s' '<real passcode>' | npx wrangler secret put PASSCODE`
  - `HOST_KEY=$(openssl rand -hex 12); printf '%s' "$HOST_KEY" | npx wrangler secret put HOST_KEY`
  - `printf '%s' "$(openssl rand -hex 24)" | npx wrangler secret put SECRET`

  Changing these signs everyone out, so practice phones, the TV and the tablets need the new links once. Their old practice codes stop working. Then press *Wipe everything* in Host controls for a clean start.

## Updates reach phones and the TV on their own

Every change bumps `VERSION` in `public/sw.js`. After a `wrangler deploy`:
- **Phones** check for the new version every 5 minutes and whenever the app is reopened. A small **Update ready** pill appears; tapping it applies the update in the same tab. If nobody taps it, they switch over quietly at a safe moment: while the app is in the background, or on the next tab change when nothing is half-typed, no question is waiting for an answer and no surprise card is showing. A small "Updated" note appears afterwards.
- **The TV** checks every 3 minutes, and reloads only when no question or star draw is on screen.

## Host announcement (from ckc-v15)
Host controls, "Announcement" fold: type up to 160 characters, tap Send. It appears as a small card under the ribbon on every open phone and as a banner on the TV. Guests can dismiss it; phones that join later see it until you tap Clear. Needs the host key. No push notifications.

## Host sign in (from ckc-v16)
- **Gate page:** a quiet "Host sign in" link under the passcode box. Family passcode plus host key (masked, Show toggle, password managers can save it). A wrong key says so and never lets the phone in as a guest.
- **Inside the app (including the installed app):** More tab, bottom: "Host sign in" asks for the host key only. When on, it shows "Host mode is on for this phone" with Leave host mode (also still in the host panel on Now).
- **TV page:** "Host sign in" / "Leave host mode" text link at the right of the footer.
- The old `#host=KEY` links still work. Same server checks: wrong keys are paused after 20 a minute from one address.


## Workability and fit check (11 Dec, release `b44d1f7`)
Run through the real screens: host phone, TV, guest phones at 360 and 390 wide, on `server.js` and `wrangler dev`.
Contact sheet of 52 screenshots: https://claude.ai/artifact/TmwoK4tbnRiL9jQMhR51mZ (owner only until shared).

| Activity | Result | What was fixed |
|---|---|---|
| TV, host sign in, Leave host mode | Pass | |
| Join by passcode, friend code, printed code | Pass | |
| Cheer, Next player, Name That Tune, hang a bauble | Pass | |
| Carol requests and votes, lyrics | Pass | |
| Sticker zones | Pass | Any number of family cards and stickers (up to 12 per phone), optional labels, Remove; one number field |
| Notes to players | Pass | Sealed on the server until the host taps Open (Host controls > Notes to players); host reads them on More |
| Announcement, star draw, tree picture, take a bow | Pass | |
| Update ready pill | Pass | Sits below the announcement when both show |
| Flaky network | Pass | Reconnecting banner shows the moment the phone goes offline |
| Wipe | Pass | Open phones re-join with a fresh nickname instead of losing it |
| Midnight rollover | Pass | Past midnight the Now screen says thank you |
| Shape of the day | Pass | Before 3 PM the Now screen follows Nairobi time; new "Finish: thank you" stage after the sing-along |
| Forms | Pass | Number keypad, Enter submits, tab bar steps aside while the keyboard is open |
| Screen sizes 320 to 430, short, landscape, large text, tablet, laptop, TV 720p and 1080p | Pass | Frame no longer crosses the sticky header or narrows phones; slim masthead and tab bar in landscape |
| Installed app with a notch | Checked in code | Headless browsers cannot draw a notch; all fixed bars use safe-area insets |

## Notes to players (from ckc-v17)
Guests can write notes all day but cannot read them. They see how many are waiting for each player. At the end, the host opens Host controls > "Notes to players: sealed" and taps **Open the notes for everyone**. Players can then read and save their keepsakes. **Seal the notes again** hides them.


## Tablet games check (11 Dec, release `1b45994`)
Each game page was driven with a pretend JasTap UHF reader (the same `window.JasTapUHF` / `onUHFTagScanned` calls the bridge app makes), a typed USB/Bluetooth reader, the `?sim=1` pretend stickers and the on-screen buttons, against a real guest phone on the live link. Tablets were tested in portrait (800x1280) and landscape (1280x800), on `server.js` and `wrangler dev`.

| Game | Result | What was checked / fixed |
|---|---|---|
| Menu and sticker tester | Pass | Reader pill, close read shown, far read ignored and reported, typed reader |
| Room Cheer | Pass | Sticker, typed, pretend and on-screen cheers all add to the one room total; the same programme counts once a round; far reads ignored; offline cheers send when back |
| Name That Tune | Pass | Scan all in order sets 4 team cards; Next tune asks the phones; card buzz, Right gives a shared team point, phones see the reveal; on-screen buzz; Give up |
| Christmas Charades | Pass | Deck card picks the age group; clock asks the phones; reveal; any sticker draws; Draw, Swap, Pass |
| Garden Carol Quest | Pass | 6 star cards set up; hot/cold meter; reader, typed and on-screen finds; phones show progress; the carol reveals at the end |
| Number the stickers | Pass | Numbers in order, a repeat keeps its number, Undo, kids' cards from 101, Share sends the map to the server |
| Sticker zones (piano, garden, coals) | Pass | Fetches numbers; a phone's own number → "check your phone" + reveal on the phone; kid's card → reveal on the tablet, noting the parent's phone; 45 s repeat guard; number pad; unnumbered sticker message; coals secret hidden until tapped; offline reveal on the tablet. **Fixed:** signing in through the gate dropped `?zone=` and `?sim=1`; tablet tip now matches the new family list |
| Server offline | Pass | **Fixed:** game pages could not reopen without Wi-Fi. They now join the offline cache (also on Cloudflare, where `.html` addresses redirect) |

**Only real hardware can prove:** the JasTap UHF read range and the signal floor (default −45 dBm, about an arm's length; outdoors for the quest), stickers on phones (UHF detunes on metal and batteries; use on-metal tags if a phone sticker will not read at a hand's length), how the real tag ids come through (EPC length and format), the bridge's beep and dedupe timing, Wi-Fi reach in the garden, and tablet battery over the afternoon.

## Tablet setup checklist (one page, for the owner)
**The day before**
1. Charge the three tablets and power banks. Install the reader app on each (see "Carols Games tablet app" below, or the existing JasTap bridge).
2. On any one tablet, open the games menu and sign in: passcode, then **Host sign in** with the host key. Tap **Number the stickers**. Keep the roll away from the tablet. Press *Phone stickers start at 1*, then for each sticker press **Read sticker N** and hold that one sticker against the reader. It shows the number large when saved; if it says *More than one sticker is close*, move the others away and press again; **Redo** reads the last number again. Press *Kids' cards start at 101* and do the same for the cards. Tap **Share with other tablets**.
3. On the menu, **Test a sticker**: stick one on a phone case and check it reads at a hand's length. If not, swap to an on-metal tag. Adjust the signal floor there if reads are too eager or too shy.
4. Quest: in *Set up*, choose the carol, then press **Read** on each star row and hold that one star card to the reader. Name That Tune: the team cards the same way. Charades: optionally the 3 deck cards.

**On the day, per tablet**
5. Piano corner: open *Sticker zones* → *Piano*. Garden: *Garden*. Coals: *Coals*. Each remembers its zone.
6. Check the pill says **Reader on**. Hold a numbered sticker: the screen should react. Put the zone sign (with its typed code) beside it.
7. Open each game page once while on Wi-Fi so it is kept for offline use.

**If something goes wrong**
- No reader: every game has big on-screen buttons, and zones have a number pad.
- No Wi-Fi: the games keep working on the tablet; cheers and quest progress send when it is back; zone surprises show on the tablet.
- A tablet shows the passcode screen: sign in again with the passcode and Host sign in.

## Share the cheer (ckc-v26)

- One QR: the same rotating Pass it on code. A new phone scanning it joins (as before); a phone that has already joined scanning it shares the cheer and lands on Play with the result. Each phone also shows a 4-character typed code (two letters, two digits, fresh for 3 minutes) for anyone whose camera won't scan.
- Scanner gets +30% spirit, the one who showed the code +15% (capped at 100%), and the room gets 2 cheers. It is not a zone visit: zone refill rules are unchanged, and a zone visit still fills the meter right up.
- Limits: not your own code; never the same partner twice in a row; a pair once per 30 minutes; the scanner waits 3 minutes between shares; at most 8 shares per person per day. Typed tries are rate-limited.
- Both phones see nicknames only ("You shared the cheer with Merry Fox"; "Merry Fox scanned your code"). The TV's spark panel adds "X shared the cheer with Y". No new personal data.
- Placement: a Share the cheer button on Now, and a card on Play under Your Christmas spirit (Play's first section is named Share the cheer when zones are off). Its own switch in Activities, on by default and independent of stickers. The spirit meter now runs when zones or Share the cheer is on.
- New test `test/share.cjs`; screenshots in project files `carols/v26/`.

## Host placement and 5-inch phones (ckc-v25)

- Host sign in moved off More > Thanks. Guests see a quiet "Hosts: sign in" link at the top right of More; it opens Host sign in on its own screen. The gate links (`/gate#host-sign-in`, `/screen.html#host-sign-in`, `/games/index.html#host-sign-in`) still work and were checked.
- Signed in: the Host tab opens with "Host mode is on for this phone", the host key status (accepted, not accepted, or no connection), and Leave host mode (two taps).
- Wipe everything is alone in a red tile at the bottom of the Host tab, away from Leave and Stop. The old "Back to the start of the programme" button is gone (Stop on the run-of-show card does it).
- 360x560 and 360x640: Thanks fits one screen (names 4 + 3); the Now masthead is slim on short screens so Let's go shows; while the recital is live, Cheer is a 56px bar pinned above the tabs on Now only, with the count inside; Take a photo shortcut on Now; team buttons 2 x 2 (4 across from 420px) with Team scores under Play > My team; Spark spreaders moved to Tree > Invite someone.
- One name for the team board: "Team scores" on phones, the TV and the host tile.
- TV: bigger panel text; operator buttons are faint until the screen is touched or the mouse moves.
- Tablets: light theme on the menu and every game; sticker test, reader settings and Forget all stickers sit in a closed "Staff only" fold.
- New test `test/small.cjs`. Before/after shots: project files `carols/v25/`.

## The programme's date and times lead (ckc-v24)

The owner saw "Now playing" on Friday 11 Dec. Now every screen follows the programme: 12 Dec 2026, Nairobi time. 1:00 PM arrival and BBQ, 2:45 gather round the piano, 3:00 recital, 4:00 sing-along and sweet treats.

- Before the day: guests and the TV never see "Now playing", whatever the marker says. They see "Tomorrow, from 1:00 PM" (or "Saturday 12 December, from 1:00 PM") with the afternoon as a preview.
- A host pressing Start before the day gets a practice on that phone only. The server refuses a live Start before `EVENT_DAY` (new var in wrangler.toml, `2026-12-12`; not a secret).
- On the day the clock leads until the host starts: "Today, from 1:00 PM", BBQ, "Gather round the piano", "Starting any moment". "Now playing" appears only after the host starts. From 4:00 an unstarted day shows the sing-along and sweet treats; from 6:00 PM it is the thank-you, never a stale player. After the day: thank-you only.
- Host card: status "Not started" / "Live: guests see this", Start asks for a second tap, "Stop, back to not started" (two taps) on the same card, Previous from player 1 reads "Back to not started", and "Last changed h:mm".
- Host screen: cards have inner padding and space between them.
- The piano zone tablet and phone reveals only tell a player's story when that player is really on.
- New test `test/dates.cjs` (Fri evening, Sat 11:00, 1:30, 2:45, 3:05, 4:10, 6:30 and Sunday). Test servers set `EVENT_DAY=2000-01-01` so Start works on any date.

## Activity switches and Christmas spirit (ckc-v23)
Host tab › **Activities** has one switch per activity and a master switch:

| Switch | Off means |
|---|---|
| **Use stickers and cards** | Every phone, the TV and every tablet change at once, with no reload. Tablets ignore sticker reads and show "Buttons only". The zone tablets show their number pad open. Guests' phones show only the typed sign code. No screen asks anyone to tap. |
| Garden Carol Quest, Name That Tune, Christmas Charades, Room Cheer | The activity disappears from the tablet games menu. A tablet already on that game says it is switched off, with a "Back to the games" button. An open question from that game leaves the phones and the TV, and the host's Name That Tune tile is hidden. The phone Cheer button always works. |
| Sticker zones | The zones section leaves the Play tab, and the zone tablets leave the menu. |
| Christmas spirit refills | The spirit meter leaves the phones. |

- **Mid-event changes are smooth.** Team points, lights, cheers, quest progress and spirit levels are all kept whichever way the switch goes.
- **Tapped and typed count once.** A sticker number counts the same whether it was tapped on a tablet or typed on its number pad. A phone that typed a sign code before pairing its sticker has those visits moved onto the sticker. A tap and a typed code at the same zone are one visit, with no second light, team point or refill.
- **Typed numbers and sign codes work at all times, even with stickers on.** If a reader fails, nothing needs switching.
- **Defaults and the day.** Everything is on by default. Wipe everything keeps the switches, because they are the host's settings, not guest data. Midnight turns everything back on. A tablet remembers the last switches it saw, so it follows them after a reload with no Wi-Fi.

**Christmas spirit refills.** This was never built before; there was no trace of it in the code or the history. Now each phone has its own spirit meter on Play › Zones. It runs down from full to empty in 75 minutes. A visit to the piano, garden or coals fills it back to 100%, by tapping a sticker or card at the zone tablet, typing a number there, or typing the sign code on the phone. A refill has to be at a different zone from the last one, or at the same zone after 10 minutes, so people move around. The phone gets one nudge when the meter falls below 25%. Only the phone sees its own level; there is no ranking. The tablet tells a paired sticker's owner "Christmas spirit refilled". Kids' cards refill the phone they are paired to.

| Suite | Node | Wrangler |
|---|---|---|
| `test/acts.cjs` (new): every switch, live on phone, TV, menu and an open game; reload; offline reload; Wipe everything | PASS | PASS |
| `test/spirit.cjs` (new): full, runs low, nudge, typed refill, same-zone guard, tablet refill, switch off | PASS | PASS |
| `test/rehearsal.cjs`: now flips stickers off at 14:10 and on at 14:40 mid-day, checks that nothing counts twice and nothing is lost | PASS | PASS |
| smoke, workability, fit, games, photos, frames | PASS | PASS |

## Camera hotfix (ckc-v22)
- Seen on Android Chrome: both photo buttons opened the gallery. Android opens the camera only when a file input accepts a single kind, so the combined `image/*,video/*` button is now **Take a photo** (`image/*`, `capture`) and **Record a video** (`video/*`, `capture`). **Add from my phone** stays as it was.
- iPhone: both buttons offer the camera as before.
- The tablet games app (JasTap bridge WebView) has no file chooser support (no `onShowFileChooser` in `MainActivity`), so file buttons do nothing there; the photo page is for guests' own phones, not the tablets.
- Top bar: the nickname chip is never cut at 320 to 412 px ("Glittery Snowflake 42" checked); the programme line wraps to two lines when it must. The segment strip and the update pill follow the bar's height.
- Needs a real Android phone: tap each button once to confirm the camera opens.

## Camera and photo gallery (ckc-v21)
Screenshots, the full label list and pass/fail: https://claude.ai/artifact/96Vi8cuSkZmTqCm4raTWrD

| Suite | What | Node | Wrangler |
|---|---|---|---|
| `test/photos.cjs` (new) | 43 checks: camera and picker buttons, 6 colours and 5 frame choices each change the picture, Save to my phone, notice before the first upload (not pre-ticked), gallery, own and host delete, hosts-only view, zip download, video size cap, byte ranges, photos survive Wipe everything, Drive link wording | PASS | PASS (local R2) |
| `test/frames.cjs` | 87 page states | PASS 87/87 | PASS 87/87 |
| `test/rehearsal.cjs` | The whole day | PASS 12/12 | PASS 12/12 |
| `test/smoke.cjs`, `workability.cjs`, `fit.cjs`, `games.cjs` | As before, with the new labels | PASS | PASS |

What to create at deploy: the R2 bucket `ckc-photos` (step 4a). `wrangler.toml` already binds it as `PHOTOS` and sets `PHOTO_DAYS = "30"` and `PHOTO_VIEW = "guests"`. No new secrets. If the bucket is missing, `wrangler deploy` stops with an error; nothing else changes.

How it works:
- More › Photos: **Take a photo or video** opens the phone camera; **Add from my phone** picks one or several. Photos open in an editor with colours (Original, Warm glow, Candlelight, Frosty, Festive, Silent night) and frames (Gold card, Holly garland, Snowfall, Fairy lights), then **Save to my phone** (share sheet on phones, download elsewhere) or **Add to the gallery**. Colours are done pixel by pixel, not with `ctx.filter`, so iPhone Safari matches Android. There is no live camera preview, so `Permissions-Policy: camera=()` stays as it is.
- Videos go up unfiltered, up to 50 MB (stopped on the phone with a plain message, and refused by the server). Photos up to 12 MB; 80 uploads per guest per day.
- The gallery is stored in R2, not in the room, so the midnight wipe and Wipe everything leave it alone. Photos are deleted after `PHOTO_DAYS` days (checked whenever the gallery is opened; the lifecycle rule above is the backstop).
- Signed-in guests see the gallery. Host tab › Photos switches it to **Hosts only** (guests then see just their own) and back, and has **Download all photos and videos (zip)**. To make hosts-only the starting setting, set `PHOTO_VIEW = "hosts"`.
- The uploader can delete their own; the host phone can delete any (two taps).
- Before the first upload: four lines (who sees it, children are in pictures, kept 30 days, you can delete yours) and an unticked "I understand".
- Keeping photos for 30 days goes past the "nothing stored past the day" rule, so it is Eric's decision. One setting changes it: `PHOTO_DAYS = "day"` deletes at midnight; `PHOTO_DAYS = "0"` turns the gallery off and guests save to their own phones only.
- The Google Drive link moved to the Sing tab and now reads "Open the programme and words sheet (Google Drive)". The folder holds the printed programme, the sing-along words and a photos subfolder. **The folder is set to "anyone with the link can edit"**; its owner should change that to "can view" (S10, still open).

Labels renamed (more in the artifact): Now tab Players → Programme, The day → Schedule; Tree tab Tree → Hang baubles, Pass it on → Invite someone, Leaders → Team scores, Picture → Save the tree; Play Requests → Request a carol, Go → Enter code, Add → Add number, Add to the wall → Request it; More Notes → Write a note, Keepsakes → Read notes; Take a bow → Light up the players' names; Show → Show key; Lovely! → Close; host Send → Send to all phones and the TV, Clear → Take it down, Back → Previous player, Switch it off → Turn off the door code, Ask the phones → Send the question to phones, Reveal → Show the answer, Sung → Mark as sung; TV Star draw → Run the star draw; tablets Pass → Skip, nobody got it, Swap card → Draw a different card, Done → Done, next person, keypad Go → Enter, Redo → Read it again, ‹ now read aloud as "Back to the games". Section buttons share the width and wrap to two lines instead of scrolling off the side.

Top and bottom bar: the top bar reads "Now playing: Mwenda · 1 of 7" at every width (checked at 320, 360 and 390 px; the nickname chip shrinks to make room), and players are numbered 1 to 7 instead of I to VII. The bottom bar has one gold line behind the raised tab.

Needs a real phone: the camera button on an iPhone and an Android phone, a HEIC photo from an iPhone (the app falls back to adding it unedited if the phone can't show it), and a phone video playing in the gallery on an iPhone. The cloud has Chromium only, no Safari.

### Still needs the owner (ckc-v21)
1. Answer the photo question in the project thread (30 days, midnight, or phone only). The build uses 30 days.
2. Create the bucket (step 4a), then deploy.
3. Restrict the Google Drive folder to "can view".
4. Try the camera, a HEIC photo and a video on one iPhone and one Android phone.

## Release for 12 December (ckc-v20): checks
Screenshots of every page and state, and of the dress rehearsal: https://claude.ai/artifact/Mf92uchxyJwDVnBEAWTsVP

| Suite | What | Node | Wrangler |
|---|---|---|---|
| `test/rehearsal.cjs` | The whole day in order: host, TV, 3 guest phones, numbering, zone and applause tablets, clock set to each moment | PASS 12/12 | PASS 12/12 |
| `test/frames.cjs` | 86 page states at phone sizes, top, half-scrolled and keyboard open: frame, sideways spill, covered controls | PASS 86/86 | PASS 86/86 |
| `test/smoke.cjs` | Basics, host sign in, sealed notes, family numbers | PASS | PASS |
| `test/workability.cjs` | 25 activities, including the song reader | PASS | PASS |
| `test/fit.cjs` | 52 size and time-of-day checks | PASS | PASS |
| `test/games.cjs` | Every game page, numbering with several stickers close, offline | PASS | PASS |

What changed:
- Passcode page: `#host-sign-in` shows only the host form with a heading, fits 360x640, "Joining as a guest?" switches back. The invite frame now wraps the page and scrolls with it everywhere (it was fixed to the screen).
- Song reader: tap any carol and the words fill the screen, with a bar (close, title, A-, A+) and Previous/Next. Back or Close returns to the top of the list. The screen stays on where the phone allows it. Text size and the intro left the list.
- Sticker numbering and team, star and deck cards: one **Read** per number or row. The reader is turned down (20 dBm), listens about a second, and saves only if one sticker is at least -42 dBm and 8 dB stronger than any other; otherwise nothing is saved and it says why. Redo also removes the wrong sticker from the server. Reader power is put back after.
- Fixes found by the sweep and rehearsal: the zone pages spilled sideways on every size; the install tip pushed "Playing now" off the first screen; Back from the words could land mid-list.

Needs real hardware: the numbering levels (-42 dBm floor, 8 dB margin at 20 dBm) are estimates; try a few stickers and adjust under "Reader settings for numbering" on the stickers page. A real phone keyboard and notch were simulated, not used. Screen wake lock is not offered by every browser (nothing breaks without it).

### Still needs the owner
1. Deploy this release from the desktop (`npx wrangler deploy` from `main` after merging `claude/release-12dec`).
2. Number the sticker roll and kids' cards on one tablet, one Read each, then Share. Try three stickers first and adjust the reader settings if needed.
3. Open each zone tablet once on Wi-Fi after numbering, so it keeps its own copy (the server copy is cleared at midnight and by Wipe; tablets share theirs back when opened).
4. Set up the team, star and deck cards on their tablets, one Read per row.
5. Check the shared Google Drive folder is restricted to the family (S10, still open).
6. Charge the tablets, and print or place the zone signs with their typed codes (PIANO, STAR, COALS).

## Tab redesign (from ckc-v19)
Guest tabs keep their names (Now, Tree, Sing, Play, More). A tab with more than one job has a strip of buttons at the top that stays put: Now (Now, Players, The day), Tree (Tree, Pass it on, Leaders, Picture), Play (Sticker zones, Requests, My team), More (Notes, Keepsakes, Photos, Thanks). Sing is one list. Explanations are folded under "How it works" style links. In host mode a sixth tab, Host, holds the run of show (Back, Next player) and the announcement on one screen; Door, Name That Tune, Team points, Star draw, Notes to players and Wipe are tiles that open as a sheet from the bottom. Before/after screenshots with scroll heights per tab and role: https://claude.ai/artifact/RN5C9QG9UL3k4J9TK9uD1R

## Carols Games tablet app
**Handed to the Pi chat (11 Dec).** The owner is having the Pi chat build the Carols Games tablet app. The cloud session has stood down: nothing was committed or pushed to pi-murmuration, and its yes/no card is withdrawn.

The cloud session's draft (a copy of `android-uhf-bridge` 1.9 as `android-carols-games/` with applicationId `com.jastap.carols`, label "Carols Games", start page `https://carols.kiteholdings.biz/games/index.html#host-sign-in`, no self-update, bad certificates refused, plus a GitHub Actions debug-APK workflow) is in the project files as `carols-games-app/carols-games-app-draft.tgz`, if the Pi chat wants to reuse any of it.

Meanwhile the existing JasTap bridge app works: `adb shell am start -S -n com.jastap.uhfbridge/.MainActivity --es pwa_url "https://carols.kiteholdings.biz/games/index.html"` (needs USB/adb once).
