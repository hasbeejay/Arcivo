-- Accounts scheduled for deletion are purged after the 7-day grace period.
ALTER TABLE "users" ADD COLUMN "deletion_scheduled_for" TIMESTAMP(3);

CREATE INDEX "users_deletion_scheduled_for_idx" ON "users"("deletion_scheduled_for");
