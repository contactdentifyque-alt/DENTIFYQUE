# DENTIFYQUE

Cloudflare Workers project. Use the `cloudflare-build` branch for staging.

## Cloudflare setup
- Root directory: `/`
- Build command: leave blank
- Build output directory: not applicable to Workers
- Deploy command, if requested: `npm run deploy`

The root `wrangler.toml` serves `public/` and routes API/admin requests through `cloudflare/worker.js`.

Before deployment, create a D1 database named `dentifyque` on the Free plan, add its database ID as a `DB` binding in `wrangler.toml`, and run `npm run db:migrate`. Configure Cloudflare Access to allow only `contact.dentifyque@gmail.com` for all admin routes. Never commit API tokens or secrets.

This branch is still under construction and is not ready for public deployment. The existing live site is not modified.
