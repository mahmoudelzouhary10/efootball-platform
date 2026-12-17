CREATE TABLE "mfa_reset_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"status" text DEFAULT 'awaiting_email' NOT NULL,
	"statement" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"email_confirmed_at" timestamp with time zone,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"decision_reason" text,
	"executes_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"removed_roles" jsonb,
	CONSTRAINT "ck_mfa_reset_status" CHECK ("mfa_reset_requests"."status" IN ('awaiting_email', 'pending_review', 'approved', 'completed', 'rejected', 'cancelled', 'expired')),
	CONSTRAINT "ck_mfa_reset_statement" CHECK (char_length("mfa_reset_requests"."statement") BETWEEN 20 AND 1000),
	CONSTRAINT "ck_mfa_reset_decided" CHECK ("mfa_reset_requests"."status" NOT IN ('approved', 'completed', 'rejected') OR ("mfa_reset_requests"."decided_by" IS NOT NULL AND "mfa_reset_requests"."decision_reason" IS NOT NULL)),
	CONSTRAINT "ck_mfa_reset_window" CHECK ("mfa_reset_requests"."status" NOT IN ('approved', 'completed') OR "mfa_reset_requests"."executes_at" > "mfa_reset_requests"."decided_at"),
	CONSTRAINT "ck_mfa_reset_not_self" CHECK ("mfa_reset_requests"."decided_by" IS NULL OR "mfa_reset_requests"."decided_by" <> "mfa_reset_requests"."user_id")
);
--> statement-breakpoint
ALTER TABLE "auth_tokens" DROP CONSTRAINT "ck_auth_tokens_purpose";--> statement-breakpoint
ALTER TABLE "mfa_reset_requests" ADD CONSTRAINT "mfa_reset_requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mfa_reset_requests" ADD CONSTRAINT "mfa_reset_requests_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_mfa_reset_open" ON "mfa_reset_requests" USING btree ("user_id") WHERE "mfa_reset_requests"."status" IN ('awaiting_email', 'pending_review', 'approved');--> statement-breakpoint
CREATE INDEX "ix_mfa_reset_due" ON "mfa_reset_requests" USING btree ("executes_at") WHERE "mfa_reset_requests"."status" = 'approved';--> statement-breakpoint
ALTER TABLE "auth_tokens" ADD CONSTRAINT "ck_auth_tokens_purpose" CHECK ("auth_tokens"."purpose" IN ('email_verification', 'password_reset', 'mfa_challenge', 'mfa_reset_confirm', 'mfa_reset_cancel'));