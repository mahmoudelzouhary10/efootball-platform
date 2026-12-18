CREATE TABLE "competition_rule_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"competition_id" uuid NOT NULL,
	"version_no" integer NOT NULL,
	"rules" jsonb NOT NULL,
	"critical_hash" text NOT NULL,
	"changelog" text,
	"exception_id" uuid,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_rule_version_no" CHECK ("competition_rule_versions"."version_no" >= 1),
	CONSTRAINT "ck_rule_version_changelog" CHECK ("competition_rule_versions"."version_no" = 1 OR "competition_rule_versions"."changelog" IS NOT NULL),
	CONSTRAINT "ck_rule_version_hash" CHECK ("competition_rule_versions"."critical_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "competition_staff" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"competition_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" text NOT NULL,
	"can_decide_disputes" boolean DEFAULT false NOT NULL,
	"granted_by" uuid,
	"granted_at" timestamp with time zone NOT NULL,
	"grant_reason" text NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_by" uuid,
	"revoke_reason" text,
	CONSTRAINT "ck_competition_staff_role" CHECK ("competition_staff"."role" IN ('competition_moderator', 'referee')),
	CONSTRAINT "ck_competition_staff_disputes" CHECK (NOT "competition_staff"."can_decide_disputes" OR "competition_staff"."role" = 'referee'),
	CONSTRAINT "ck_competition_staff_revoke" CHECK (("competition_staff"."revoked_at" IS NULL) = ("competition_staff"."revoke_reason" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "competitions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizer_user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"slug" "citext" NOT NULL,
	"entry_type" text NOT NULL,
	"visibility" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"paused_from_status" text,
	"cancel_reason" text,
	"organizer_tier_at_creation" text NOT NULL,
	"is_official" boolean DEFAULT false NOT NULL,
	"is_rated" boolean DEFAULT false NOT NULL,
	"requires_verified_game_id" boolean DEFAULT false NOT NULL,
	"capacity" integer NOT NULL,
	"confirmed_count" integer DEFAULT 0 NOT NULL,
	"waitlist_enabled" boolean DEFAULT true NOT NULL,
	"capacity_review" text DEFAULT 'not_needed' NOT NULL,
	"capacity_reviewed_by" uuid,
	"timezone" text NOT NULL,
	"registration_opens_at" timestamp with time zone NOT NULL,
	"registration_closes_at" timestamp with time zone NOT NULL,
	"roster_lock_at" timestamp with time zone,
	"entry_check_in_opens_at" timestamp with time zone,
	"entry_check_in_closes_at" timestamp with time zone,
	"current_rule_version_no" integer,
	"rules_frozen_at" timestamp with time zone,
	"seeds_published_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_competition_status" CHECK ("competitions"."status" IN ('draft', 'published', 'registration_open', 'registration_closed', 'entry_check_in', 'seeding', 'drawn', 'in_progress', 'completed', 'archived', 'paused', 'cancelled')),
	CONSTRAINT "ck_competition_paused" CHECK (("competitions"."status" = 'paused') = ("competitions"."paused_from_status" IS NOT NULL)),
	CONSTRAINT "ck_competition_cancel" CHECK (("competitions"."status" = 'cancelled') = ("competitions"."cancel_reason" IS NOT NULL)),
	CONSTRAINT "ck_competition_entry_type" CHECK ("competitions"."entry_type" IN ('individual', 'clan')),
	CONSTRAINT "ck_competition_visibility" CHECK ("competitions"."visibility" IN ('public', 'unlisted')),
	CONSTRAINT "ck_competition_tier" CHECK ("competitions"."organizer_tier_at_creation" IN ('community', 'verified', 'official')),
	CONSTRAINT "ck_competition_capacity_review" CHECK ("competitions"."capacity_review" IN ('not_needed', 'pending', 'approved')),
	CONSTRAINT "ck_competition_capacity" CHECK ("competitions"."capacity" >= 2),
	CONSTRAINT "ck_competition_confirmed" CHECK ("competitions"."confirmed_count" >= 0 AND "competitions"."confirmed_count" <= "competitions"."capacity"),
	CONSTRAINT "ck_competition_o122" CHECK (NOT ("competitions"."is_official" OR "competitions"."is_rated") OR "competitions"."requires_verified_game_id"),
	CONSTRAINT "ck_competition_window" CHECK ("competitions"."registration_opens_at" < "competitions"."registration_closes_at"),
	CONSTRAINT "ck_competition_roster_lock" CHECK ("competitions"."roster_lock_at" IS NULL OR ("competitions"."entry_type" = 'clan' AND "competitions"."roster_lock_at" >= "competitions"."registration_closes_at")),
	CONSTRAINT "ck_competition_rules_present" CHECK ("competitions"."status" = 'draft' OR "competitions"."status" = 'cancelled' OR "competitions"."current_rule_version_no" IS NOT NULL),
	CONSTRAINT "ck_competition_published" CHECK ("competitions"."status" IN ('draft', 'cancelled') OR "competitions"."published_at" IS NOT NULL),
	CONSTRAINT "ck_competition_frozen" CHECK ("competitions"."status" IN ('draft', 'published', 'cancelled') OR "competitions"."rules_frozen_at" IS NOT NULL),
	CONSTRAINT "ck_competition_review_before_publish" CHECK ("competitions"."status" IN ('draft', 'cancelled') OR "competitions"."capacity_review" <> 'pending'),
	CONSTRAINT "ck_competition_version" CHECK ("competitions"."version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "rule_exceptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"competition_id" uuid NOT NULL,
	"from_version" integer NOT NULL,
	"to_version" integer NOT NULL,
	"requested_by" uuid,
	"reason" text NOT NULL,
	"affected" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"decision_reason" text,
	"notified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_rule_exception_versions" CHECK ("rule_exceptions"."to_version" = "rule_exceptions"."from_version" + 1),
	CONSTRAINT "ck_rule_exception_status" CHECK ("rule_exceptions"."status" IN ('pending', 'approved', 'rejected')),
	CONSTRAINT "ck_rule_exception_decision" CHECK (("rule_exceptions"."status" = 'pending') = ("rule_exceptions"."decided_by" IS NULL) AND ("rule_exceptions"."status" = 'pending') = ("rule_exceptions"."decision_reason" IS NULL)),
	CONSTRAINT "ck_rule_exception_decider" CHECK ("rule_exceptions"."decided_by" IS NULL OR "rule_exceptions"."decided_by" IS DISTINCT FROM "rule_exceptions"."requested_by")
);
--> statement-breakpoint
ALTER TABLE "competition_rule_versions" ADD CONSTRAINT "competition_rule_versions_competition_id_competitions_id_fk" FOREIGN KEY ("competition_id") REFERENCES "public"."competitions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_rule_versions" ADD CONSTRAINT "competition_rule_versions_exception_id_rule_exceptions_id_fk" FOREIGN KEY ("exception_id") REFERENCES "public"."rule_exceptions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_rule_versions" ADD CONSTRAINT "competition_rule_versions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_staff" ADD CONSTRAINT "competition_staff_competition_id_competitions_id_fk" FOREIGN KEY ("competition_id") REFERENCES "public"."competitions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_staff" ADD CONSTRAINT "competition_staff_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_staff" ADD CONSTRAINT "competition_staff_granted_by_users_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_staff" ADD CONSTRAINT "competition_staff_revoked_by_users_id_fk" FOREIGN KEY ("revoked_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competitions" ADD CONSTRAINT "competitions_organizer_user_id_organizer_profiles_user_id_fk" FOREIGN KEY ("organizer_user_id") REFERENCES "public"."organizer_profiles"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competitions" ADD CONSTRAINT "competitions_capacity_reviewed_by_users_id_fk" FOREIGN KEY ("capacity_reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rule_exceptions" ADD CONSTRAINT "rule_exceptions_competition_id_competitions_id_fk" FOREIGN KEY ("competition_id") REFERENCES "public"."competitions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rule_exceptions" ADD CONSTRAINT "rule_exceptions_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rule_exceptions" ADD CONSTRAINT "rule_exceptions_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_rule_version" ON "competition_rule_versions" USING btree ("competition_id","version_no");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_competition_staff_active" ON "competition_staff" USING btree ("competition_id","user_id") WHERE "competition_staff"."revoked_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_competition_slug" ON "competitions" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "ix_competition_organizer" ON "competitions" USING btree ("organizer_user_id");--> statement-breakpoint
CREATE INDEX "ix_competition_listing" ON "competitions" USING btree ("registration_opens_at") WHERE "competitions"."visibility" = 'public' AND "competitions"."status" NOT IN ('draft', 'cancelled');--> statement-breakpoint
CREATE UNIQUE INDEX "uq_rule_exception_open" ON "rule_exceptions" USING btree ("competition_id") WHERE "rule_exceptions"."status" = 'pending';--> statement-breakpoint
-- Hand-written: the composite FK needs uq_rule_version, which is created above.
ALTER TABLE "competitions" ADD CONSTRAINT "fk_competition_current_rules" FOREIGN KEY ("id","current_rule_version_no") REFERENCES "public"."competition_rule_versions"("competition_id","version_no") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Hand-written (plan §1.1–1.3): rule versions are insert-only, numbered without gaps, and a
-- critical change after the freeze needs an approved rule exception for exactly that version.
CREATE FUNCTION competition_rule_versions_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  prev_no integer;
  prev_hash text;
  frozen timestamptz;
  ex record;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'competition_rule_versions is insert-only' USING ERRCODE = 'check_violation';
  END IF;
  SELECT rules_frozen_at INTO frozen FROM competitions WHERE id = NEW.competition_id FOR UPDATE;
  SELECT version_no, critical_hash INTO prev_no, prev_hash
    FROM competition_rule_versions WHERE competition_id = NEW.competition_id
    ORDER BY version_no DESC LIMIT 1;
  IF NEW.version_no <> COALESCE(prev_no, 0) + 1 THEN
    RAISE EXCEPTION 'rule version % does not follow %', NEW.version_no, COALESCE(prev_no, 0)
      USING ERRCODE = 'check_violation', CONSTRAINT = 'ck_rule_version_sequence';
  END IF;
  IF frozen IS NOT NULL AND prev_hash IS DISTINCT FROM NEW.critical_hash THEN
    SELECT * INTO ex FROM rule_exceptions WHERE id = NEW.exception_id;
    IF NOT FOUND OR ex.competition_id <> NEW.competition_id OR ex.status <> 'approved'
       OR ex.from_version <> prev_no OR ex.to_version <> NEW.version_no THEN
      RAISE EXCEPTION 'a critical change after the freeze needs an approved rule exception'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'ck_rule_version_exception';
    END IF;
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER trg_competition_rule_versions_insert BEFORE INSERT ON competition_rule_versions
  FOR EACH ROW EXECUTE FUNCTION competition_rule_versions_guard();--> statement-breakpoint
CREATE TRIGGER trg_competition_rule_versions_immutable BEFORE UPDATE OR DELETE ON competition_rule_versions
  FOR EACH ROW EXECUTE FUNCTION competition_rule_versions_guard();--> statement-breakpoint
-- Identity columns of a competition never change, and frozen rules stay frozen.
CREATE FUNCTION competitions_immutable_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.slug <> OLD.slug OR NEW.entry_type <> OLD.entry_type
     OR NEW.organizer_user_id <> OLD.organizer_user_id OR NEW.is_official <> OLD.is_official
     OR NEW.organizer_tier_at_creation <> OLD.organizer_tier_at_creation THEN
    RAISE EXCEPTION 'competition identity columns are immutable'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'ck_competition_immutable';
  END IF;
  IF OLD.rules_frozen_at IS NOT NULL AND NEW.rules_frozen_at IS DISTINCT FROM OLD.rules_frozen_at THEN
    RAISE EXCEPTION 'frozen rules cannot be unfrozen'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'ck_competition_frozen_once';
  END IF;
  IF OLD.status = 'cancelled' AND NEW.status <> 'cancelled' THEN
    RAISE EXCEPTION 'a cancelled competition cannot be reopened'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'ck_competition_cancel_final';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER trg_competitions_immutable BEFORE UPDATE ON competitions
  FOR EACH ROW EXECUTE FUNCTION competitions_immutable_guard();--> statement-breakpoint
-- The organizer is implicit and can never also hold a staff row (plan §3, conflicts).
CREATE FUNCTION competition_staff_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM competitions WHERE id = NEW.competition_id AND organizer_user_id = NEW.user_id) THEN
    RAISE EXCEPTION 'the organizer cannot be competition staff'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'ck_competition_staff_not_organizer';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER trg_competition_staff_guard BEFORE INSERT OR UPDATE ON competition_staff
  FOR EACH ROW EXECUTE FUNCTION competition_staff_guard();
