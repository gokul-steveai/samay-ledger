CREATE TABLE "organization_holidays" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"holiday_date" date NOT NULL,
	"name" text NOT NULL,
	"created_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "leave_accrual_policies" ADD COLUMN "accrual_frequency" text DEFAULT 'monthly' NOT NULL;--> statement-breakpoint
ALTER TABLE "leave_accrual_policies" ADD COLUMN "last_accrued_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "organization_holidays" ADD CONSTRAINT "organization_holidays_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_holidays" ADD CONSTRAINT "organization_holidays_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_org_holidays_org_date" ON "organization_holidays" USING btree ("organization_id","holiday_date");