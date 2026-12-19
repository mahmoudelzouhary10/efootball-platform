CREATE TABLE "advancement_ledger" (
	"fixture_id" uuid NOT NULL,
	"result_revision" smallint NOT NULL,
	"applied_at" timestamp with time zone NOT NULL,
	"job_id" text NOT NULL,
	"downstream" jsonb NOT NULL,
	CONSTRAINT "advancement_ledger_fixture_id_result_revision_pk" PRIMARY KEY("fixture_id","result_revision"),
	CONSTRAINT "ck_ledger_revision" CHECK ("advancement_ledger"."result_revision" >= 0)
);
--> statement-breakpoint
CREATE TABLE "fixture_results" (
	"fixture_id" uuid NOT NULL,
	"revision" smallint NOT NULL,
	"is_current" boolean NOT NULL,
	"outcome" text NOT NULL,
	"home_score" smallint NOT NULL,
	"away_score" smallint NOT NULL,
	"home_game_goals" smallint,
	"away_game_goals" smallint,
	"source" text NOT NULL,
	"source_ref" text NOT NULL,
	"rule_version_no" integer NOT NULL,
	"finalized_by" uuid,
	"finalized_at" timestamp with time zone NOT NULL,
	"supersede_reason" text,
	CONSTRAINT "fixture_results_fixture_id_revision_pk" PRIMARY KEY("fixture_id","revision"),
	CONSTRAINT "ck_result_revision" CHECK ("fixture_results"."revision" >= 1),
	CONSTRAINT "ck_result_outcome" CHECK ("fixture_results"."outcome" IN ('home', 'away', 'draw')),
	CONSTRAINT "ck_result_source" CHECK ("fixture_results"."source" IN ('mutual_confirmation', 'official_ruling', 'encounter_aggregate')),
	CONSTRAINT "ck_result_scores" CHECK ("fixture_results"."home_score" >= 0 AND "fixture_results"."away_score" >= 0),
	CONSTRAINT "ck_result_consistent" CHECK (("fixture_results"."outcome" <> 'draw' OR "fixture_results"."home_score" = "fixture_results"."away_score")
        AND ("fixture_results"."outcome" <> 'home' OR "fixture_results"."home_score" >= "fixture_results"."away_score")
        AND ("fixture_results"."outcome" <> 'away' OR "fixture_results"."away_score" >= "fixture_results"."home_score")),
	CONSTRAINT "ck_result_correction" CHECK (("fixture_results"."revision" = 1) = ("fixture_results"."supersede_reason" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "playoffs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"stage_id" uuid NOT NULL,
	"group_no" smallint NOT NULL,
	"span_start" smallint NOT NULL,
	"span_size" smallint NOT NULL,
	"tied_entries" jsonb NOT NULL,
	"classes" jsonb NOT NULL,
	"playoff_stage_id" uuid NOT NULL,
	"randomness" text NOT NULL,
	"created_from_results" jsonb NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"blocks" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "ck_playoff_randomness" CHECK ("playoffs"."randomness" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "ck_playoff_size" CHECK ("playoffs"."span_size" >= 2 AND "playoffs"."span_start" >= 1),
	CONSTRAINT "ck_playoff_status" CHECK ("playoffs"."status" IN ('open', 'complete')),
	CONSTRAINT "ck_playoff_complete" CHECK (("playoffs"."status" = 'complete') = ("playoffs"."blocks" IS NOT NULL AND "playoffs"."completed_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "standing_groups" (
	"stage_id" uuid NOT NULL,
	"group_no" smallint NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"completed_at" timestamp with time zone,
	"locked_at" timestamp with time zone,
	"final_order" jsonb,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "standing_groups_stage_id_group_no_pk" PRIMARY KEY("stage_id","group_no"),
	CONSTRAINT "ck_standing_group_status" CHECK ("standing_groups"."status" IN ('open', 'complete', 'locked')),
	CONSTRAINT "ck_standing_group_locked" CHECK (("standing_groups"."status" = 'locked') = ("standing_groups"."locked_at" IS NOT NULL AND "standing_groups"."final_order" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "standings" (
	"stage_id" uuid NOT NULL,
	"group_no" smallint NOT NULL,
	"entry_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"tied" boolean NOT NULL,
	"final_rank" smallint,
	"played" smallint NOT NULL,
	"won" smallint NOT NULL,
	"drawn" smallint NOT NULL,
	"lost" smallint NOT NULL,
	"score_for" smallint NOT NULL,
	"score_against" smallint NOT NULL,
	"difference" smallint NOT NULL,
	"points" smallint NOT NULL,
	"provisional" boolean NOT NULL,
	"computed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "standings_stage_id_group_no_entry_id_pk" PRIMARY KEY("stage_id","group_no","entry_id")
);
--> statement-breakpoint
ALTER TABLE "fixtures" DROP CONSTRAINT "ck_fixture_status";--> statement-breakpoint
ALTER TABLE "fixtures" DROP CONSTRAINT "ck_fixture_scheduled";--> statement-breakpoint
ALTER TABLE "stages" DROP CONSTRAINT "ck_stage_type";--> statement-breakpoint
ALTER TABLE "fixtures" ADD COLUMN "void_reason" text;--> statement-breakpoint
ALTER TABLE "fixtures" ADD COLUMN "voided_by" uuid;--> statement-breakpoint
ALTER TABLE "fixtures" ADD COLUMN "voided_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "advancement_ledger" ADD CONSTRAINT "advancement_ledger_fixture_id_fixtures_id_fk" FOREIGN KEY ("fixture_id") REFERENCES "public"."fixtures"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fixture_results" ADD CONSTRAINT "fixture_results_fixture_id_fixtures_id_fk" FOREIGN KEY ("fixture_id") REFERENCES "public"."fixtures"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fixture_results" ADD CONSTRAINT "fixture_results_finalized_by_users_id_fk" FOREIGN KEY ("finalized_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "playoffs" ADD CONSTRAINT "playoffs_stage_id_stages_id_fk" FOREIGN KEY ("stage_id") REFERENCES "public"."stages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "playoffs" ADD CONSTRAINT "playoffs_playoff_stage_id_stages_id_fk" FOREIGN KEY ("playoff_stage_id") REFERENCES "public"."stages"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "standing_groups" ADD CONSTRAINT "standing_groups_stage_id_stages_id_fk" FOREIGN KEY ("stage_id") REFERENCES "public"."stages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "standings" ADD CONSTRAINT "standings_stage_id_stages_id_fk" FOREIGN KEY ("stage_id") REFERENCES "public"."stages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "standings" ADD CONSTRAINT "standings_entry_id_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."entries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_fixture_result_current" ON "fixture_results" USING btree ("fixture_id") WHERE "fixture_results"."is_current";--> statement-breakpoint
CREATE UNIQUE INDEX "uq_playoff_span" ON "playoffs" USING btree ("stage_id","group_no","span_start");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_playoff_stage" ON "playoffs" USING btree ("playoff_stage_id");--> statement-breakpoint
ALTER TABLE "fixtures" ADD CONSTRAINT "fixtures_voided_by_users_id_fk" FOREIGN KEY ("voided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fixtures" ADD CONSTRAINT "ck_fixture_void" CHECK (("fixtures"."status" = 'void') = ("fixtures"."void_reason" IS NOT NULL AND "fixtures"."voided_at" IS NOT NULL));--> statement-breakpoint
ALTER TABLE "fixtures" ADD CONSTRAINT "ck_fixture_status" CHECK ("fixtures"."status" IN ('awaiting_sources', 'scheduled', 'bye', 'final', 'void', 'retired'));--> statement-breakpoint
ALTER TABLE "fixtures" ADD CONSTRAINT "ck_fixture_scheduled" CHECK ("fixtures"."status" NOT IN ('scheduled', 'final', 'void') OR ("fixtures"."home_entry_id" IS NOT NULL AND "fixtures"."away_entry_id" IS NOT NULL));--> statement-breakpoint
ALTER TABLE "stages" ADD CONSTRAINT "ck_stage_type" CHECK ("stages"."type" IN ('single_elimination', 'round_robin', 'groups', 'knockout', 'playoff'));--> statement-breakpoint
CREATE OR REPLACE FUNCTION fixtures_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'fixtures are kept' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.stage_id <> OLD.stage_id OR NEW.draw_revision <> OLD.draw_revision
     OR NEW.round <> OLD.round OR NEW.group_no <> OLD.group_no OR NEW.position <> OLD.position
     OR NEW.leg <> OLD.leg OR NEW.key <> OLD.key
     OR NEW.home_source <> OLD.home_source OR NEW.away_source <> OLD.away_source
     OR (OLD.home_entry_id IS NOT NULL AND NEW.home_entry_id IS DISTINCT FROM OLD.home_entry_id)
     OR (OLD.away_entry_id IS NOT NULL AND NEW.away_entry_id IS DISTINCT FROM OLD.away_entry_id) THEN
    RAISE EXCEPTION 'a fixture''s pairing cannot be rewritten' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.retired_at IS NOT NULL THEN
    RAISE EXCEPTION 'a retired fixture stays retired' USING ERRCODE = 'check_violation';
  END IF;
  -- P03-07: a completed fixture stays completed. Final and void are terminal; a bye (which has no
  -- result) may only be retired, by an approved redraw before any result exists.
  IF NEW.status <> OLD.status
     AND (OLD.status IN ('final', 'void') OR (OLD.status = 'bye' AND NEW.status <> 'retired')) THEN
    RAISE EXCEPTION 'a completed fixture stays completed' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE FUNCTION fixture_results_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'results are kept' USING ERRCODE = 'check_violation';
  END IF;
  -- The only change: the current revision stops being current when a later one supersedes it.
  IF (to_jsonb(NEW) - 'is_current') <> (to_jsonb(OLD) - 'is_current')
     OR NOT (OLD.is_current AND NOT NEW.is_current) THEN
    RAISE EXCEPTION 'results are insert-only' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER trg_fixture_results_guard BEFORE UPDATE OR DELETE ON fixture_results
  FOR EACH ROW EXECUTE FUNCTION fixture_results_guard();--> statement-breakpoint
CREATE FUNCTION fixture_results_fixture_check() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE f fixtures%ROWTYPE;
BEGIN
  SELECT * INTO f FROM fixtures WHERE id = NEW.fixture_id;
  IF f.retired_at IS NOT NULL OR f.home_entry_id IS NULL OR f.away_entry_id IS NULL
     OR f.status IN ('bye', 'void', 'retired', 'awaiting_sources') THEN
    RAISE EXCEPTION 'a result needs a live fixture with both sides known' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER trg_fixture_results_fixture BEFORE INSERT ON fixture_results
  FOR EACH ROW EXECUTE FUNCTION fixture_results_fixture_check();--> statement-breakpoint
CREATE FUNCTION advancement_ledger_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'the advancement ledger is insert-only' USING ERRCODE = 'check_violation';
END $$;--> statement-breakpoint
CREATE TRIGGER trg_advancement_ledger_guard BEFORE UPDATE OR DELETE ON advancement_ledger
  FOR EACH ROW EXECUTE FUNCTION advancement_ledger_guard();
