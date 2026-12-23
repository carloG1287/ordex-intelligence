import { z } from 'zod';

export const environment = z
  .object({
    DATABASE_URL: z
      .string()
      .url()
      .refine((value) => /^postgres(ql)?:\/\//.test(value)),
    API_PORT: z.coerce.number().int().min(1024).max(65535).default(4100),
    API_HOST: z.enum(['127.0.0.1', '0.0.0.0']).default('127.0.0.1'),
    APP_MODE: z.enum(['private-development', 'production']).default('production'),
    PRIVATE_WRITE_KEY: z.string().min(32).max(256).optional(),
    PUBLIC_DEMO_MODE: z.enum(['true', 'false']).default('false'),
    DEMO_API_TOKEN: z
      .string()
      .regex(/^[0-9a-f]{64}$/)
      .optional(),
    ENABLE_DOCS: z.enum(['true', 'false']).default('false'),
  })
  .refine(
    (config) =>
      config.PUBLIC_DEMO_MODE === 'true'
        ? Boolean(config.DEMO_API_TOKEN) &&
          config.APP_MODE === 'production' &&
          !config.PRIVATE_WRITE_KEY &&
          config.ENABLE_DOCS === 'false'
        : config.DEMO_API_TOKEN === undefined,
    'Incompatible demo configuration',
  );
