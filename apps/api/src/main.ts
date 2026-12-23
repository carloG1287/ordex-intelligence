import 'reflect-metadata';
import { configure } from './http';
import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';
import { environment } from './environment';

async function bootstrap() {
  const config = environment.parse(process.env);
  const app = await NestFactory.create(AppModule, { logger: ['warn', 'error'] });
  app.enableShutdownHooks();
  configure(
    app,
    config.APP_MODE === 'private-development' && config.ENABLE_DOCS === 'true',
    config.DEMO_API_TOKEN,
  );
  await app.listen(config.API_PORT, config.API_HOST);
}
void bootstrap().catch(() => {
  console.error('API startup failed. Check configuration.');
  process.exit(1);
});
