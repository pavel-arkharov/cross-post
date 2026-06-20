import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import type { Bindings } from '../env';
import { ApiError } from '../lib/errors';
import { schema } from './schema';

export type Database = PostgresJsDatabase<typeof schema>;

function databaseUrl(env: Bindings): string {
  const url = env.HYPERDRIVE?.connectionString ?? env.DATABASE_URL;

  if (!url) {
    throw new ApiError(503, 'database_not_configured', 'Database connection is not configured');
  }

  return url;
}

export async function withDatabase<T>(
  env: Bindings,
  callback: (database: Database) => Promise<T>,
): Promise<T> {
  const client = postgres(databaseUrl(env), {
    max: 1,
    prepare: false,
  });
  const database = drizzle(client, { schema });

  try {
    return await callback(database);
  } finally {
    await client.end({ timeout: 1 });
  }
}
