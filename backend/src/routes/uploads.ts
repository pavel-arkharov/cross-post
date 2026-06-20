import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import type { AppContext } from '../env';
import { withDatabase } from '../db/client';
import { mediaAssets, users } from '../db/schema';
import { ApiError } from '../lib/errors';
import {
  createUploadSchema,
  extensionForContentType,
  type CreateUploadInput,
} from '../lib/validation';
import { canCreatePresignedUrls, createUploadUrl } from '../services/r2-signing';

export const uploadRoutes = new Hono<AppContext>();

uploadRoutes.post('/', async (c) => {
  const userId = c.get('userId');
  const input = createUploadSchema.parse(await c.req.json());
  const mediaAssetId = crypto.randomUUID();
  const key = `users/${userId}/${mediaAssetId}.${extensionForContentType(input.contentType)}`;
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  if (c.env.APP_ENV === 'production' && !canCreatePresignedUrls(c.env)) {
    throw new ApiError(
      503,
      'r2_signing_not_configured',
      'Production uploads require R2 signing credentials',
    );
  }

  await withDatabase(c.env, async (database) => {
    await database.insert(users).values({ id: userId }).onConflictDoNothing({ target: users.id });
    await database.insert(mediaAssets).values({
      id: mediaAssetId,
      userId,
      r2Key: key,
      contentType: input.contentType,
      bytes: input.bytes,
      status: 'pending_upload',
      expiresAt,
    });
  });

  if (canCreatePresignedUrls(c.env)) {
    return c.json(
      {
        mediaAssetId,
        upload: {
          method: 'PUT',
          url: await createUploadUrl(c.env, key, input.contentType),
          headers: {
            'content-type': input.contentType,
          },
          expiresInSeconds: 15 * 60,
        },
      },
      201,
    );
  }

  const proxyUrl = new URL(`/v1/uploads/${mediaAssetId}/content`, c.req.url);
  return c.json(
    {
      mediaAssetId,
      upload: {
        method: 'PUT',
        url: proxyUrl.toString(),
        headers: {
          'content-type': input.contentType,
        },
        expiresInSeconds: 24 * 60 * 60,
      },
      developmentProxy: true,
    },
    201,
  );
});

uploadRoutes.put('/:mediaAssetId/content', async (c) => {
  if (c.env.APP_ENV === 'production') {
    throw new ApiError(404, 'not_found', 'Route not found');
  }

  const mediaAsset = await findMediaAsset(c.env, c.get('userId'), c.req.param('mediaAssetId'));
  const contentType = c.req.header('content-type');

  if (contentType !== mediaAsset.contentType) {
    throw new ApiError(422, 'content_type_mismatch', 'Uploaded content type does not match');
  }

  const contentLength = Number(c.req.header('content-length'));
  if (Number.isFinite(contentLength) && contentLength !== mediaAsset.bytes) {
    throw new ApiError(422, 'content_length_mismatch', 'Uploaded byte count does not match');
  }

  const object = await c.env.MEDIA_BUCKET.put(mediaAsset.r2Key, c.req.raw.body, {
    httpMetadata: {
      contentType: mediaAsset.contentType,
    },
    customMetadata: {
      mediaAssetId: mediaAsset.id,
      userId: mediaAsset.userId,
    },
  });

  await markUploaded(c.env, mediaAsset.id, object.httpEtag);
  return c.body(null, 204);
});

uploadRoutes.post('/:mediaAssetId/complete', async (c) => {
  const mediaAsset = await findMediaAsset(c.env, c.get('userId'), c.req.param('mediaAssetId'));
  const object = await c.env.MEDIA_BUCKET.head(mediaAsset.r2Key);

  if (!object) {
    throw new ApiError(409, 'upload_not_found', 'The uploaded R2 object was not found');
  }

  if (object.size !== mediaAsset.bytes) {
    throw new ApiError(422, 'content_length_mismatch', 'Uploaded byte count does not match');
  }

  await markUploaded(c.env, mediaAsset.id, object.httpEtag);
  return c.json({ mediaAssetId: mediaAsset.id, status: 'uploaded' });
});

async function findMediaAsset(env: AppContext['Bindings'], userId: string, mediaAssetId: string) {
  return withDatabase(env, async (database) => {
    const [mediaAsset] = await database
      .select()
      .from(mediaAssets)
      .where(and(eq(mediaAssets.id, mediaAssetId), eq(mediaAssets.userId, userId)))
      .limit(1);

    if (!mediaAsset) {
      throw new ApiError(404, 'media_asset_not_found', 'Media asset was not found');
    }

    return mediaAsset;
  });
}

async function markUploaded(
  env: AppContext['Bindings'],
  mediaAssetId: string,
  r2Etag: string,
): Promise<void> {
  await withDatabase(env, async (database) => {
    await database
      .update(mediaAssets)
      .set({
        status: 'uploaded',
        r2Etag,
      })
      .where(eq(mediaAssets.id, mediaAssetId));
  });
}
