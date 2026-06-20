import type { Bindings } from '../env';
import { ApiError } from '../lib/errors';

type MetaErrorBody = {
  error?: {
    message?: string;
    type?: string;
    code?: number;
    error_subcode?: number;
  };
};

type ContainerResponse = MetaErrorBody & {
  id?: string;
};

type ContainerStatusResponse = MetaErrorBody & {
  id?: string;
  status?: string;
  status_code?: 'EXPIRED' | 'ERROR' | 'FINISHED' | 'IN_PROGRESS' | 'PUBLISHED';
};

function config(env: Bindings): {
  accountId: string;
  accessToken: string;
  baseUrl: string;
} {
  if (!env.INSTAGRAM_ACCOUNT_ID || !env.INSTAGRAM_ACCESS_TOKEN) {
    throw new ApiError(
      503,
      'instagram_not_configured',
      'Instagram account ID and access token are required',
    );
  }

  const version = env.META_GRAPH_API_VERSION ?? 'v25.0';
  return {
    accountId: env.INSTAGRAM_ACCOUNT_ID,
    accessToken: env.INSTAGRAM_ACCESS_TOKEN,
    baseUrl: `https://graph.instagram.com/${version}`,
  };
}

function metaError(body: MetaErrorBody, status: number): Error {
  const detail = body.error;
  return new Error(
    `Instagram API failed (${detail?.code ?? status}${
      detail?.error_subcode ? `/${detail.error_subcode}` : ''
    }): ${detail?.message ?? detail?.type ?? 'unknown error'}`,
  );
}

export async function createStoryContainer(env: Bindings, imageUrl: string): Promise<string> {
  const { accountId, accessToken, baseUrl } = config(env);
  const parameters = new URLSearchParams({
    image_url: imageUrl,
    media_type: 'STORIES',
    access_token: accessToken,
  });
  const response = await fetch(`${baseUrl}/${accountId}/media`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: parameters,
  });
  const body = await response.json<ContainerResponse>();

  if (!response.ok || !body.id) {
    throw metaError(body, response.status);
  }

  return body.id;
}

export async function getContainerStatus(
  env: Bindings,
  containerId: string,
): Promise<ContainerStatusResponse> {
  const { accessToken, baseUrl } = config(env);
  const url = new URL(`${baseUrl}/${containerId}`);
  url.searchParams.set('fields', 'status_code,status');
  url.searchParams.set('access_token', accessToken);
  const response = await fetch(url);
  const body = await response.json<ContainerStatusResponse>();

  if (!response.ok || body.error) {
    throw metaError(body, response.status);
  }

  return body;
}

export async function publishStoryContainer(env: Bindings, containerId: string): Promise<string> {
  const { accountId, accessToken, baseUrl } = config(env);
  const parameters = new URLSearchParams({
    creation_id: containerId,
    access_token: accessToken,
  });
  const response = await fetch(`${baseUrl}/${accountId}/media_publish`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: parameters,
  });
  const body = await response.json<ContainerResponse>();

  if (!response.ok || !body.id) {
    throw metaError(body, response.status);
  }

  return body.id;
}
