# Deploy Carols, Keys & Coals (for the Claude Code chat on Eric's computer)

**Release to deploy: READY TO DEPLOY.** Branch `claude/release-12dec` at `b44d1f7` (cache `ckc-v17`): sealed notes, family cards and stickers, simpler forms, shape-of-the-day screens, fit fixes, plus everything before (host sign in, announcement, Update ready pill, bauble tab bar). All test suites pass on `wrangler dev` and `server.js`, 11 Dec: smoke, workability (`test/workability.cjs`) and fit (`test/fit.cjs`). Secrets PASSCODE and HOST_KEY are already live on the Worker; `npx wrangler deploy` keeps them, so do not re-enter them or add them to `[vars]`.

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
