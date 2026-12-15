-- D-114: admin-managed option lists and integration settings saved from the admin screen.

-- Vehicle category becomes an open, admin-managed list (no code branches on its values).
ALTER TABLE "vehicle_types" ALTER COLUMN "category" TYPE VARCHAR(30) USING "category"::text;
DROP TYPE "VehicleCategory";

CREATE TABLE "list_options" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "list_key" VARCHAR(40) NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "label" VARCHAR(120) NOT NULL,
    "label_hi" VARCHAR(120),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    CONSTRAINT "list_options_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "list_options_list_key_code_key" ON "list_options"("list_key", "code");
CREATE INDEX "list_options_list_key_is_active_sort_order_idx" ON "list_options"("list_key", "is_active", "sort_order");

CREATE TABLE "integration_values" (
    "key" VARCHAR(80) NOT NULL,
    "value_enc" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "updated_by" UUID,
    CONSTRAINT "integration_values_pkey" PRIMARY KEY ("key")
);
