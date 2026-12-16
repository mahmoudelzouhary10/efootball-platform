CREATE TABLE "audit_chain_head" (
	"id" smallint PRIMARY KEY NOT NULL,
	"seq" bigint NOT NULL,
	"hash" text NOT NULL,
	CONSTRAINT "ck_audit_chain_head_single" CHECK ("audit_chain_head"."id" = 1)
);
--> statement-breakpoint
ALTER TABLE "audit_logs" DROP CONSTRAINT "audit_logs_actor_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "audit_logs" ADD COLUMN "seq" bigint;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD COLUMN "prev_hash" text;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD COLUMN "hash" text;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_audit_seq" ON "audit_logs" USING btree ("seq");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_audit_prev_hash" ON "audit_logs" USING btree ("prev_hash");--> statement-breakpoint
-- ── Hand-written: hash chain, backfill, append-only rules ───────────────────────────────────
-- The canonical text of a row. The same format is rebuilt in Node by AuditChainService.verify,
-- so verification does not depend on trusting this function.
CREATE FUNCTION "audit_entry_canonical"(
	p_seq bigint, p_prev text, p_id uuid, p_actor uuid, p_action text, p_target_type text,
	p_target_id text, p_metadata jsonb, p_ip text, p_created_at timestamptz
) RETURNS text LANGUAGE sql STABLE AS $$
	SELECT concat_ws(E'\x1f',
		p_seq::text, p_prev, p_id::text, coalesce(p_actor::text, ''), p_action, p_target_type,
		p_target_id, coalesce(p_metadata::text, ''), coalesce(p_ip, ''),
		to_char(p_created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'))
$$;--> statement-breakpoint
CREATE FUNCTION "audit_entry_hash"(p_prev text, p_canonical text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
	SELECT encode(sha256(convert_to(p_prev || E'\x1e' || p_canonical, 'UTF8')), 'hex')
$$;--> statement-breakpoint
-- Chain the rows that already exist, oldest first. Genesis predecessor: 64 zeros.
DO $$
DECLARE
	r record;
	prev text := repeat('0', 64);
	n bigint := 0;
	h text;
BEGIN
	FOR r IN SELECT * FROM "audit_logs" ORDER BY "created_at", "id" LOOP
		n := n + 1;
		h := audit_entry_hash(prev, audit_entry_canonical(n, prev, r.id, r.actor_user_id, r.action,
			r.target_type, r.target_id, r.metadata, r.ip, r.created_at));
		UPDATE "audit_logs" SET "seq" = n, "prev_hash" = prev, "hash" = h WHERE "id" = r.id;
		prev := h;
	END LOOP;
	INSERT INTO "audit_chain_head" ("id", "seq", "hash") VALUES (1, n, prev);
END $$;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "ck_audit_chained" CHECK ("audit_logs"."seq" IS NOT NULL AND "audit_logs"."prev_hash" IS NOT NULL AND "audit_logs"."hash" IS NOT NULL);--> statement-breakpoint
-- Every insert takes the next position. The head row lock serializes concurrent writers; under
-- REPEATABLE READ a concurrent writer gets a serialization error instead of forking the chain.
-- SECURITY DEFINER so a least-privilege app role needs no write access to the head row.
CREATE FUNCTION "audit_logs_chain"() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
	head record;
BEGIN
	SELECT "seq", "hash" INTO head FROM "audit_chain_head" WHERE "id" = 1 FOR UPDATE;
	IF NOT FOUND THEN
		RAISE EXCEPTION 'audit chain head is missing';
	END IF;
	NEW."seq" := head.seq + 1;
	NEW."prev_hash" := head.hash;
	NEW."hash" := audit_entry_hash(head.hash, audit_entry_canonical(NEW."seq", NEW."prev_hash",
		NEW."id", NEW."actor_user_id", NEW."action", NEW."target_type", NEW."target_id",
		NEW."metadata", NEW."ip", NEW."created_at"));
	UPDATE "audit_chain_head" SET "seq" = NEW."seq", "hash" = NEW."hash" WHERE "id" = 1;
	RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER "audit_logs_chain" BEFORE INSERT ON "audit_logs"
	FOR EACH ROW EXECUTE FUNCTION "audit_logs_chain"();--> statement-breakpoint
CREATE FUNCTION "audit_logs_reject_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	RAISE EXCEPTION 'audit_logs is append-only (% rejected)', TG_OP
		USING ERRCODE = 'insufficient_privilege';
END $$;--> statement-breakpoint
CREATE TRIGGER "audit_logs_no_update_delete" BEFORE UPDATE OR DELETE ON "audit_logs"
	FOR EACH ROW EXECUTE FUNCTION "audit_logs_reject_change"();--> statement-breakpoint
CREATE TRIGGER "audit_logs_no_truncate" BEFORE TRUNCATE ON "audit_logs"
	FOR EACH STATEMENT EXECUTE FUNCTION "audit_logs_reject_change"();--> statement-breakpoint
CREATE TRIGGER "audit_chain_head_no_delete" BEFORE DELETE OR TRUNCATE ON "audit_chain_head"
	FOR EACH STATEMENT EXECUTE FUNCTION "audit_logs_reject_change"();

