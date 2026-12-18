CREATE TABLE "entry_captains" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entry_id" uuid NOT NULL,
	"roster_member_id" uuid NOT NULL,
	"appointed_by" uuid,
	"appointed_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_by" uuid,
	"revoke_reason" text,
	CONSTRAINT "ck_captain_revoke" CHECK (("entry_captains"."revoked_at" IS NULL) = ("entry_captains"."revoke_reason" IS NULL)),
	CONSTRAINT "ck_captain_revoke_reason" CHECK ("entry_captains"."revoke_reason" IS NULL OR "entry_captains"."revoke_reason" IN ('leader_revoked', 'departed', 'removed_from_roster', 'competition_ended'))
);
--> statement-breakpoint
CREATE TABLE "entry_clan_snapshots" (
	"entry_id" uuid PRIMARY KEY NOT NULL,
	"clan_name" text NOT NULL,
	"clan_tag" text NOT NULL,
	"logo_media_id" uuid,
	"taken_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "entry_roster_departures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"roster_member_id" uuid NOT NULL,
	"departed_at" timestamp with time zone NOT NULL,
	"kind" text NOT NULL,
	"kicked_by" uuid,
	"kick_reason" text,
	"clan_membership_id" uuid,
	CONSTRAINT "ck_departure_kind" CHECK ("entry_roster_departures"."kind" IN ('left', 'kicked')),
	CONSTRAINT "ck_departure_kick_reason" CHECK ("entry_roster_departures"."kind" <> 'kicked' OR "entry_roster_departures"."kick_reason" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "entry_roster_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entry_id" uuid NOT NULL,
	"competition_id" uuid NOT NULL,
	"player_profile_id" uuid NOT NULL,
	"added_by" uuid,
	"added_at" timestamp with time zone NOT NULL,
	"removed_at" timestamp with time zone,
	"removed_by" uuid,
	"removal_reason" text,
	"late_addition" boolean DEFAULT false NOT NULL,
	"late_addition_reason" text,
	"locked_at" timestamp with time zone,
	"clan_role_at_lock" text,
	"display_name_at_lock" text,
	"game_id_verified_at_lock" boolean,
	CONSTRAINT "ck_roster_removed" CHECK (("entry_roster_members"."removed_at" IS NULL) = ("entry_roster_members"."removal_reason" IS NULL) AND ("entry_roster_members"."removed_at" IS NULL OR "entry_roster_members"."locked_at" IS NULL)),
	CONSTRAINT "ck_roster_snapshot" CHECK (("entry_roster_members"."locked_at" IS NULL) = ("entry_roster_members"."clan_role_at_lock" IS NULL AND "entry_roster_members"."display_name_at_lock" IS NULL AND "entry_roster_members"."game_id_verified_at_lock" IS NULL)),
	CONSTRAINT "ck_roster_late" CHECK ("entry_roster_members"."late_addition" = ("entry_roster_members"."late_addition_reason" IS NOT NULL)),
	CONSTRAINT "ck_roster_late_locked" CHECK (NOT "entry_roster_members"."late_addition" OR "entry_roster_members"."locked_at" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "roster_state" text;--> statement-breakpoint
ALTER TABLE "entry_captains" ADD CONSTRAINT "entry_captains_entry_id_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entry_captains" ADD CONSTRAINT "entry_captains_roster_member_id_entry_roster_members_id_fk" FOREIGN KEY ("roster_member_id") REFERENCES "public"."entry_roster_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entry_captains" ADD CONSTRAINT "entry_captains_appointed_by_users_id_fk" FOREIGN KEY ("appointed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entry_captains" ADD CONSTRAINT "entry_captains_revoked_by_users_id_fk" FOREIGN KEY ("revoked_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entry_clan_snapshots" ADD CONSTRAINT "entry_clan_snapshots_entry_id_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entry_clan_snapshots" ADD CONSTRAINT "entry_clan_snapshots_logo_media_id_media_id_fk" FOREIGN KEY ("logo_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entry_roster_departures" ADD CONSTRAINT "entry_roster_departures_roster_member_id_entry_roster_members_id_fk" FOREIGN KEY ("roster_member_id") REFERENCES "public"."entry_roster_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entry_roster_departures" ADD CONSTRAINT "entry_roster_departures_kicked_by_users_id_fk" FOREIGN KEY ("kicked_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entry_roster_departures" ADD CONSTRAINT "entry_roster_departures_clan_membership_id_clan_memberships_id_fk" FOREIGN KEY ("clan_membership_id") REFERENCES "public"."clan_memberships"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entry_roster_members" ADD CONSTRAINT "entry_roster_members_entry_id_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entry_roster_members" ADD CONSTRAINT "entry_roster_members_competition_id_competitions_id_fk" FOREIGN KEY ("competition_id") REFERENCES "public"."competitions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entry_roster_members" ADD CONSTRAINT "entry_roster_members_player_profile_id_player_profiles_id_fk" FOREIGN KEY ("player_profile_id") REFERENCES "public"."player_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entry_roster_members" ADD CONSTRAINT "entry_roster_members_added_by_users_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entry_roster_members" ADD CONSTRAINT "entry_roster_members_removed_by_users_id_fk" FOREIGN KEY ("removed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_captain_active" ON "entry_captains" USING btree ("entry_id") WHERE "entry_captains"."revoked_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_departure_member" ON "entry_roster_departures" USING btree ("roster_member_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_roster_player_competition" ON "entry_roster_members" USING btree ("competition_id","player_profile_id") WHERE "entry_roster_members"."removed_at" IS NULL;--> statement-breakpoint
CREATE INDEX "ix_roster_entry" ON "entry_roster_members" USING btree ("entry_id");--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "ck_entry_roster_state" CHECK (("entries"."entrant_type" = 'clan') = ("entries"."roster_state" IS NOT NULL) AND ("entries"."roster_state" IS NULL OR "entries"."roster_state" IN ('editable', 'incomplete', 'locked')));--> statement-breakpoint
-- Hand-written (plan §1.2, §7): locked roster rows are a historical snapshot. Only an unlocked row
-- may be removed or locked; nothing is deleted; departures are insert-only.
CREATE FUNCTION entry_roster_members_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'roster rows are kept' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.entry_id <> OLD.entry_id OR NEW.competition_id <> OLD.competition_id
     OR NEW.player_profile_id <> OLD.player_profile_id OR NEW.added_at <> OLD.added_at
     OR NEW.late_addition <> OLD.late_addition
     OR NEW.late_addition_reason IS DISTINCT FROM OLD.late_addition_reason THEN
    RAISE EXCEPTION 'roster rows cannot be rewritten' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.locked_at IS NOT NULL AND (NEW.locked_at IS DISTINCT FROM OLD.locked_at
     OR NEW.clan_role_at_lock IS DISTINCT FROM OLD.clan_role_at_lock
     OR NEW.display_name_at_lock IS DISTINCT FROM OLD.display_name_at_lock
     OR NEW.game_id_verified_at_lock IS DISTINCT FROM OLD.game_id_verified_at_lock
     OR NEW.removed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'a locked roster snapshot is immutable' USING ERRCODE = 'check_violation',
      CONSTRAINT = 'ck_roster_snapshot_immutable';
  END IF;
  IF OLD.removed_at IS NOT NULL AND (NEW.removed_at IS DISTINCT FROM OLD.removed_at OR NEW.locked_at IS NOT NULL) THEN
    RAISE EXCEPTION 'a removed roster row stays removed' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER trg_entry_roster_members_guard BEFORE UPDATE OR DELETE ON entry_roster_members
  FOR EACH ROW EXECUTE FUNCTION entry_roster_members_guard();--> statement-breakpoint
CREATE FUNCTION entry_roster_departures_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'departures are insert-only' USING ERRCODE = 'check_violation';
END $$;--> statement-breakpoint
CREATE TRIGGER trg_entry_roster_departures_guard BEFORE UPDATE OR DELETE ON entry_roster_departures
  FOR EACH ROW EXECUTE FUNCTION entry_roster_departures_guard();--> statement-breakpoint
-- A captain is a member of the same entry's roster who has not departed.
CREATE FUNCTION entry_captains_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM entry_roster_members m
    WHERE m.id = NEW.roster_member_id AND m.entry_id = NEW.entry_id AND m.removed_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM entry_roster_departures d WHERE d.roster_member_id = m.id)
  ) AND NEW.revoked_at IS NULL THEN
    RAISE EXCEPTION 'the captain must be on this entry''s roster and not have departed'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'ck_captain_on_roster';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER trg_entry_captains_guard BEFORE INSERT OR UPDATE ON entry_captains
  FOR EACH ROW EXECUTE FUNCTION entry_captains_guard();
