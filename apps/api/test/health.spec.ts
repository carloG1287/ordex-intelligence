import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule, Database } from '../src/app.module';
import { configure } from '../src/http';
import { environment } from '../src/environment';

it('validates the database URL and rejects invalid ports', () => {
  expect(environment.safeParse({ DATABASE_URL: 'https://example.test' }).success).toBe(false);
  expect(
    environment.safeParse({ DATABASE_URL: 'postgresql://postgres/demo', API_PORT: 70000 }).success,
  ).toBe(false);
});
it('reports database failures without disclosing connection details', async () => {
  const db = {
    $queryRaw: jest
      .fn()
      .mockResolvedValueOnce([{ value: 1 }])
      .mockRejectedValueOnce(new Error('private details')),
  };
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(Database)
    .useValue(db)
    .compile();
  const app = module.createNestApplication();
  configure(app, false);
  await app.init();
  try {
    const client = request(app.getHttpServer());
    await client.get('/docs').expect(404);
    await client.get('/docs-json').expect(404);
    const ok = await client.get('/api/v1/health').expect(200);
    expect(ok.body).toMatchObject({ status: 'ok', database: 'up' });
    const failed = await client.get('/api/v1/health').expect(503);
    expect(failed.body).toMatchObject({ status: 'unavailable', database: 'down' });
    expect(failed.text).not.toContain('private details');
  } finally {
    await app.close();
  }
});
