ALTER TABLE "leave_entries" RENAME COLUMN "start_date_key" TO "start_date";--> statement-breakpoint
ALTER TABLE "leave_entries" RENAME COLUMN "end_date_key" TO "end_date";--> statement-breakpoint
ALTER TABLE "time_sessions" RENAME COLUMN "date_key" TO "work_date";--> statement-breakpoint
DROP INDEX "idx_leave_entries_user_range";--> statement-breakpoint
DROP INDEX "idx_time_sessions_user_date";--> statement-breakpoint
CREATE INDEX "idx_leave_entries_user_range" ON "leave_entries" USING btree ("user_id","start_date","end_date");--> statement-breakpoint
CREATE INDEX "idx_time_sessions_user_date" ON "time_sessions" USING btree ("user_id","work_date");