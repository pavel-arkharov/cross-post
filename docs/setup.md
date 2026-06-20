# External service setup

Do not put any secret from this checklist in Git.

## Cloudflare

1. Create or select a Cloudflare account.
2. Create a private R2 bucket named `crosspost-media`.
3. Create an R2 API token scoped to object read/write for that bucket.
4. Create a managed Postgres database, for example Supabase or Neon.
5. Create a Hyperdrive configuration that points to Postgres.
6. Update `backend/wrangler.jsonc` with the Hyperdrive binding ID before deployment.
7. Add Worker secrets listed in `backend/.dev.vars.example`.

Local development can use the included Postgres container and authenticated proxy uploads.

## Telegram

1. Open the verified `@BotFather` account.
2. Run `/newbot` and save the returned token securely.
3. Add the bot to the destination group.
4. Send a message in that group.
5. Call `getUpdates` once and read `message.chat.id` from the response.
6. Set the bot token and chat ID as Worker secrets.

The bot token is global infrastructure. The chat ID is a destination and will move into the
database when destination onboarding is implemented.

## Meta / Instagram

1. Convert the publishing Instagram account to a professional account if it is still personal.
2. In Meta for Developers, create an app and add the Instagram product.
3. Configure **Instagram API with Instagram Login**, not the legacy Facebook Login flow.
4. Add the exact OAuth redirect URI that the backend will expose.
5. Request the basic and content-publishing permissions shown by the current Meta dashboard.
6. Add the Instagram account/app user as a tester or role while the app is in development.
7. Complete the login flow and obtain the professional account ID and access token.
8. Store the account ID and token as Worker secrets for the first spike.

Use Graph API `v25.0` initially and keep the version configurable.

## Apple

No Apple web configuration is needed for the single-user backend spike. Before onboarding
another user:

1. Register the Xcode bundle identifier.
2. Enable Sign in with Apple for the App ID.
3. Implement native Sign in with Apple in the iOS app.
4. Verify Apple identity tokens in the backend and replace bootstrap authentication.
