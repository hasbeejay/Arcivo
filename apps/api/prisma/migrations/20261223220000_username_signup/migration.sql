-- Password accounts can use a username alone. Existing email and Google identities stay intact.
ALTER TABLE "users" ALTER COLUMN "email" DROP NOT NULL;
ALTER TABLE "users" ADD CONSTRAINT "users_has_login" CHECK ("username" IS NOT NULL OR "email" IS NOT NULL);
