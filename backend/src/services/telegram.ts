import type { Bindings } from '../env';
import { ApiError } from '../lib/errors';

type TelegramResponse = {
  ok: boolean;
  result?: {
    message_id: number;
  };
  description?: string;
  error_code?: number;
};

export async function publishTelegramPhoto(
  env: Bindings,
  imageUrl: string,
  caption: string,
): Promise<string> {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) {
    throw new ApiError(
      503,
      'telegram_not_configured',
      'Telegram bot token and chat ID are required',
    );
  }

  const response = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendPhoto`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      chat_id: env.TELEGRAM_CHAT_ID,
      photo: imageUrl,
      caption: caption || undefined,
    }),
  });
  const body = await response.json<TelegramResponse>();

  if (!response.ok || !body.ok || !body.result) {
    throw new Error(
      `Telegram publish failed (${body.error_code ?? response.status}): ${
        body.description ?? 'unknown error'
      }`,
    );
  }

  return String(body.result.message_id);
}
