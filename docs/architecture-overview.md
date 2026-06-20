# CrossPost: Architecture Overview

## Purpose

CrossPost publishes one photo to Instagram and Telegram from a distraction-free iOS app.
It exists to share with friends who do not use Instagram, avoid opening the Instagram feed,
and provide a focused full-stack learning project.

CrossPost is outbound-only. It never reads, scrapes, or polls Instagram.

## Initial product scope

- Native SwiftUI client.
- Photo selection or capture.
- Caption and destination selection.
- Instagram Story publishing.
- Telegram group publishing.
- Per-destination status and manual retry.
- A small invited user set, not a public SaaS product.

Feed publishing, video, editing, history, and public onboarding are later milestones.

## System

1. The authenticated app requests an upload slot.
2. The backend returns a short-lived R2 upload URL.
3. The app uploads directly to private R2 storage and confirms completion.
4. The app creates a post using an idempotency key.
5. The API records the post and returns `202 Accepted`.
6. A Cloudflare Workflow publishes each target independently.
7. The app polls post status and displays partial success accurately.

## Selected technology

- SwiftUI for iOS.
- TypeScript, Hono, and Zod for the HTTP API.
- Cloudflare Workers for request handling.
- Cloudflare Workflows for durable multi-step publishing.
- Private Cloudflare R2 storage with short-lived signed URLs.
- Managed Postgres reached through Cloudflare Hyperdrive.
- Drizzle for schema and migrations.
- Sign in with Apple for multi-user authentication.

The first backend spike uses a single bootstrap bearer token. It is temporary and must be
removed before inviting other users.

## Important design rules

- Credentials remain server-side and encrypted at rest.
- The Telegram bot token is infrastructure; Telegram chat IDs are destinations.
- The R2 object key is stored instead of a permanent public URL.
- A logical post has independent target records and may partially succeed.
- Each create-post request has an idempotency key.
- Media can have destination-specific variants later because Feed, Story, and Telegram have
  different presentation requirements.
- Media is deleted automatically after a short retry window.

## Platform boundary

Instagram publishing uses the official Instagram API with Instagram Login. Users need an
Instagram professional account. This login path does not require a connected Facebook Page.
During development, accounts must have the appropriate app/tester access; broader distribution
would require Meta review and advanced access.
