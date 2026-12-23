BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE "Customer" ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Payment"
  ADD COLUMN "reversalReason" VARCHAR(300),
  ADD COLUMN "reversedBy" VARCHAR(64),
  ADD CONSTRAINT "reversal_evidence" CHECK (
    ("reversedAt" IS NULL AND "reversalReason" IS NULL AND "reversedBy" IS NULL)
    OR ("reversedAt" IS NOT NULL AND "reversalReason" IS NOT NULL AND
        length(trim("reversalReason")) >= 3 AND "reversedBy" IS NOT NULL)
  ) NOT VALID;
CREATE INDEX "Payment_reversedAt_idx" ON "Payment"("reversedAt");
CREATE TABLE "FinancialRequest" (
  "key" VARCHAR(128) PRIMARY KEY,
  "operation" VARCHAR(100) NOT NULL,
  "fingerprint" CHAR(64) NOT NULL,
  "response" JSONB NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
COMMIT;
