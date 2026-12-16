-- Meeting 15 Dec 2026 (D-115): part load / FTL, load class (Standard / ODC / Overweight) with cargo size,
-- vehicle type width / height / class, route transit days and the return-route vendor tick.
CREATE TYPE "LoadType" AS ENUM ('FTL', 'PART_LOAD');
CREATE TYPE "CargoClass" AS ENUM ('STANDARD', 'ODC', 'OVERWEIGHT');

ALTER TABLE "vehicle_types"
  ADD COLUMN "width_ft" DECIMAL(5,1),
  ADD COLUMN "height_ft" DECIMAL(5,1),
  ADD COLUMN "cargo_class" "CargoClass" NOT NULL DEFAULT 'STANDARD';

ALTER TABLE "routes"
  ADD COLUMN "transit_days" SMALLINT,
  ADD COLUMN "notify_return_vendors" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "enquiry_lines"
  ADD COLUMN "load_type" "LoadType" NOT NULL DEFAULT 'FTL',
  ADD COLUMN "cargo_class" "CargoClass" NOT NULL DEFAULT 'STANDARD',
  ADD COLUMN "cargo_length_ft" DECIMAL(5,1),
  ADD COLUMN "cargo_width_ft" DECIMAL(5,1),
  ADD COLUMN "cargo_height_ft" DECIMAL(5,1);

ALTER TABLE "placements"
  ADD COLUMN "load_type" "LoadType" NOT NULL DEFAULT 'FTL',
  ADD COLUMN "cargo_class" "CargoClass" NOT NULL DEFAULT 'STANDARD',
  ADD COLUMN "cargo_length_ft" DECIMAL(5,1),
  ADD COLUMN "cargo_width_ft" DECIMAL(5,1),
  ADD COLUMN "cargo_height_ft" DECIMAL(5,1),
  ADD COLUMN "cargo_weight_t" DECIMAL(8,2);

ALTER TABLE "rate_history" ADD COLUMN "load_type" "LoadType" NOT NULL DEFAULT 'FTL';

ALTER TABLE "routes" ADD CONSTRAINT "routes_transit_days_check" CHECK ("transit_days" IS NULL OR "transit_days" BETWEEN 0 AND 30);
