DO $demo$
DECLARE
  seed_value integer := current_setting('ordex.seed')::integer;
  ref_date date := current_setting('ordex.reference')::date;
  start_date date := (date_trunc('month', ref_date::timestamp) - interval '11 months')::date;
  origin timestamptz := start_date::timestamp AT TIME ZONE 'America/Caracas';
BEGIN
  IF current_database() <> 'ordex_bi_demo' OR current_user <> 'ordex_demo'
     OR current_schema() <> 'public' OR seed_value NOT BETWEEN 0 AND 999999999
     OR ref_date NOT BETWEEN DATE '2001-01-01' AND DATE '2099-12-31' THEN
    RAISE EXCEPTION 'Unexpected demo target or settings';
  END IF;

  LOCK TABLE "Role", "User", "Branch", "Customer", "Financing", "Installment",
             "Payment", "PaymentAllocation", "AuditLog" IN SHARE ROW EXCLUSIVE MODE;
  IF EXISTS (SELECT 1 FROM "Branch" UNION ALL SELECT 1 FROM "Customer"
      UNION ALL SELECT 1 FROM "Role" UNION ALL SELECT 1 FROM "User"
      UNION ALL SELECT 1 FROM "AuditLog") THEN
    RAISE EXCEPTION 'Demo tables must be empty';
  END IF;

  INSERT INTO "Role" ("code","createdAt")
  SELECT role_name, origin FROM unnest(ARRAY['ADMIN','ANALYST','OPERATOR','DEMO']) role_name;

  INSERT INTO "Branch" ("id","code","name","createdAt","updatedAt")
  SELECT md5('branch-'||n)::uuid, 'S0'||n,
    (ARRAY['Centro','Los Pinos','Mirador','La Ribera','El Parque'])[n],
    origin, origin FROM generate_series(1,5) n;

  INSERT INTO "Customer" ("id","code","name","email","branchId","createdAt","updatedAt")
  SELECT md5('customer-'||n)::uuid, 'CLI-'||lpad(n::text,4,'0'),
    (ARRAY['Ana','Diego','María','Luis','Clara','Iván','Laura','Pedro','Eva','Joel'])[1+(n+seed_value)%10]
    ||' '||(ARRAY['Vera','Rojas','Luna','Mora','Ríos','Rivas','Paz','Gil','Díaz','León'])[1+((n-1)/10)%10]
    ||' · Demo '||n, 'cliente'||n||'@example.test',
    md5('branch-'||(1+(n-1)%5))::uuid, origin, origin
  FROM generate_series(1,500) n;

  WITH contracts AS (
    SELECT n, 1+(n-1)%500 AS customer_number,
      (date_trunc('month',ref_date::timestamp) - make_interval(months => (n-1)%12))::date
        + least((n*7+seed_value)%26,extract(day FROM ref_date)::int-1) AS issued,
      (ARRAY[3,6,9,12])[1+((n-1)/12+seed_value)%4] AS months,
      10000 + (n*7919+seed_value)%240000 AS cents
    FROM generate_series(1,700) n
  )
  INSERT INTO "Financing" ("id","code","customerId","branchId","principal","issuedOn","term","createdAt","updatedAt")
  SELECT md5('financing-'||n)::uuid, 'FIN-'||lpad(n::text,4,'0'), c."id", c."branchId",
    cents/100::numeric, issued, months,
    (issued+time '09:00') AT TIME ZONE 'America/Caracas',
    (issued+time '09:00') AT TIME ZONE 'America/Caracas'
  FROM contracts JOIN "Customer" c ON c."id"=md5('customer-'||customer_number)::uuid;

  INSERT INTO "Installment" ("id","financingId","number","dueOn","amount","createdAt","updatedAt")
  SELECT md5(f."id"::text||'-'||k)::uuid, f."id", k,
    f."issuedOn"+make_interval(months => k-1),
    (cents/f."term" + CASE WHEN k <= cents%f."term" THEN 1 ELSE 0 END)/100::numeric,
    f."createdAt",f."createdAt"
  FROM "Financing" f CROSS JOIN LATERAL generate_series(1,f."term") k
  CROSS JOIN LATERAL (SELECT (f."principal"*100)::int AS cents) money;

  -- Stop at the first missed installment or at a partial installment.
  WITH schedule AS (
    SELECT i.*, (right(f."code",4)::int+seed_value)%7 AS pattern,
      (i."dueOn"+time '12:00') AT TIME ZONE 'America/Caracas' AS paid
    FROM "Installment" i JOIN "Financing" f ON f."id"=i."financingId"
    WHERE i."dueOn"<=ref_date
  )
  INSERT INTO "Payment" ("id","financingId","reference","amount","paidAt","createdAt","updatedAt")
  SELECT md5('payment-'||"id")::uuid,"financingId",'PAY-'||"id",
    CASE WHEN pattern=1 AND "number"=2 THEN trunc("amount"/2,2) ELSE "amount" END,
    paid,paid,paid FROM schedule
  WHERE pattern>=2 OR (pattern=1 AND "number"<=2) OR (pattern=0 AND "number"=1);

  INSERT INTO "PaymentAllocation" ("financingId","paymentId","installmentId","amount","createdAt")
  SELECT "financingId","id",substring("reference" FROM 5)::uuid,"amount","paidAt"
  FROM "Payment";

  UPDATE "Financing" f SET "status"='SETTLED',"updatedAt"=p.last_payment
  FROM (SELECT "financingId",sum("amount") AS total,max("paidAt") AS last_payment
        FROM "Payment" GROUP BY "financingId") p
  WHERE p."financingId"=f."id" AND p.total=f."principal";

  INSERT INTO "AuditLog" ("id","action","metadata","createdAt")
  VALUES (md5('demo-seed')::uuid,'DEMO_SEEDED',
    jsonb_build_object('seed',seed_value,'date',ref_date),
    (ref_date+time '23:59') AT TIME ZONE 'America/Caracas');
END
$demo$;
