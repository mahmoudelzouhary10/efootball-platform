CREATE TABLE "entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"competition_id" uuid NOT NULL,
	"entrant_type" text NOT NULL,
	"player_profile_id" uuid,
	"clan_id" uuid,
	"status" text NOT NULL,
	"waitlist_seq" integer,
	"registered_by" uuid,
	"registered_at" timestamp with time zone NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"decision_reason" text,
	"withdrawn_by" uuid,
	"withdrawn_at" timestamp with time zone,
	"withdraw_reason" text,
	"checked_in_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "ck_entry_status" CHECK ("entries"."status" IN ('pending', 'confirmed', 'waitlisted', 'withdrawn', 'rejected', 'disqualified')),
	CONSTRAINT "ck_entry_type" CHECK ("entries"."entrant_type" IN ('individual', 'clan')),
	CONSTRAINT "ck_entry_entrant" CHECK (("entries"."entrant_type" = 'individual' AND "entries"."player_profile_id" IS NOT NULL AND "entries"."clan_id" IS NULL) OR ("entries"."entrant_type" = 'clan' AND "entries"."clan_id" IS NOT NULL AND "entries"."player_profile_id" IS NULL)),
	CONSTRAINT "ck_entry_waitlist" CHECK ("entries"."status" <> 'waitlisted' OR "entries"."waitlist_seq" IS NOT NULL),
	CONSTRAINT "ck_entry_withdrawn" CHECK (("entries"."status" = 'withdrawn') = ("entries"."withdrawn_at" IS NOT NULL AND "entries"."withdraw_reason" IS NOT NULL)),
	CONSTRAINT "ck_entry_rejected" CHECK ("entries"."status" NOT IN ('rejected', 'disqualified') OR "entries"."decision_reason" IS NOT NULL),
	CONSTRAINT "ck_entry_version" CHECK ("entries"."version" >= 1)
);
--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_competition_id_competitions_id_fk" FOREIGN KEY ("competition_id") REFERENCES "public"."competitions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_player_profile_id_player_profiles_id_fk" FOREIGN KEY ("player_profile_id") REFERENCES "public"."player_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_clan_id_clans_id_fk" FOREIGN KEY ("clan_id") REFERENCES "public"."clans"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_registered_by_users_id_fk" FOREIGN KEY ("registered_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_withdrawn_by_users_id_fk" FOREIGN KEY ("withdrawn_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_entry_player_active" ON "entries" USING btree ("competition_id","player_profile_id") WHERE "entries"."status" IN ('pending', 'confirmed', 'waitlisted');--> statement-breakpoint
CREATE UNIQUE INDEX "uq_entry_clan_active" ON "entries" USING btree ("competition_id","clan_id") WHERE "entries"."status" IN ('pending', 'confirmed', 'waitlisted');--> statement-breakpoint
CREATE UNIQUE INDEX "uq_entry_waitlist_seq" ON "entries" USING btree ("competition_id","waitlist_seq");--> statement-breakpoint
CREATE INDEX "ix_entry_competition" ON "entries" USING btree ("competition_id","status");--> statement-breakpoint
-- Hand-written: competitions.confirmed_count follows the confirmed entries exactly, so the CHECK
-- confirmed_count <= capacity refuses any path that would overbook (plan §1.2, §8.5).
CREATE FUNCTION entries_confirmed_count() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  delta integer := 0;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'confirmed' THEN delta := 1; END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.competition_id <> OLD.competition_id THEN
      RAISE EXCEPTION 'an entry cannot move to another competition' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.status = 'confirmed' AND OLD.status <> 'confirmed' THEN delta := 1;
    ELSIF OLD.status = 'confirmed' AND NEW.status <> 'confirmed' THEN delta := -1;
    END IF;
  ELSE
    RAISE EXCEPTION 'entries are kept' USING ERRCODE = 'check_violation';
  END IF;
  IF delta <> 0 THEN
    UPDATE competitions SET confirmed_count = confirmed_count + delta WHERE id = NEW.competition_id;
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER trg_entries_confirmed_count BEFORE INSERT OR UPDATE OR DELETE ON entries
  FOR EACH ROW EXECUTE FUNCTION entries_confirmed_count();
