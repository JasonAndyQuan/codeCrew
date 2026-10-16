# CodeCrew

CodeCrew is a social LeetCode accountability app. Friends form a party, commit to a weekly problem goal, define a reward and consequence, and keep one another moving through a shared activity feed.

## MVP features

- Create and edit a shared party pact
- Log solved or attempted LeetCode problems
- Invite and remove party members
- Track personal and team progress
- Connect a LeetCode handle for lower-friction check-ins
- Persist all product data in Cloudflare D1
- Build and lint on every GitHub pull request and main-branch push

## Local development

Requires Node.js 22.13 or newer.

```bash
npm ci
npm run dev
```

Open `http://localhost:3000`.

## Verification

```bash
npm run lint
npm run build
```

## Architecture

The responsive frontend and backend route handlers use Next-compatible Vinext. Product records are stored in a Cloudflare D1 SQLite database. Drizzle owns the deployable database schema and migrations, while prepared D1 statements handle runtime reads and writes.

## Deployment

The included Sites configuration provisions the D1 binding and publishes a Cloudflare Worker-compatible application. Database migrations under `drizzle/` are applied as part of deployment.
