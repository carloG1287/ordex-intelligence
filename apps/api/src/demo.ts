import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

const paths = new Set(
  [
    'branches',
    'customers',
    'financings',
    'installments',
    'installments/upcoming',
    'payments',
    'dashboard/summary',
    'dashboard/branches',
    'dashboard/recent-payments',
    'analytics/aging',
    'analytics/trends',
  ].map((path) => '/api/v1/' + path),
);

// The service has a single trusted caller. No forwarded client IP is trusted.
// Independent budgets keep rejected requests from consuming the service quota.
export function demoAccess(token: string, now = Date.now) {
  if (!/^[0-9a-f]{64}$/.test(token)) throw new Error('Invalid service configuration');
  const expected = Buffer.from('Bearer ' + token);
  let reset = now() + 60000,
    accepted = 0,
    rejected = 0;
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    res.setHeader('Cache-Control', 'private, no-store');
    const deny = (status: number) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json');
      if (status === 429)
        res.setHeader('Retry-After', String(Math.max(1, Math.ceil((reset - now()) / 1000))));
      res.end(JSON.stringify({ statusCode: status, message: 'Consulta no disponible' }));
    };
    if (now() >= reset) {
      reset = now() + 60000;
      accepted = 0;
      rejected = 0;
    }
    const path = req.url?.split('?')[0] ?? '';
    if (req.method !== 'GET' || !paths.has(path)) return deny(404);
    const supplied = Buffer.from(req.headers.authorization ?? '');
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected))
      return deny(++rejected > 60 ? 429 : 401);
    if (++accepted > 240) return deny(429);
    next();
  };
}
