ALTER TABLE "entries" ADD COLUMN "check_in_available_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "check_in_confirmed_by" uuid;--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "check_in_note" text;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_check_in_confirmed_by_users_id_fk" FOREIGN KEY ("check_in_confirmed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;