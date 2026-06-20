import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from 'cloudflare:workers';
import { NonRetryableError } from 'cloudflare:workflows';
import { eq, sql } from 'drizzle-orm';
import type { Bindings, PublishWorkflowParams } from '../env';
import { withDatabase } from '../db/client';
import { mediaAssets, posts, postTargets } from '../db/schema';
import { errorMessage } from '../lib/errors';
import {
  createStoryContainer,
  getContainerStatus,
  publishStoryContainer,
} from '../services/instagram';
import { createDownloadUrl } from '../services/r2-signing';
import { publishTelegramPhoto } from '../services/telegram';

type Target = {
  id: string;
  destination: string;
  status: string;
};

type PostJob = {
  id: string;
  caption: string;
  r2Key: string;
  targets: Target[];
};

export class PublishPostWorkflow extends WorkflowEntrypoint<Bindings, PublishWorkflowParams> {
  async run(event: WorkflowEvent<PublishWorkflowParams>, step: WorkflowStep): Promise<void> {
    const job = await step.do('load post', () => this.loadPost(event.payload.postId));

    for (const target of job.targets) {
      if (target.status === 'succeeded') {
        continue;
      }

      await step.do(`mark ${target.id} processing`, () => this.markTargetProcessing(target.id));

      try {
        const mediaUrl = await step.do(`sign media ${target.id}`, () =>
          createDownloadUrl(this.env, job.r2Key),
        );
        const externalId =
          target.destination === 'telegram'
            ? await this.publishTelegram(step, target, mediaUrl, job.caption)
            : await this.publishInstagramStory(step, target, mediaUrl);

        await step.do(`mark ${target.id} succeeded`, () =>
          this.updateTarget(target.id, {
            status: 'succeeded',
            externalId,
            errorCode: null,
            errorMessage: null,
          }),
        );
      } catch (error) {
        await step.do(`mark ${target.id} failed`, () =>
          this.updateTarget(target.id, {
            status: 'failed',
            errorCode: 'provider_error',
            errorMessage: errorMessage(error).slice(0, 2000),
          }),
        );
      }
    }

    await step.do('finalize post', () => this.finalizePost(job.id));
  }

  private async publishTelegram(
    step: WorkflowStep,
    target: Target,
    mediaUrl: string,
    caption: string,
  ): Promise<string> {
    return step.do(`publish telegram ${target.id}`, async () => {
      try {
        return await publishTelegramPhoto(this.env, mediaUrl, caption);
      } catch (error) {
        throw new NonRetryableError(errorMessage(error));
      }
    });
  }

  private async publishInstagramStory(
    step: WorkflowStep,
    target: Target,
    mediaUrl: string,
  ): Promise<string> {
    const containerId = await step.do(`create instagram container ${target.id}`, () =>
      createStoryContainer(this.env, mediaUrl),
    );

    let ready = false;
    for (let attempt = 1; attempt <= 12; attempt += 1) {
      const status = await step.do(`check instagram container ${target.id} ${attempt}`, () =>
        getContainerStatus(this.env, containerId),
      );

      if (status.status_code === 'FINISHED') {
        ready = true;
        break;
      }

      if (status.status_code === 'ERROR' || status.status_code === 'EXPIRED') {
        throw new Error(`Instagram container ${status.status_code}: ${status.status ?? ''}`);
      }

      await step.sleep(`wait for instagram container ${target.id} ${attempt}`, '5 seconds');
    }

    if (!ready) {
      throw new Error('Instagram container did not finish within one minute');
    }

    return step.do(`publish instagram story ${target.id}`, async () => {
      try {
        return await publishStoryContainer(this.env, containerId);
      } catch (error) {
        throw new NonRetryableError(errorMessage(error));
      }
    });
  }

  private async loadPost(postId: string): Promise<PostJob> {
    return withDatabase(this.env, async (database) => {
      const [post] = await database
        .select({
          id: posts.id,
          caption: posts.caption,
          r2Key: mediaAssets.r2Key,
        })
        .from(posts)
        .innerJoin(mediaAssets, eq(mediaAssets.id, posts.mediaAssetId))
        .where(eq(posts.id, postId))
        .limit(1);

      if (!post) {
        throw new NonRetryableError(`Post ${postId} was not found`);
      }

      const targets = await database
        .select({
          id: postTargets.id,
          destination: postTargets.destination,
          status: postTargets.status,
        })
        .from(postTargets)
        .where(eq(postTargets.postId, postId));

      return { ...post, targets };
    });
  }

  private async updateTarget(
    targetId: string,
    values: Partial<typeof postTargets.$inferInsert>,
  ): Promise<void> {
    await withDatabase(this.env, async (database) => {
      await database
        .update(postTargets)
        .set({ ...values, updatedAt: new Date() })
        .where(eq(postTargets.id, targetId));
    });
  }

  private async markTargetProcessing(targetId: string): Promise<void> {
    await withDatabase(this.env, async (database) => {
      await database
        .update(postTargets)
        .set({
          status: 'processing',
          errorCode: null,
          errorMessage: null,
          attemptCount: sql`${postTargets.attemptCount} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(postTargets.id, targetId));
    });
  }

  private async finalizePost(postId: string): Promise<void> {
    await withDatabase(this.env, async (database) => {
      const targets = await database
        .select({ status: postTargets.status })
        .from(postTargets)
        .where(eq(postTargets.postId, postId));
      const succeeded = targets.filter((target) => target.status === 'succeeded').length;
      const failed = targets.filter((target) => target.status === 'failed').length;
      const status =
        succeeded === targets.length
          ? 'succeeded'
          : failed === targets.length
            ? 'failed'
            : 'partial';

      await database
        .update(posts)
        .set({ status, updatedAt: new Date() })
        .where(eq(posts.id, postId));
    });
  }
}
