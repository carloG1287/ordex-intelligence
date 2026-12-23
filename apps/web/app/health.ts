import { z } from 'zod';
import type { HealthResponse } from '@ordex-bi/shared';

const response = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('ok'),
    database: z.literal('up'),
    checkedAt: z.string().datetime(),
  }),
  z.object({
    status: z.literal('unavailable'),
    database: z.literal('down'),
    checkedAt: z.string().datetime(),
  }),
]);
export async function readHealth(): Promise<HealthResponse | null> {
  const origin = z
    .enum(['http://api:4100', 'http://127.0.0.1:4100'])
    .parse(process.env.API_ORIGIN ?? 'http://127.0.0.1:4100');
  try {
    const result = await fetch(origin + '/api/v1/health', {
      cache: 'no-store',
      signal: AbortSignal.timeout(4500),
    });
    const health = response.parse(await result.json());
    return result.status === (health.status === 'ok' ? 200 : 503) ? health : null;
  } catch {
    return null;
  }
}
