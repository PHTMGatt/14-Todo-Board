# Render settings

What the live service uses, read from Render on 2026-12-13. A release needs no changes here.

| Setting | Value |
|---|---|
| Live commit | `bea4690` (record the new one here before each release) |
| Root directory | repo root (blank) |
| Build Command | `npm run render-build` (runs `npm install && npm run build`: client build + server `tsc`) |
| Start Command | `npm run start` (runs `node dist/server.js`, no build at boot) |
| Deploys | by itself, when the checks on `main` pass |

## Variables

None are needed. Render sets `PORT`, and sets `NODE_ENV=production` for Node services [at run time only](https://render.com/docs/environment-variables). The server needs that for its HTTPS-only header.

- **Don't add `NODE_ENV`.** The build would see it too, and `npm install` would skip Vite and TypeScript, so the build fails.
- **Don't add `HOST`.** It is for the tests. A local address there would cut the site off from visitors.
- `DB_URL` and `JWT_SECRET` are still set on the service. Nothing in this repo reads them: the app has no database or login.

## After a deploy

1. Run `scripts/smoke.sh https://<service>.onrender.com`. It checks the home page, a direct `/edit` visit, the security headers, the built script and the stylesheet, and shows the cold-start time.
2. Open the board, add a ticket and delete it. The script cannot run the app, so only this shows that it works.

## Way back

1. Render dashboard, Events, roll back to the deploy of the live commit in the table above. The commands and variables stay as they are.
2. Open the board, add a ticket and delete it.

Don't use `scripts/smoke.sh` for this. It fails on `bea4690` by design, because that version sends no security headers.

Render [turns off automatic deploys](https://render.com/docs/rollbacks) after a rollback. Turn them on again once `main` is fixed.

Tickets live in each visitor's browser in the same format in both versions, so there is nothing to restore. But `bea4690` has an old fault this version fixes: if it can't read a visitor's saved tickets, their next change saves the sample tickets over them. A rollback brings that back and can't recover what it replaced.

## Known issue

Already live in `bea4690`: if the same ticket is open for editing in two tabs, the second save replaces everything from the first one, including fields the second tab didn't change.
