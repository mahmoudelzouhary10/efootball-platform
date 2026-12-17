CREATE TABLE "game_id_appeals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"identity_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"event_id" uuid NOT NULL,
	"original_decided_by" uuid,
	"statement" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"decision_reason" text,
	CONSTRAINT "ck_appeal_kind" CHECK ("game_id_appeals"."kind" IN ('rejection', 'revocation')),
	CONSTRAINT "ck_appeal_status" CHECK ("game_id_appeals"."status" IN ('open', 'upheld', 'overturned')),
	CONSTRAINT "ck_appeal_statement" CHECK (char_length("game_id_appeals"."statement") BETWEEN 20 AND 1000),
	CONSTRAINT "ck_appeal_decider" CHECK ("game_id_appeals"."decided_by" IS NULL OR ("game_id_appeals"."decided_by" <> "game_id_appeals"."user_id" AND "game_id_appeals"."decided_by" IS DISTINCT FROM "game_id_appeals"."original_decided_by")),
	CONSTRAINT "ck_appeal_decided" CHECK ("game_id_appeals"."status" = 'open' OR ("game_id_appeals"."decided_by" IS NOT NULL AND "game_id_appeals"."decision_reason" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "game_id_conflicts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"claimant_user_id" uuid NOT NULL,
	"holder_identity_id" uuid NOT NULL,
	"game_id_normalized" text NOT NULL,
	"statement" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"decision_reason" text,
	CONSTRAINT "ck_conflict_status" CHECK ("game_id_conflicts"."status" IN ('open', 'dismissed', 'reverification_required', 'revoked')),
	CONSTRAINT "ck_conflict_statement" CHECK (char_length("game_id_conflicts"."statement") BETWEEN 20 AND 1000),
	CONSTRAINT "ck_conflict_decided" CHECK ("game_id_conflicts"."status" = 'open' OR ("game_id_conflicts"."decided_by" IS NOT NULL AND "game_id_conflicts"."decision_reason" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "game_id_verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"identity_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"method" text NOT NULL,
	"previous_status" text NOT NULL,
	"challenge_code" text NOT NULL,
	"status" text DEFAULT 'awaiting_player' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"submitted_at" timestamp with time zone,
	"evidence_media_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"recording_url" text,
	"player_note" text,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"decision_reason" text,
	CONSTRAINT "ck_verification_method" CHECK ("game_id_verifications"."method" IN ('live_challenge', 'recording', 'live_call')),
	CONSTRAINT "ck_verification_status" CHECK ("game_id_verifications"."status" IN ('awaiting_player', 'submitted', 'approved', 'rejected', 'expired', 'cancelled')),
	CONSTRAINT "ck_verification_decided" CHECK ("game_id_verifications"."status" NOT IN ('approved', 'rejected') OR ("game_id_verifications"."decided_by" IS NOT NULL AND "game_id_verifications"."decision_reason" IS NOT NULL)),
	CONSTRAINT "ck_verification_not_self" CHECK ("game_id_verifications"."decided_by" IS NULL OR "game_id_verifications"."decided_by" <> "game_id_verifications"."user_id"),
	CONSTRAINT "ck_verification_url" CHECK ("game_id_verifications"."recording_url" IS NULL OR ("game_id_verifications"."recording_url" ~ '^https://' AND char_length("game_id_verifications"."recording_url") <= 500))
);
--> statement-breakpoint
CREATE TABLE "game_identities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"player_profile_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"game_id" text NOT NULL,
	"game_id_normalized" text NOT NULL,
	"status" text DEFAULT 'unverified' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status_changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"verified_at" timestamp with time zone,
	"verified_by" uuid,
	"superseded_at" timestamp with time zone,
	CONSTRAINT "ck_game_identity_status" CHECK ("game_identities"."status" IN ('unverified', 'pending_verification', 'verified', 'rejected', 'verification_revoked', 'reverification_required')),
	CONSTRAINT "ck_game_identity_id" CHECK ("game_identities"."game_id_normalized" ~ '^[A-Z0-9]{4,24}$')
);
--> statement-breakpoint
CREATE TABLE "game_identity_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"identity_id" uuid NOT NULL,
	"from_status" text,
	"to_status" text NOT NULL,
	"actor_user_id" uuid,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "media" DROP CONSTRAINT "ck_media_kind";--> statement-breakpoint
ALTER TABLE "game_id_appeals" ADD CONSTRAINT "game_id_appeals_identity_id_game_identities_id_fk" FOREIGN KEY ("identity_id") REFERENCES "public"."game_identities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_id_appeals" ADD CONSTRAINT "game_id_appeals_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_id_appeals" ADD CONSTRAINT "game_id_appeals_event_id_game_identity_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."game_identity_events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_id_appeals" ADD CONSTRAINT "game_id_appeals_original_decided_by_users_id_fk" FOREIGN KEY ("original_decided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_id_appeals" ADD CONSTRAINT "game_id_appeals_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_id_conflicts" ADD CONSTRAINT "game_id_conflicts_claimant_user_id_users_id_fk" FOREIGN KEY ("claimant_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_id_conflicts" ADD CONSTRAINT "game_id_conflicts_holder_identity_id_game_identities_id_fk" FOREIGN KEY ("holder_identity_id") REFERENCES "public"."game_identities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_id_conflicts" ADD CONSTRAINT "game_id_conflicts_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_id_verifications" ADD CONSTRAINT "game_id_verifications_identity_id_game_identities_id_fk" FOREIGN KEY ("identity_id") REFERENCES "public"."game_identities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_id_verifications" ADD CONSTRAINT "game_id_verifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_id_verifications" ADD CONSTRAINT "game_id_verifications_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_identities" ADD CONSTRAINT "game_identities_player_profile_id_player_profiles_id_fk" FOREIGN KEY ("player_profile_id") REFERENCES "public"."player_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_identities" ADD CONSTRAINT "game_identities_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_identities" ADD CONSTRAINT "game_identities_verified_by_users_id_fk" FOREIGN KEY ("verified_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_identity_events" ADD CONSTRAINT "game_identity_events_identity_id_game_identities_id_fk" FOREIGN KEY ("identity_id") REFERENCES "public"."game_identities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_identity_events" ADD CONSTRAINT "game_identity_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_appeal_event" ON "game_id_appeals" USING btree ("event_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_conflict_open" ON "game_id_conflicts" USING btree ("claimant_user_id","game_id_normalized") WHERE "game_id_conflicts"."status" = 'open';--> statement-breakpoint
CREATE UNIQUE INDEX "uq_verification_open" ON "game_id_verifications" USING btree ("identity_id") WHERE "game_id_verifications"."status" IN ('awaiting_player', 'submitted');--> statement-breakpoint
CREATE UNIQUE INDEX "uq_verification_code" ON "game_id_verifications" USING btree ("challenge_code");--> statement-breakpoint
CREATE INDEX "ix_verification_queue" ON "game_id_verifications" USING btree ("status","created_at") WHERE "game_id_verifications"."status" IN ('awaiting_player', 'submitted');--> statement-breakpoint
CREATE UNIQUE INDEX "uq_game_identity_current" ON "game_identities" USING btree ("player_profile_id") WHERE "game_identities"."superseded_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_game_identity_active_claim" ON "game_identities" USING btree ("game_id_normalized") WHERE "game_identities"."superseded_at" IS NULL AND "game_identities"."status" IN ('pending_verification', 'verified', 'reverification_required');--> statement-breakpoint
CREATE INDEX "ix_game_identity_user" ON "game_identities" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "ix_game_identity_game_id" ON "game_identities" USING btree ("game_id_normalized");--> statement-breakpoint
CREATE INDEX "ix_game_identity_event" ON "game_identity_events" USING btree ("identity_id","created_at");--> statement-breakpoint
ALTER TABLE "media" ADD CONSTRAINT "ck_media_kind" CHECK ("media"."kind" IN ('clan_logo', 'avatar', 'verification_evidence'));--> statement-breakpoint
-- Hand-written backfill (P02-04): one current identity per existing profile, with the status
-- the profile already had, and its first history event. Nothing about existing profiles changes.
INSERT INTO "game_identities" ("player_profile_id", "user_id", "game_id", "game_id_normalized", "status", "created_at", "status_changed_at", "verified_at", "verified_by")
SELECT p."id", p."user_id", p."game_id", p."game_id_normalized",
       CASE WHEN p."game_id_verified_at" IS NULL THEN 'unverified' ELSE 'verified' END,
       p."created_at", COALESCE(p."game_id_verified_at", p."created_at"), p."game_id_verified_at", p."game_id_verified_by"
FROM "player_profiles" p;
--> statement-breakpoint
INSERT INTO "game_identity_events" ("identity_id", "from_status", "to_status", "actor_user_id", "reason", "created_at")
SELECT i."id", NULL, i."status", NULL, 'Existing profile at the start of Game ID verification', i."created_at"
FROM "game_identities" i;
