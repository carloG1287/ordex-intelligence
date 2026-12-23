'use strict';
if (
  process.env.NODE_ENV !== 'test' ||
  process.env.INTEGRATION !== 'true' ||
  !/^postgresql:\/\/ordex_test:[a-f0-9]{64}@test-db:5432\/ordex_bi_test$/.test(
    process.env.DATABASE_URL || '',
  )
) {
  throw new Error('Refusing to use any database except the isolated test service');
}
