# CrossPost backend

Cloudflare Worker API and durable publishing workflow.

## Local development

```bash
cp .dev.vars.example .dev.vars
pnpm db:start
pnpm db:migrate
pnpm dev
```

Useful checks:

```bash
pnpm format:check
pnpm typecheck
pnpm test
pnpm exec wrangler deploy --dry-run
```

## API flow

1. `POST /v1/uploads`
2. Upload the bytes using the returned `PUT` request.
3. `POST /v1/uploads/{mediaAssetId}/complete`
4. `POST /v1/posts`
5. Poll `GET /v1/posts/{postId}`

All `/v1/*` endpoints currently require:

```text
Authorization: Bearer <BOOTSTRAP_API_TOKEN>
```

See [the OpenAPI file](../api/openapi.yaml) and [service setup](../docs/setup.md).
