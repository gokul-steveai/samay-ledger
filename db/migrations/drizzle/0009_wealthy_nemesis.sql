ALTER TABLE "digest_logs" ADD COLUMN "organization_id" text;--> statement-breakpoint
ALTER TABLE "leave_audit_logs" ADD COLUMN "organization_id" text;--> statement-breakpoint
ALTER TABLE "leave_balances" ADD COLUMN "organization_id" text;--> statement-breakpoint
ALTER TABLE "leave_entries" ADD COLUMN "organization_id" text;--> statement-breakpoint
ALTER TABLE "time_sessions" ADD COLUMN "organization_id" text;--> statement-breakpoint
UPDATE "digest_logs" d SET "organization_id" = u."organization_id" FROM "users" u WHERE d."user_id" = u."id" AND d."organization_id" IS NULL;--> statement-breakpoint
UPDATE "leave_audit_logs" l SET "organization_id" = COALESCE(u."organization_id", (SELECT "id" FROM "organizations" ORDER BY "created_at" ASC LIMIT 1)) FROM "users" u WHERE l."user_id" = u."id" AND l."organization_id" IS NULL;--> statement-breakpoint
UPDATE "leave_balances" b SET "organization_id" = COALESCE(u."organization_id", (SELECT "id" FROM "organizations" ORDER BY "created_at" ASC LIMIT 1)) FROM "users" u WHERE b."user_id" = u."id" AND b."organization_id" IS NULL;--> statement-breakpoint
UPDATE "leave_entries" e SET "organization_id" = COALESCE(u."organization_id", (SELECT "id" FROM "organizations" ORDER BY "created_at" ASC LIMIT 1)) FROM "users" u WHERE e."user_id" = u."id" AND e."organization_id" IS NULL;--> statement-breakpoint
UPDATE "time_sessions" s SET "organization_id" = COALESCE(u."organization_id", (SELECT "id" FROM "organizations" ORDER BY "created_at" ASC LIMIT 1)) FROM "users" u WHERE s."user_id" = u."id" AND s."organization_id" IS NULL;--> statement-breakpoint
ALTER TABLE "leave_audit_logs" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "leave_balances" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "leave_entries" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "time_sessions" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
DO $$
DECLARE
  existing_pk text;
BEGIN
  SELECT conname INTO existing_pk
  FROM pg_constraint
  WHERE conrelid = 'public.leave_balances'::regclass
    AND contype = 'p';
  IF existing_pk IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.leave_balances DROP CONSTRAINT %I', existing_pk);
  END IF;
END $$;--> statement-breakpoint
ALTER TABLE "leave_balances" ADD CONSTRAINT "leave_balances_organization_id_user_id_leave_type_pk" PRIMARY KEY("organization_id","user_id","leave_type");--> statement-breakpoint
ALTER TABLE "digest_logs" ADD CONSTRAINT "digest_logs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_audit_logs" ADD CONSTRAINT "leave_audit_logs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_balances" ADD CONSTRAINT "leave_balances_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_entries" ADD CONSTRAINT "leave_entries_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_sessions" ADD CONSTRAINT "time_sessions_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_leave_audit_org_user_created" ON "leave_audit_logs" USING btree ("organization_id","user_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_leave_entries_org_user_range" ON "leave_entries" USING btree ("organization_id","user_id","start_date","end_date");--> statement-breakpoint
CREATE INDEX "idx_time_sessions_org_user_date" ON "time_sessions" USING btree ("organization_id","user_id","work_date");