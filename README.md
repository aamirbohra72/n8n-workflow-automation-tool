# n8n-clone

Turborepo monorepo for an n8n-style workflow automation engine MVP.

## Packages

| Path | Description |
|------|-------------|
| `apps/web` | Next.js 14 (App Router) visual canvas |
| `apps/api` | Fastify REST API |
| `apps/worker` | BullMQ execution worker |
| `packages/db` | Drizzle ORM + NeonDB |
| `packages/typescript-config` | Shared TypeScript configs |
| `packages/eslint-config` | Shared ESLint configs |

## Prerequisites

- Node.js >= 20
- pnpm 10
- Redis (for later steps)
- Neon Postgres (for later steps)

## Setup

```bash
pnpm install
cp .env.example .env   # then fill in secrets
```

## Scripts

```bash
pnpm install
cp .env.example .env   # fill in secrets

pnpm dev          # start web (:3000) + api (:3001) + worker together
pnpm build        # build all packages
pnpm typecheck    # typecheck all packages
pnpm db:migrate   # apply Drizzle migrations to Neon
```

Individual apps (optional):

```bash
pnpm dev:web
pnpm dev:api
pnpm dev:worker
```

## Ecommerce template (Slack → AI → GitHub → Slack)

See [docs/slack-github-ecommerce.md](./docs/slack-github-ecommerce.md).

On the canvas: **Load template → Slack → AI → GitHub → Slack**, attach credentials, edit the GitHub repo URL, Save, then point Slack Event Subscriptions at the webhook URL.

## Security note

Never commit `.env`. Use `.env.example` as the template.
