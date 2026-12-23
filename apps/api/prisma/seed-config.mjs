import { z } from 'zod';

const config = z.object({
  ALLOW_DEMO_SEED: z.literal('yes'),
  DATABASE_URL: z
    .string()
    .regex(
      /^postgresql:\/\/ordex_demo:[a-f0-9]{64}@postgres:5432\/ordex_bi_demo\?schema=public&connect_timeout=3&connection_limit=5$/,
    ),
  DEMO_SEED: z
    .string()
    .regex(/^\d{1,9}$/)
    .transform(Number),
  DEMO_DATE: z
    .string()
    .date()
    .refine((date) => date >= '2001-01-01' && date <= '2099-12-31'),
});
export function seedConfig(input) {
  const result = config.safeParse(input);
  if (!result.success) throw new Error('Invalid or unauthorized demo configuration');
  return { seed: result.data.DEMO_SEED, date: result.data.DEMO_DATE };
}
