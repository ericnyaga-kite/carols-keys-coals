# Deploy Carols, Keys & Coals (for the Claude Code chat on Eric's computer)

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
