# ADR 0001: Backend architecture

- Status: accepted
- Date: 2026-06-20

## Decision

Build the backend as a TypeScript Cloudflare Worker with a Hono HTTP API, Cloudflare Workflows
for publishing, private R2 object storage, and managed Postgres accessed through Hyperdrive.

## Request lifecycle

```text
iOS -> API: request upload slot
API -> iOS: signed R2 PUT URL
iOS -> R2: upload media
iOS -> API: confirm upload, create post
API -> Postgres: post + target records
API -> Workflow: start durable publish job
API -> iOS: 202 Accepted + post ID
Workflow -> Instagram / Telegram: publish independently
Workflow -> Postgres: target and aggregate status
```

## Rationale

- Workers and R2 keep the API small and operationally light.
- Direct-to-R2 upload avoids buffering media in the Worker and avoids coupling publishing to a
  mobile HTTP connection.
- Workflows fit Instagram's create-container, wait, inspect, and publish sequence.
- Postgres provides transferable relational database experience.
- Hyperdrive is the Worker-to-Postgres connection layer, not a database alternative.
- Separate post targets make partial failure and targeted retry representable.

## Authentication

The initial private spike accepts one bootstrap bearer token and maps it to one user ID.
Before any friend is onboarded, replace it with Sign in with Apple token verification and
persist users by stable Apple subject.

Instagram account linking is a separate OAuth flow using Instagram Login. Access tokens must
be encrypted with an application key before database storage.

## Reliability

- API post creation is idempotent by `(user_id, idempotency_key)`.
- Workflow instance IDs are derived from post IDs.
- Each destination records status, external ID, error code, error text, and attempts.
- External publishing calls are not assumed to be exactly-once. Automatic retries must be
  conservative where a provider offers no idempotency key.
- R2 media remains available for a bounded retry period and is then removed.

## First implementation slice

- Photos only.
- Instagram Story and Telegram targets.
- One bootstrap user.
- Status polling rather than push notifications.
- Environment-based Instagram account and Telegram chat configuration.

Database-backed platform account linking, destination management, video, Feed posts, editing,
and history screens follow after the end-to-end slice works.

## Alternatives considered

- D1 would reduce infrastructure but would not meet the Postgres learning goal.
- A conventional Node server and queue would be portable but add hosting and worker operations.
- A synchronous Worker request would be simpler initially but is fragile around Instagram media
  processing and mobile disconnects.
