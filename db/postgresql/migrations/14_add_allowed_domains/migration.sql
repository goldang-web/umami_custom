ALTER TABLE "website"
  ADD COLUMN IF NOT EXISTS "allowed_domains" VARCHAR(2000);
