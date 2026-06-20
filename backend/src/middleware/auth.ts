import { createMiddleware } from 'hono/factory';
import type { AppContext } from '../env';
import { ApiError } from '../lib/errors';

async function digest(value: string): Promise<Uint8Array> {
  const bytes = new TextEncoder().encode(value);
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
}

async function secretsEqual(left: string, right: string): Promise<boolean> {
  const [leftDigest, rightDigest] = await Promise.all([digest(left), digest(right)]);
  let difference = 0;

  for (let index = 0; index < leftDigest.length; index += 1) {
    difference |= leftDigest[index]! ^ rightDigest[index]!;
  }

  return difference === 0;
}

export const bootstrapAuth = createMiddleware<AppContext>(async (c, next) => {
  const configuredToken = c.env.BOOTSTRAP_API_TOKEN;
  const userId = c.env.BOOTSTRAP_USER_ID;

  if (!configuredToken || !userId) {
    throw new ApiError(503, 'auth_not_configured', 'Bootstrap authentication is not configured');
  }

  const authorization = c.req.header('Authorization');
  const presentedToken = authorization?.startsWith('Bearer ')
    ? authorization.slice('Bearer '.length)
    : undefined;

  if (!presentedToken || !(await secretsEqual(presentedToken, configuredToken))) {
    throw new ApiError(401, 'unauthorized', 'A valid bearer token is required');
  }

  c.set('userId', userId);
  await next();
});
