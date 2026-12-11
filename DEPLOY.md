# Deploy Carols, Keys & Coals (for the Claude Code chat on Eric's computer)

**Release to deploy: READY TO DEPLOY.** Branch `claude/release-12dec` at `f5e2fef` (cache `ckc-v19`): tab redesign (one job per screen, a Host tab that only shows in host mode), plus everything in `1b45994` (tablet games offline, sealed notes, family cards and stickers, simpler forms, host sign in, announcement, Update ready pill). All suites pass on `wrangler dev` and `server.js`, 11 Dec: smoke, workability, fit and games. Secrets PASSCODE and HOST_KEY are already live on the Worker; `npx wrangler deploy` keeps them, so do not re-enter them or add them to `[vars]`.

Run from an up-to-date `main`. Hosting: Cloudflare Workers at an unlisted workers.dev address (agreed with Eric).
Deploy main to Cloudflare Workers from this computer. Check with Eric before each step that changes anything.

1. `git clone https://github.com/ericnyaga-kite/carols-keys-coals.git && cd carols-keys-coals` (or `git pull` on main if it's already here)
2. `npm install`
3. In `wrangler.toml`, change `name = "ckc-recital-change-me"` to a fresh random name made on this computer, e.g. the output of `echo ckc-$(openssl rand -hex 4)`. This repo is public, so never commit that name: it is what keeps the address unlisted. Leave `EVENT_TZ = "Africa/Nairobi"`.
4. `npx wrangler login` (Eric signs in to Cloudflare in the browser)
5. `npx wrangler deploy`. It prints `https://<name>.<subdomain>.workers.dev`.
6. Straight away, set the secrets (the site is open until PASSCODE is set). Ask Eric for the family passcode, and don't print it in logs:
   - `printf '%s' 'THE PASSCODE' | npx wrangler secret put PASSCODE`
   - `HOST_KEY=$(openssl rand -hex 12); printf '%s' "$HOST_KEY" | npx wrangler secret put HOST_KEY`
   - `printf '%s' "$(openssl rand -hex 24)" | npx wrangler secret put SECRET`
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
2. On any one tablet, open the games menu and sign in: passcode, then **Host sign in** with the host key. Tap **Number the stickers**: press *Phone stickers start at 1*, hold the phone stickers in printed order; press *Kids' cards start at 101*, hold the cards in order; tap **Share with other tablets**.
3. On the menu, **Test a sticker**: stick one on a phone case and check it reads at a hand's length. If not, swap to an on-metal tag. Adjust the signal floor there if reads are too eager or too shy.
4. Quest: in *Set up*, choose the carol, press **Scan all in order** and tap the 6 star cards. Name That Tune: set the team cards the same way. Charades: optionally set the 3 deck cards.

**On the day, per tablet**
5. Piano corner: open *Sticker zones* → *Piano*. Garden: *Garden*. Coals: *Coals*. Each remembers its zone.
6. Check the pill says **Reader on**. Hold a numbered sticker: the screen should react. Put the zone sign (with its typed code) beside it.
7. Open each game page once while on Wi-Fi so it is kept for offline use.

**If something goes wrong**
- No reader: every game has big on-screen buttons, and zones have a number pad.
- No Wi-Fi: the games keep working on the tablet; cheers and quest progress send when it is back; zone surprises show on the tablet.
- A tablet shows the passcode screen: sign in again with the passcode and Host sign in.

## Tab redesign (from ckc-v19)
Guest tabs keep their names (Now, Tree, Sing, Play, More). A tab with more than one job has a strip of buttons at the top that stays put: Now (Now, Players, The day), Tree (Tree, Pass it on, Leaders, Picture), Play (Sticker zones, Requests, My team), More (Notes, Keepsakes, Photos, Thanks). Sing is one list. Explanations are folded under "How it works" style links. In host mode a sixth tab, Host, holds the run of show (Back, Next player) and the announcement on one screen; Door, Name That Tune, Team points, Star draw, Notes to players and Wipe are tiles that open as a sheet from the bottom. Before/after screenshots with scroll heights per tab and role: https://claude.ai/artifact/RN5C9QG9UL3k4J9TK9uD1R

## Carols Games tablet app
**Not built yet: code ready, waiting for Eric's yes (11 Dec).** `dl.google.com` is still refused in the cloud, so the APK will be built on GitHub Actions instead. The app and the workflow are prepared in the cloud session but not committed or pushed, because pi-murmuration's rules (android-uhf-bridge/INSTALL_FLOW.md, rule 4) need Eric's own approval in the cloud thread before anything is committed or pushed there. Eric has a yes/no card in that thread.

Once Eric says yes, the cloud session pushes and fills in:
- Repo and branch: `ericnyaga-kite/pi-murmuration`, branch `claude/carols-games-app` (from `claude/bridge-battery-1.8` at `6866871`), never main, no PR.
- Workflow: `.github/workflows/carols-games-apk.yml`, runs on push to that branch.
- Run id: (after push)
- Artifact name: `carols-games-debug-apk` (holds `carols-games-debug.apk` and its SHA-256).
- Fetch on the desktop: `gh run download <run id> -R ericnyaga-kite/pi-murmuration -n carols-games-debug-apk`, then `adb install -r -t -d carols-games-debug.apk`.

What the app is: a copy of `android-uhf-bridge` 1.9 in `android-carols-games/`, applicationId `com.jastap.carols`, label "Carols Games", version 1.0, so it installs beside the JasTap bridge (which is unchanged, start page still home.html). Start page `https://carols.kiteholdings.biz/games/index.html#host-sign-in`: the passcode page opens with Host sign in, and signing in returns to the games. UHF bridge (`JasTapUHF`), NFC and DOM storage kept. No bundled pages, no self-update, bad certificates refused. No passcode, host key or keystore in the app or the repo; the APK is debug-signed by the Actions runner.

Meanwhile the existing JasTap bridge app works: `adb shell am start -S -n com.jastap.uhfbridge/.MainActivity --es pwa_url "https://carols.kiteholdings.biz/games/index.html"` (needs USB/adb once).
