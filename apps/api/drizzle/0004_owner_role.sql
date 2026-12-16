ALTER TABLE "user_roles" DROP CONSTRAINT "ck_user_roles_role";--> statement-breakpoint
CREATE UNIQUE INDEX "uq_user_roles_single_owner" ON "user_roles" USING btree ("role") WHERE "user_roles"."role" = 'owner';--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "ck_user_roles_role" CHECK ("user_roles"."role" IN ('owner', 'admin', 'moderator'));