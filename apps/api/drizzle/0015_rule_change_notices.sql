CREATE TABLE "rule_exception_notices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"exception_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"accepted_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"waived_by" uuid,
	"waived_at" timestamp with time zone,
	"waive_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_rule_notice_status" CHECK ("rule_exception_notices"."status" IN ('queued', 'accepted', 'failed', 'waived')),
	CONSTRAINT "ck_rule_notice_accepted" CHECK (("rule_exception_notices"."status" = 'accepted') = ("rule_exception_notices"."accepted_at" IS NOT NULL)),
	CONSTRAINT "ck_rule_notice_failed" CHECK ("rule_exception_notices"."status" <> 'failed' OR "rule_exception_notices"."failed_at" IS NOT NULL),
	CONSTRAINT "ck_rule_notice_waived" CHECK (("rule_exception_notices"."status" = 'waived') = ("rule_exception_notices"."waived_at" IS NOT NULL AND "rule_exception_notices"."waive_reason" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "rule_exception_notices" ADD CONSTRAINT "rule_exception_notices_exception_id_rule_exceptions_id_fk" FOREIGN KEY ("exception_id") REFERENCES "public"."rule_exceptions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rule_exception_notices" ADD CONSTRAINT "rule_exception_notices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rule_exception_notices" ADD CONSTRAINT "rule_exception_notices_waived_by_users_id_fk" FOREIGN KEY ("waived_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_rule_exception_notice" ON "rule_exception_notices" USING btree ("exception_id","user_id");--> statement-breakpoint
-- Hand-written: an active Official competition never loses its last independent referee
-- (O-115, plan §3). A replacement must be assigned first.
CREATE FUNCTION competition_staff_last_referee_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  comp record;
BEGIN
  IF OLD.role <> 'referee' OR OLD.revoked_at IS NOT NULL OR NEW.revoked_at IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT is_official, status INTO comp FROM competitions WHERE id = OLD.competition_id;
  IF comp.is_official AND comp.status IN ('registration_open', 'registration_closed', 'entry_check_in', 'seeding', 'drawn', 'in_progress', 'paused')
     AND NOT EXISTS (
       SELECT 1 FROM competition_staff
       WHERE competition_id = OLD.competition_id AND role = 'referee' AND revoked_at IS NULL AND id <> OLD.id
     ) THEN
    RAISE EXCEPTION 'an active Official competition needs an independent referee; assign a replacement first'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'ck_official_referee_kept';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER trg_competition_staff_last_referee BEFORE UPDATE ON competition_staff
  FOR EACH ROW EXECUTE FUNCTION competition_staff_last_referee_guard();
