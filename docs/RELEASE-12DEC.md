# Release branch `claude/release-12dec`: notes for the desktop review

Built from the live build 54cb0b7, plus:

- **claude/invite-art**, which includes polish-9-5: invite artwork, spark family slides, the redrawn tree and the phone spark card.
- **Cloud polish:**
  - Drawn tab icons.
  - Gentle haptics on taps. Android uses vibrate; iPhone uses the Safari 18 switch haptic. A small gold sparkle shows too, and is off with reduced motion.
  - Drawn icons on the zone surprise cards.
- **Quiet auto-update:**
  - Phones check `sw.js` every 5 minutes and when the app is reopened. They reload only when it's safe: in the background, or on a tab change with nothing typed, no unanswered question and no surprise card open. Afterwards a small "Updated" toast shows.
  - The TV polls the `VERSION` in `sw.js` every 3 minutes and reloads when no question or draw is on screen.
  - **Bump `VERSION` in `public/sw.js` with every deploy** (now `ckc-v10`).
- **DIAGNOSTICS fixes:**
  - B4: only failed passcodes are limited.
  - S1: the TV now-playing line wraps to 2 lines.
  - S2: a cid makes retries idempotent.
  - S3: Next/Back are debounced.
  - S4: each phone can add at most 3 requests and 5 notes.
  - S6: the host key survives the day change.
  - S7: wrong host keys are counted and paused after 20 a minute.
  - S8: one vote per phone, and voters are never sent to phones.
  - P1: 44 px lyric links.
- **UI:**
  - The tab bar sits inside the invite frame and keeps programme width on laptops.
  - Small phones get a compact masthead.
  - The host panel is grouped into folds: Door, Name That Tune, Team points, Star draw, Wipe.

**Tests:** `node test/smoke.cjs` passes every check on both `wrangler dev` and `server.js` (81 checks, including the spark-family layout).

**Still open, waiting on Eric:**
- S5: notes privacy (hide notes until the host reveals them?).
- S9: the exact "figgy pudding" stanza.
- S10: check that the Drive folder is restricted.

**Deploy (B1-B3):** set PASSCODE, HOST_KEY (24+ characters) and SECRET **before** anyone joins (see DEPLOY.md), then `npx wrangler deploy`. Changing a secret later signs everyone out.
