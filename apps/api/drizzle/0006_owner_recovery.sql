CREATE TABLE "owner_recovery_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "owner_recovery_tokens" ADD CONSTRAINT "owner_recovery_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_owner_recovery_token_hash" ON "owner_recovery_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_owner_recovery_live" ON "owner_recovery_tokens" USING btree ("user_id") WHERE "owner_recovery_tokens"."used_at" IS NULL AND "owner_recovery_tokens"."revoked_at" IS NULL;