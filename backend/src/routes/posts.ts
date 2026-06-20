import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import type { AppContext } from '../env';
import { withDatabase } from '../db/client';
import { mediaAssets, posts, postTargets } from '../db/schema';
import { ApiError } from '../lib/errors';
import { createPostSchema } from '../lib/validation';

export const postRoutes = new Hono<AppContext>();

postRoutes.post('/', async (c) => {
  const userId = c.get('userId');
  const input = createPostSchema.parse(await c.req.json());
  let created = false;

  const postId = await withDatabase(c.env, async (database) =>
    database.transaction(async (transaction) => {
      const [mediaAsset] = await transaction
        .select({ id: mediaAssets.id, status: mediaAssets.status })
        .from(mediaAssets)
        .where(and(eq(mediaAssets.id, input.mediaAssetId), eq(mediaAssets.userId, userId)))
        .limit(1);

      if (!mediaAsset) {
        throw new ApiError(404, 'media_asset_not_found', 'Media asset was not found');
      }

      if (mediaAsset.status !== 'uploaded') {
        throw new ApiError(409, 'upload_incomplete', 'Media upload is not complete');
      }

      const candidateId = crypto.randomUUID();
      const [insertedPost] = await transaction
        .insert(posts)
        .values({
          id: candidateId,
          userId,
          mediaAssetId: input.mediaAssetId,
          caption: input.caption,
          idempotencyKey: input.idempotencyKey,
          status: 'queued',
        })
        .onConflictDoNothing({
          target: [posts.userId, posts.idempotencyKey],
        })
        .returning({ id: posts.id });

      if (!insertedPost) {
        const [existingPost] = await transaction
          .select({ id: posts.id })
          .from(posts)
          .where(and(eq(posts.userId, userId), eq(posts.idempotencyKey, input.idempotencyKey)))
          .limit(1);

        if (!existingPost) {
          throw new ApiError(409, 'idempotency_conflict', 'Could not resolve idempotent post');
        }

        return existingPost.id;
      }

      await transaction.insert(postTargets).values(
        input.targets.map((destination) => ({
          id: crypto.randomUUID(),
          postId: insertedPost.id,
          destination,
          status: 'queued',
        })),
      );
      created = true;
      return insertedPost.id;
    }),
  );

  await c.env.PUBLISH_POST.createBatch([
    {
      id: `post-${postId}`,
      params: { postId },
    },
  ]);

  c.header('Location', `/v1/posts/${postId}`);
  return c.json({ id: postId, status: 'queued', idempotentReplay: !created }, 202);
});

postRoutes.get('/:postId', async (c) => {
  const userId = c.get('userId');
  const postId = c.req.param('postId');

  const result = await withDatabase(c.env, async (database) => {
    const [post] = await database
      .select({
        id: posts.id,
        caption: posts.caption,
        status: posts.status,
        createdAt: posts.createdAt,
        updatedAt: posts.updatedAt,
      })
      .from(posts)
      .where(and(eq(posts.id, postId), eq(posts.userId, userId)))
      .limit(1);

    if (!post) {
      throw new ApiError(404, 'post_not_found', 'Post was not found');
    }

    const targets = await database
      .select({
        destination: postTargets.destination,
        status: postTargets.status,
        externalId: postTargets.externalId,
        errorCode: postTargets.errorCode,
        errorMessage: postTargets.errorMessage,
        attemptCount: postTargets.attemptCount,
        updatedAt: postTargets.updatedAt,
      })
      .from(postTargets)
      .where(eq(postTargets.postId, post.id));

    return { ...post, targets };
  });

  return c.json(result);
});
