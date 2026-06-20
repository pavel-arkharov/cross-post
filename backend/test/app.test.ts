import { describe, expect, it } from 'vitest';
import { app } from '../src/app';
import type { Bindings } from '../src/env';

const env = {
  APP_ENV: 'test',
  BOOTSTRAP_API_TOKEN: 'test-secret',
  BOOTSTRAP_USER_ID: '00000000-0000-4000-8000-000000000001',
  R2_BUCKET_NAME: 'test',
} as unknown as Bindings;

describe('application', () => {
  it('reports health without authentication', async () => {
    const response = await app.request('/health', {}, env);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      service: 'crosspost-backend',
      status: 'ok',
      environment: 'test',
    });
  });

  it('protects versioned API routes', async () => {
    const response = await app.request('/v1/posts/missing', {}, env);

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      error: {
        code: 'unauthorized',
      },
    });
  });

  it('returns a consistent not-found response', async () => {
    const response = await app.request('/missing', {}, env);

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toMatchObject({
      error: {
        code: 'not_found',
      },
    });
  });
});
