# DENTIFYQUE — Cloudflare build

This branch is the isolated Cloudflare implementation. The existing Render production site remains unchanged on `main`.

## Planned architecture
- Cloudflare Pages: public website and private admin interface assets.
- Cloudflare Worker: public application endpoint and authenticated admin API.
- Cloudflare D1: applications, editable section content and product catalogue.
- Cloudflare Access: protect `/admin` and `/api/admin/*`; allow only the owner's email.

## Free-tier-only deployment
Do not upgrade to a paid Workers plan or enable paid add-ons. Create D1 only on the Free plan. D1 binding is intentionally a placeholder until a database is created in the owner's Cloudflare account.

## Required Cloudflare setup
1. Create a D1 database named `dentifyque` on the Free plan.
2. Replace the placeholder database_id in `wrangler.toml` with the ID returned by Cloudflare.
3. Run `npm run db:migrate`.
4. Deploy the Worker.
5. Configure Cloudflare Access to protect `/admin` and `/api/admin/*`, with a single allow rule for the owner email.
6. Set Worker variables `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, and `ADMIN_EMAIL`. These are not passwords; never put secrets in Git.
7. Connect the Pages project to this repository and use the `cloudflare` branch while staging.

## Security notes
The Worker validates the Cloudflare Access JWT signature, issuer, audience, expiry and owner email on every admin API request. There is no public registration route. Do not expose the D1 database or bypass Access for admin paths.

## Current scope
The schema and API support Featured Professional applications, editable page-section JSON and product catalogue CRUD. Image uploads and the full admin UI are subsequent implementation tasks; the current static website is not yet replaced or deployed to Cloudflare.
