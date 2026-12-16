-- Least-privilege database role for the running API (production and staging).
--
-- Migrations run as the schema owner (DATABASE_URL of the migrate step). The API runs as this
-- role, which cannot change or delete audit records and cannot disable the triggers that
-- protect them, because it does not own any table.
--
-- Run as the schema owner after migrations, with the role name and password filled in:
--   psql "$OWNER_DATABASE_URL" -v app_role=efp_app -v app_password='...' -f scripts/db-app-role.sql
-- Re-run after each migration that adds tables (grants apply to existing tables).

\set ON_ERROR_STOP on

SELECT format('CREATE ROLE %I LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE', :'app_role', :'app_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'app_role') \gexec

GRANT CONNECT ON DATABASE :"DBNAME" TO :"app_role";
GRANT USAGE ON SCHEMA public TO :"app_role";

-- Application tables: read and write rows. Never TRUNCATE, never DDL.
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO :"app_role";
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO :"app_role";
REVOKE TRUNCATE ON ALL TABLES IN SCHEMA public FROM :"app_role";

-- Audit: append and read only. The chain head is written by the SECURITY DEFINER trigger.
REVOKE UPDATE, DELETE, TRUNCATE ON audit_logs FROM :"app_role";
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON audit_chain_head FROM :"app_role";
GRANT SELECT ON audit_chain_head TO :"app_role";

-- Migration bookkeeping is read-only for the app.
REVOKE INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA drizzle FROM :"app_role";

-- pg-boss creates and maintains its own schema at start-up.
GRANT CREATE ON DATABASE :"DBNAME" TO :"app_role";
