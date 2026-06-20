# CrossPost

CrossPost is a small iOS application that publishes one photo to selected destinations,
initially Instagram Stories and a Telegram chat, without opening Instagram.

## Repository

- `ios/` — SwiftUI application placeholder; the Xcode project will be created later.
- `backend/` — Cloudflare Worker API, Workflows publisher, R2 integration, and Postgres schema.
- `docs/` — product and architecture documentation.
- `docs/adr/` — architecture decision records.

## Start the backend

Requirements: Node.js 24+, pnpm 11+, and optionally Docker for local Postgres.

```bash
cp backend/.dev.vars.example backend/.dev.vars
pnpm install
pnpm --dir backend db:start
pnpm --dir backend db:migrate
pnpm dev
```

The health endpoint is `http://localhost:8787/health`.

Cloud accounts are not required for the health check or unit tests. Upload and publishing
flows require the service configuration described in [setup.md](docs/setup.md).
