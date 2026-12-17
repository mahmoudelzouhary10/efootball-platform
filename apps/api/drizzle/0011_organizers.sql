CREATE TABLE "organizer_appeals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"original_decided_by" uuid,
	"statement" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"decision_reason" text,
	CONSTRAINT "ck_org_appeal_status" CHECK ("organizer_appeals"."status" IN ('open', 'upheld', 'overturned')),
	CONSTRAINT "ck_org_appeal_decider" CHECK ("organizer_appeals"."decided_by" IS NULL OR ("organizer_appeals"."decided_by" <> "organizer_appeals"."user_id" AND "organizer_appeals"."decided_by" IS DISTINCT FROM "organizer_appeals"."original_decided_by"))
);
--> statement-breakpoint
CREATE TABLE "organizer_applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"experience" text NOT NULL,
	"evidence" jsonb NOT NULL,
	"statement" text NOT NULL,
	"policy_version" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"decision_reason" text,
	"exceptions" jsonb,
	CONSTRAINT "ck_org_app_status" CHECK ("organizer_applications"."status" IN ('pending', 'approved', 'rejected', 'withdrawn')),
	CONSTRAINT "ck_org_app_experience" CHECK ("organizer_applications"."experience" IN ('external', 'platform')),
	CONSTRAINT "ck_org_app_decided" CHECK ("organizer_applications"."status" NOT IN ('approved', 'rejected') OR ("organizer_applications"."decided_by" IS NOT NULL AND "organizer_applications"."decision_reason" IS NOT NULL)),
	CONSTRAINT "ck_org_app_not_self" CHECK ("organizer_applications"."decided_by" IS NULL OR "organizer_applications"."decided_by" <> "organizer_applications"."user_id")
);
--> statement-breakpoint
CREATE TABLE "organizer_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"action" text NOT NULL,
	"actor_user_id" uuid,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organizer_profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"tier" text DEFAULT 'community' NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"tier_since" timestamp with time zone DEFAULT now() NOT NULL,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_organizer_tier" CHECK ("organizer_profiles"."tier" IN ('community', 'verified', 'official')),
	CONSTRAINT "ck_organizer_status" CHECK ("organizer_profiles"."status" IN ('active', 'suspended')),
	CONSTRAINT "ck_organizer_verified" CHECK ("organizer_profiles"."tier" = 'community' OR "organizer_profiles"."verified_at" IS NOT NULL OR "organizer_profiles"."tier" = 'official')
);
--> statement-breakpoint
CREATE TABLE "policy_acceptances" (
	"user_id" uuid NOT NULL,
	"policy" text NOT NULL,
	"version" text NOT NULL,
	"accepted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "policy_acceptances_user_id_policy_version_pk" PRIMARY KEY("user_id","policy","version"),
	CONSTRAINT "ck_policy_name" CHECK ("policy_acceptances"."policy" IN ('organizer_integrity'))
);
--> statement-breakpoint
ALTER TABLE "organizer_appeals" ADD CONSTRAINT "organizer_appeals_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizer_appeals" ADD CONSTRAINT "organizer_appeals_event_id_organizer_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."organizer_events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizer_appeals" ADD CONSTRAINT "organizer_appeals_original_decided_by_users_id_fk" FOREIGN KEY ("original_decided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizer_appeals" ADD CONSTRAINT "organizer_appeals_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizer_applications" ADD CONSTRAINT "organizer_applications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizer_applications" ADD CONSTRAINT "organizer_applications_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizer_events" ADD CONSTRAINT "organizer_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizer_events" ADD CONSTRAINT "organizer_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizer_profiles" ADD CONSTRAINT "organizer_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_acceptances" ADD CONSTRAINT "policy_acceptances_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_org_appeal_event" ON "organizer_appeals" USING btree ("event_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_org_app_pending" ON "organizer_applications" USING btree ("user_id") WHERE "organizer_applications"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "ix_organizer_event_user" ON "organizer_events" USING btree ("user_id","created_at");