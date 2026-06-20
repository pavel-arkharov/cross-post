import { describe, expect, it } from 'vitest';
import {
  createPostSchema,
  createUploadSchema,
  extensionForContentType,
} from '../src/lib/validation';

describe('request validation', () => {
  it('accepts the initial photo upload formats', () => {
    expect(
      createUploadSchema.parse({
        contentType: 'image/jpeg',
        bytes: 1024,
      }),
    ).toEqual({
      contentType: 'image/jpeg',
      bytes: 1024,
    });
    expect(extensionForContentType('image/png')).toBe('png');
  });

  it('rejects duplicate targets and oversized Telegram captions', () => {
    expect(() =>
      createPostSchema.parse({
        mediaAssetId: '00000000-0000-4000-8000-000000000001',
        caption: 'x'.repeat(1025),
        targets: ['telegram', 'telegram'],
        idempotencyKey: 'request-123',
      }),
    ).toThrow();
  });
});
