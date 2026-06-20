import { z } from 'zod';

export const supportedImageTypes = ['image/jpeg', 'image/png'] as const;
export const supportedTargets = ['instagram_story', 'telegram'] as const;

export const createUploadSchema = z.object({
  contentType: z.enum(supportedImageTypes),
  bytes: z
    .number()
    .int()
    .positive()
    .max(20 * 1024 * 1024),
});

export const createPostSchema = z
  .object({
    mediaAssetId: z.string().uuid(),
    caption: z.string().max(2200).default(''),
    targets: z.array(z.enum(supportedTargets)).min(1).max(supportedTargets.length),
    idempotencyKey: z.string().min(8).max(100),
  })
  .superRefine((value, context) => {
    if (value.targets.includes('telegram') && value.caption.length > 1024) {
      context.addIssue({
        code: 'custom',
        path: ['caption'],
        message: 'Telegram photo captions cannot exceed 1024 characters',
      });
    }

    if (new Set(value.targets).size !== value.targets.length) {
      context.addIssue({
        code: 'custom',
        path: ['targets'],
        message: 'Targets must be unique',
      });
    }
  });

export type CreateUploadInput = z.infer<typeof createUploadSchema>;
export type CreatePostInput = z.infer<typeof createPostSchema>;

export function extensionForContentType(contentType: CreateUploadInput['contentType']): string {
  return contentType === 'image/png' ? 'png' : 'jpg';
}
