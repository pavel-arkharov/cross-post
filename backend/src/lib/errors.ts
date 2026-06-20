import type { Context } from 'hono';
import { ZodError } from 'zod';

export class ApiError extends Error {
  constructor(
    public readonly status: 400 | 401 | 403 | 404 | 409 | 413 | 422 | 500 | 503,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export function errorResponse(error: unknown, c: Context): Response {
  if (error instanceof ApiError) {
    return c.json(
      {
        error: {
          code: error.code,
          message: error.message,
        },
      },
      error.status,
    );
  }

  if (error instanceof ZodError) {
    return c.json(
      {
        error: {
          code: 'validation_error',
          message: 'Request validation failed',
          details: error.issues,
        },
      },
      422,
    );
  }

  console.error(error);
  return c.json(
    {
      error: {
        code: 'internal_error',
        message: 'Internal server error',
      },
    },
    500,
  );
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
