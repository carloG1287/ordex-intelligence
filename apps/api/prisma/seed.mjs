import { readFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { seedConfig } from './seed-config.mjs';

async function run() {
  const { seed, date } = seedConfig(process.env);
  const sql = readFileSync(new URL('./seed.sql', import.meta.url), 'utf8');
  const client = new PrismaClient();
  try {
    await client.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT set_config('ordex.seed',${String(seed)},true) AS seed, set_config('ordex.reference',${date},true) AS reference`;
        // Fixed, versioned DO block. Only the parameterized call above accepts input.
        await tx.$executeRawUnsafe(sql);
      },
      { timeout: 60000 },
    );
    console.log('Demo seed committed.');
  } finally {
    await client.$disconnect();
  }
}
run().catch(() => {
  console.error(
    'Seed refused or failed. Verify the demo target, empty tables, parameters and migrations.',
  );
  process.exitCode = 1;
});
