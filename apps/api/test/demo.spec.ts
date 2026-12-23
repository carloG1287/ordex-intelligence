import { Test } from '@nestjs/testing';
import request from 'supertest';
import { randomBytes } from 'node:crypto';
import { AppModule, Database } from '../src/app.module';
import { configure } from '../src/http';
import { environment } from '../src/environment';
import { demoAccess } from '../src/demo';
import type { IncomingMessage, ServerResponse } from 'node:http';

const token = randomBytes(32).toString('hex');
it('refuses mixed private and public credentials and unsafe demo configurations', () => {
  const config = {
    DATABASE_URL: 'postgresql://postgres/demo',
    PUBLIC_DEMO_MODE: 'true',
    DEMO_API_TOKEN: token,
  };
  expect(environment.safeParse(config).success).toBe(true);
  for (const extra of [
    { DEMO_API_TOKEN: undefined },
    { DEMO_API_TOKEN: 'short' },
    { APP_MODE: 'private-development' },
    { ENABLE_DOCS: 'true' },
    { PRIVATE_WRITE_KEY: token },
    { PUBLIC_DEMO_MODE: 'false' },
  ]) {
    expect(environment.safeParse({ ...config, ...extra }).success).toBe(false);
  }
});
it('blocks diagnostics, mutations, alternate paths and missing service authentication before routing', async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(Database)
    .useValue({})
    .compile();
  const app = module.createNestApplication({ logger: false });
  configure(app, true, token);
  await app.init();
  try {
    const client = request(app.getHttpServer());
    const auth = 'Bearer ' + token;
    for (const url of [
      '/docs',
      '/docs-json',
      '/docs-yaml',
      '/api/v1/health',
      '/api/v1/analytics/portfolio',
      '/api/v1/customers/1',
      '/api/v1/customers/',
      '/api/v1/%70ayments',
      '/admin',
      '/.env',
    ]) {
      await client.get(url).set('Authorization', auth).expect(404);
    }
    const path = '/api/v1/payments';
    for (const method of ['post', 'patch', 'delete', 'put', 'head', 'options'] as const) {
      await client[method](path).set('Authorization', auth).expect(404);
    }
    await client
      .post(path + '/1/reverse')
      .set('Authorization', auth)
      .expect(404);
    await client.get(path).expect(401);
    await client
      .get(path)
      .set('Authorization', 'Bearer ' + randomBytes(32).toString('hex'))
      .expect(401);
    const invalid = await client
      .get(path + '?invalid=private')
      .set('Authorization', auth)
      .expect(400);
    expect(invalid.body).toEqual({ statusCode: 400, message: 'Consulta no disponible' });
  } finally {
    await app.close();
  }
});
it('enforces separate process quotas with automatic expiry', () => {
  let now = 0;
  const access = demoAccess(token, () => now);
  const attempt = (valid: boolean) => {
    const reply = { setHeader: jest.fn(), end: jest.fn(), statusCode: 200 };
    access(
      {
        url: '/api/v1/branches',
        method: 'GET',
        headers: { authorization: valid ? 'Bearer ' + token : '' },
      } as IncomingMessage,
      reply as unknown as ServerResponse,
      () => {},
    );
    return reply.statusCode;
  };
  for (let i = 0; i < 60; i++) expect(attempt(false)).toBe(401);
  expect(attempt(false)).toBe(429);
  for (let i = 0; i < 240; i++) expect(attempt(true)).toBe(200);
  expect(attempt(true)).toBe(429);
  now = 60000;
  expect(attempt(true)).toBe(200);
});
