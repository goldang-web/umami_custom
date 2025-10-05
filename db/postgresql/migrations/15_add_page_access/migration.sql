-- CreateTable
CREATE TABLE IF NOT EXISTS "page_access_endpoint" (
    "page_access_endpoint_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(255) NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "description" VARCHAR(1000),
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "page_access_endpoint_pkey" PRIMARY KEY ("page_access_endpoint_id"),
    CONSTRAINT "page_access_endpoint_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "user"("user_id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "page_access_log" (
    "page_access_log_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "page_access_endpoint_id" UUID NOT NULL,
    "ip" VARCHAR(45),
    "country" CHAR(2),
    "region" VARCHAR(20),
    "city" VARCHAR(50),
    "referer" VARCHAR(1000),
    "user_agent" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "page_access_log_pkey" PRIMARY KEY ("page_access_log_id"),
    CONSTRAINT "page_access_log_endpoint_id_fkey" FOREIGN KEY ("page_access_endpoint_id") REFERENCES "page_access_endpoint"("page_access_endpoint_id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "page_access_endpoint_slug_key" ON "page_access_endpoint"("slug");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "page_access_endpoint_created_by_idx" ON "page_access_endpoint"("created_by");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "page_access_log_endpoint_id_idx" ON "page_access_log"("page_access_endpoint_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "page_access_log_endpoint_id_created_at_idx" ON "page_access_log"("page_access_endpoint_id", "created_at");
