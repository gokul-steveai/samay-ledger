CREATE TABLE "leave_accrual_policies" (
	"organization_id" text NOT NULL,
	"leave_type" text NOT NULL,
	"accrual_days_per_month" double precision DEFAULT 0 NOT NULL,
	"annual_cap_days" double precision DEFAULT 0 NOT NULL,
	"carry_forward_limit_days" double precision DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "leave_accrual_policies_organization_id_leave_type_pk" PRIMARY KEY("organization_id","leave_type")
);
--> statement-breakpoint
CREATE TABLE "organization_work_policies" (
	"organization_id" text PRIMARY KEY NOT NULL,
	"timezone" text DEFAULT 'UTC' NOT NULL,
	"week_starts_on" smallint DEFAULT 1 NOT NULL,
	"mon_hours" double precision DEFAULT 8.5 NOT NULL,
	"tue_hours" double precision DEFAULT 8.5 NOT NULL,
	"wed_hours" double precision DEFAULT 8.5 NOT NULL,
	"thu_hours" double precision DEFAULT 8.5 NOT NULL,
	"fri_hours" double precision DEFAULT 8.5 NOT NULL,
	"sat_hours" double precision DEFAULT 0 NOT NULL,
	"sun_hours" double precision DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organizations" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organizations_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "leave_entries" ADD COLUMN "status" text DEFAULT 'approved' NOT NULL;--> statement-breakpoint
ALTER TABLE "leave_entries" ADD COLUMN "reviewed_by_user_id" text;--> statement-breakpoint
ALTER TABLE "leave_entries" ADD COLUMN "reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "organization_id" text;--> statement-breakpoint
ALTER TABLE "leave_accrual_policies" ADD CONSTRAINT "leave_accrual_policies_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_work_policies" ADD CONSTRAINT "organization_work_policies_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_entries" ADD CONSTRAINT "leave_entries_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_users_organization_id" ON "users" USING btree ("organization_id");