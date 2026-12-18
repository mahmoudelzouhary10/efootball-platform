CREATE TABLE "draws" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"stage_id" uuid NOT NULL,
	"revision" smallint NOT NULL,
	"algorithm" text NOT NULL,
	"algorithm_version" text NOT NULL,
	"randomness" text NOT NULL,
	"inputs" jsonb NOT NULL,
	"result" jsonb NOT NULL,
	"request_key" uuid NOT NULL,
	"performed_by" uuid,
	"performed_at" timestamp with time zone NOT NULL,
	"redraw_request_id" uuid,
	"supersedes_revision" smallint,
	CONSTRAINT "ck_draw_revision" CHECK ("draws"."revision" BETWEEN 1 AND 3),
	CONSTRAINT "ck_draw_randomness" CHECK ("draws"."randomness" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "ck_draw_redraw" CHECK (("draws"."revision" = 1) = ("draws"."redraw_request_id" IS NULL AND "draws"."supersedes_revision" IS NULL)),
	CONSTRAINT "ck_draw_supersedes" CHECK ("draws"."supersedes_revision" IS NULL OR "draws"."supersedes_revision" = "draws"."revision" - 1)
);
--> statement-breakpoint
CREATE TABLE "fixtures" (
	"id" uuid PRIMARY KEY NOT NULL,
	"stage_id" uuid NOT NULL,
	"draw_revision" smallint NOT NULL,
	"round" smallint NOT NULL,
	"group_no" smallint DEFAULT 0 NOT NULL,
	"position" smallint NOT NULL,
	"leg" smallint DEFAULT 1 NOT NULL,
	"key" text NOT NULL,
	"home_entry_id" uuid,
	"away_entry_id" uuid,
	"home_source" jsonb NOT NULL,
	"away_source" jsonb NOT NULL,
	"status" text NOT NULL,
	"window_opens_at" timestamp with time zone NOT NULL,
	"window_closes_at" timestamp with time zone NOT NULL,
	"retired_at" timestamp with time zone,
	"retired_by_revision" smallint,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_fixture_status" CHECK ("fixtures"."status" IN ('awaiting_sources', 'scheduled', 'bye', 'retired')),
	CONSTRAINT "ck_fixture_sides" CHECK ("fixtures"."home_entry_id" IS DISTINCT FROM "fixtures"."away_entry_id" OR "fixtures"."home_entry_id" IS NULL),
	CONSTRAINT "ck_fixture_bye" CHECK ("fixtures"."status" <> 'bye' OR ("fixtures"."home_entry_id" IS NOT NULL AND "fixtures"."away_entry_id" IS NULL)),
	CONSTRAINT "ck_fixture_scheduled" CHECK ("fixtures"."status" <> 'scheduled' OR ("fixtures"."home_entry_id" IS NOT NULL AND "fixtures"."away_entry_id" IS NOT NULL)),
	CONSTRAINT "ck_fixture_retired" CHECK (("fixtures"."status" = 'retired') = ("fixtures"."retired_at" IS NOT NULL AND "fixtures"."retired_by_revision" IS NOT NULL)),
	CONSTRAINT "ck_fixture_window" CHECK ("fixtures"."window_closes_at" > "fixtures"."window_opens_at"),
	CONSTRAINT "ck_fixture_numbers" CHECK ("fixtures"."round" >= 1 AND "fixtures"."group_no" >= 0 AND "fixtures"."position" >= 1)
);
--> statement-breakpoint
CREATE TABLE "redraw_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"competition_id" uuid NOT NULL,
	"from_revision" smallint NOT NULL,
	"requested_by" uuid,
	"reason" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"decision_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_redraw_request_status" CHECK ("redraw_requests"."status" IN ('pending', 'approved', 'rejected', 'withdrawn')),
	CONSTRAINT "ck_redraw_request_decided" CHECK (("redraw_requests"."status" IN ('approved', 'rejected')) = ("redraw_requests"."decided_by" IS NOT NULL AND "redraw_requests"."decided_at" IS NOT NULL AND "redraw_requests"."decision_reason" IS NOT NULL)),
	CONSTRAINT "ck_redraw_request_decider" CHECK ("redraw_requests"."decided_by" IS NULL OR "redraw_requests"."decided_by" IS DISTINCT FROM "redraw_requests"."requested_by")
);
--> statement-breakpoint
CREATE TABLE "stages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"competition_id" uuid NOT NULL,
	"order" smallint NOT NULL,
	"type" text NOT NULL,
	"config" jsonb NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"authoritative_draw_revision" smallint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_stage_type" CHECK ("stages"."type" IN ('single_elimination', 'round_robin', 'groups', 'knockout')),
	CONSTRAINT "ck_stage_status" CHECK ("stages"."status" IN ('pending', 'drawn', 'in_progress', 'completed')),
	CONSTRAINT "ck_stage_authoritative" CHECK (("stages"."status" = 'pending') = ("stages"."authoritative_draw_revision" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "seed" integer;--> statement-breakpoint
ALTER TABLE "draws" ADD CONSTRAINT "draws_stage_id_stages_id_fk" FOREIGN KEY ("stage_id") REFERENCES "public"."stages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "draws" ADD CONSTRAINT "draws_performed_by_users_id_fk" FOREIGN KEY ("performed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "draws" ADD CONSTRAINT "draws_redraw_request_id_redraw_requests_id_fk" FOREIGN KEY ("redraw_request_id") REFERENCES "public"."redraw_requests"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fixtures" ADD CONSTRAINT "fixtures_stage_id_stages_id_fk" FOREIGN KEY ("stage_id") REFERENCES "public"."stages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fixtures" ADD CONSTRAINT "fixtures_home_entry_id_entries_id_fk" FOREIGN KEY ("home_entry_id") REFERENCES "public"."entries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fixtures" ADD CONSTRAINT "fixtures_away_entry_id_entries_id_fk" FOREIGN KEY ("away_entry_id") REFERENCES "public"."entries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redraw_requests" ADD CONSTRAINT "redraw_requests_competition_id_competitions_id_fk" FOREIGN KEY ("competition_id") REFERENCES "public"."competitions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redraw_requests" ADD CONSTRAINT "redraw_requests_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redraw_requests" ADD CONSTRAINT "redraw_requests_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stages" ADD CONSTRAINT "stages_competition_id_competitions_id_fk" FOREIGN KEY ("competition_id") REFERENCES "public"."competitions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_draw_revision" ON "draws" USING btree ("stage_id","revision");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_draw_request_key" ON "draws" USING btree ("stage_id","request_key");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_fixture_position" ON "fixtures" USING btree ("stage_id","round","group_no","position") WHERE "fixtures"."retired_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_fixture_key" ON "fixtures" USING btree ("stage_id","draw_revision","key");--> statement-breakpoint
CREATE INDEX "ix_fixtures_home" ON "fixtures" USING btree ("home_entry_id");--> statement-breakpoint
CREATE INDEX "ix_fixtures_away" ON "fixtures" USING btree ("away_entry_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_redraw_request_pending" ON "redraw_requests" USING btree ("competition_id") WHERE "redraw_requests"."status" = 'pending';--> statement-breakpoint
CREATE UNIQUE INDEX "uq_stage_order" ON "stages" USING btree ("competition_id","order");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_entry_seed" ON "entries" USING btree ("competition_id","seed") WHERE "entries"."seed" IS NOT NULL AND "entries"."status" = 'confirmed';--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "ck_entry_seed" CHECK ("entries"."seed" IS NULL OR "entries"."seed" >= 1);--> statement-breakpoint
CREATE FUNCTION draws_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'draws are insert-only' USING ERRCODE = 'check_violation';
END $$;--> statement-breakpoint
CREATE TRIGGER trg_draws_guard BEFORE UPDATE OR DELETE ON draws
  FOR EACH ROW EXECUTE FUNCTION draws_guard();--> statement-breakpoint
CREATE FUNCTION fixtures_guard() RETURNS trigger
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
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER trg_fixtures_guard BEFORE UPDATE OR DELETE ON fixtures
  FOR EACH ROW EXECUTE FUNCTION fixtures_guard();--> statement-breakpoint
CREATE FUNCTION stages_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'stages are kept' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.authoritative_draw_revision < OLD.authoritative_draw_revision THEN
    RAISE EXCEPTION 'the authoritative draw revision only moves forward' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.competition_id <> OLD.competition_id OR NEW."order" <> OLD."order" OR NEW.type <> OLD.type THEN
    RAISE EXCEPTION 'a stage cannot be rewritten' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER trg_stages_guard BEFORE UPDATE OR DELETE ON stages
  FOR EACH ROW EXECUTE FUNCTION stages_guard();
