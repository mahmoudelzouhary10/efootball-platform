CREATE TABLE "pending_role_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"target_user_id" uuid NOT NULL,
	"role" text NOT NULL,
	"requested_by" uuid NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"effective_at" timestamp with time zone NOT NULL,
	"decided_at" timestamp with time zone,
	"decided_by" uuid,
	"cancel_reason" text,
	CONSTRAINT "ck_pending_role_change_role" CHECK ("pending_role_changes"."role" IN ('admin')),
	CONSTRAINT "ck_pending_role_change_status" CHECK ("pending_role_changes"."status" IN ('pending', 'cancelled', 'applied')),
	CONSTRAINT "ck_pending_role_change_delay" CHECK ("pending_role_changes"."effective_at" > "pending_role_changes"."created_at")
);
--> statement-breakpoint
ALTER TABLE "pending_role_changes" ADD CONSTRAINT "pending_role_changes_target_user_id_users_id_fk" FOREIGN KEY ("target_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pending_role_changes" ADD CONSTRAINT "pending_role_changes_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pending_role_changes" ADD CONSTRAINT "pending_role_changes_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_pending_role_change_open" ON "pending_role_changes" USING btree ("target_user_id","role") WHERE "pending_role_changes"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "ix_pending_role_change_due" ON "pending_role_changes" USING btree ("effective_at") WHERE "pending_role_changes"."status" = 'pending';