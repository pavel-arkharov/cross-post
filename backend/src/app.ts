import { Hono } from 'hono';
import { requestId } from 'hono/request-id';
import { secureHeaders } from 'hono/secure-headers';
import type { AppContext } from './env';
import { errorResponse } from './lib/errors';
import { bootstrapAuth } from './middleware/auth';
import { postRoutes } from './routes/posts';
import { uploadRoutes } from './routes/uploads';

export const app = new Hono<AppContext>();

app.use('*', requestId());
app.use('*', secureHeaders());

app.get('/health', (c) =>
  c.json({
    service: 'crosspost-backend',
    status: 'ok',
    environment: c.env?.APP_ENV ?? 'unknown',
  }),
);

app.use('/v1/*', bootstrapAuth);
app.route('/v1/uploads', uploadRoutes);
app.route('/v1/posts', postRoutes);

app.notFound((c) =>
  c.json(
    {
      error: {
        code: 'not_found',
        message: 'Route not found',
      },
    },
    404,
  ),
);

app.onError(errorResponse);
