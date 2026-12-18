-- rule_exceptions has had no rows before this migration (the request flow starts here), so the
-- NOT NULL columns are added without defaults.
ALTER TABLE "rule_exceptions" DROP CONSTRAINT "ck_rule_exception_decision";--> statement-breakpoint
ALTER TABLE "rule_exceptions" DROP CONSTRAINT "ck_rule_exception_status";--> statement-breakpoint
DROP INDEX "uq_rule_exception_open";--> statement-breakpoint
ALTER TABLE "rule_exceptions" ADD COLUMN "affected_participants" text NOT NULL;--> statement-breakpoint
ALTER TABLE "rule_exceptions" ADD COLUMN "entrants_at_request" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "rule_exceptions" ADD COLUMN "proposed_rules" jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "rule_exceptions" ADD COLUMN "proposed_critical_hash" text NOT NULL;--> statement-breakpoint
ALTER TABLE "rule_exceptions" ADD COLUMN "changed_fields" jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "rule_exceptions" ADD COLUMN "changelog" text NOT NULL;--> statement-breakpoint
ALTER TABLE "rule_exceptions" ADD COLUMN "capacity_approved" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "rule_exceptions" ADD COLUMN "applied_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "ix_rule_exception_queue" ON "rule_exceptions" USING btree ("created_at") WHERE "rule_exceptions"."status" = 'pending';--> statement-breakpoint
CREATE UNIQUE INDEX "uq_rule_exception_open" ON "rule_exceptions" USING btree ("competition_id") WHERE "rule_exceptions"."status" = 'pending' OR ("rule_exceptions"."status" = 'approved' AND "rule_exceptions"."applied_at" IS NULL);--> statement-breakpoint
ALTER TABLE "rule_exceptions" ADD CONSTRAINT "ck_rule_exception_decided" CHECK (("rule_exceptions"."status" IN ('approved', 'rejected')) = ("rule_exceptions"."decided_by" IS NOT NULL AND "rule_exceptions"."decided_at" IS NOT NULL AND "rule_exceptions"."decision_reason" IS NOT NULL));--> statement-breakpoint
ALTER TABLE "rule_exceptions" ADD CONSTRAINT "ck_rule_exception_applied" CHECK ("rule_exceptions"."applied_at" IS NULL OR ("rule_exceptions"."status" = 'approved' AND "rule_exceptions"."notified_at" IS NOT NULL AND "rule_exceptions"."applied_at" >= "rule_exceptions"."notified_at"));--> statement-breakpoint
ALTER TABLE "rule_exceptions" ADD CONSTRAINT "ck_rule_exception_notified" CHECK ("rule_exceptions"."notified_at" IS NULL OR "rule_exceptions"."status" = 'approved');--> statement-breakpoint
ALTER TABLE "rule_exceptions" ADD CONSTRAINT "ck_rule_exception_hash" CHECK ("rule_exceptions"."proposed_critical_hash" ~ '^[0-9a-f]{64}$');--> statement-breakpoint
ALTER TABLE "rule_exceptions" ADD CONSTRAINT "ck_rule_exception_status" CHECK ("rule_exceptions"."status" IN ('pending', 'approved', 'rejected', 'withdrawn'));--> statement-breakpoint
-- Hand-written: a request and its decision are final. Only these moves are allowed: pending →
-- approved | rejected | withdrawn, and on an approved one notified_at then applied_at, once each.
CREATE FUNCTION rule_exceptions_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'rule exceptions are kept' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.competition_id <> OLD.competition_id OR NEW.from_version <> OLD.from_version
     OR NEW.to_version <> OLD.to_version OR NEW.requested_by IS DISTINCT FROM OLD.requested_by
     OR NEW.reason <> OLD.reason OR NEW.affected <> OLD.affected
     OR NEW.affected_participants <> OLD.affected_participants
     OR NEW.proposed_rules <> OLD.proposed_rules OR NEW.proposed_critical_hash <> OLD.proposed_critical_hash
     OR NEW.changed_fields <> OLD.changed_fields OR NEW.changelog <> OLD.changelog
     OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'a rule exception request cannot be edited' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.status <> 'pending' AND (NEW.status <> OLD.status OR NEW.decided_by IS DISTINCT FROM OLD.decided_by
     OR NEW.decided_at IS DISTINCT FROM OLD.decided_at OR NEW.decision_reason IS DISTINCT FROM OLD.decision_reason
     OR NEW.capacity_approved <> OLD.capacity_approved) THEN
    RAISE EXCEPTION 'a rule exception decision is final' USING ERRCODE = 'check_violation';
  END IF;
  IF (OLD.notified_at IS NOT NULL AND NEW.notified_at IS DISTINCT FROM OLD.notified_at)
     OR (OLD.applied_at IS NOT NULL AND NEW.applied_at IS DISTINCT FROM OLD.applied_at) THEN
    RAISE EXCEPTION 'notice and application times are recorded once' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER trg_rule_exceptions_guard BEFORE UPDATE OR DELETE ON rule_exceptions
  FOR EACH ROW EXECUTE FUNCTION rule_exceptions_guard();
