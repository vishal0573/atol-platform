-- CreateEnum
CREATE TYPE "VehicleAvailabilityState" AS ENUM ('AVAILABLE', 'NOT_AVAILABLE');

-- CreateTable
CREATE TABLE "vehicle_availability" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "vehicle_id" UUID NOT NULL,
    "state" "VehicleAvailabilityState" NOT NULL,
    "available_from" TIMESTAMPTZ(3),
    "pin" VARCHAR(6),
    "place_name" VARCHAR(100),
    "location_id" UUID,
    "updated_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "vehicle_availability_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "vehicle_availability_vehicle_id_key" ON "vehicle_availability"("vehicle_id");

-- CreateIndex
CREATE INDEX "vehicle_availability_location_id_idx" ON "vehicle_availability"("location_id");

-- CreateIndex
CREATE INDEX "vehicle_availability_state_available_from_idx" ON "vehicle_availability"("state", "available_from");

-- AddForeignKey
ALTER TABLE "vehicle_availability" ADD CONSTRAINT "vehicle_availability_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_availability" ADD CONSTRAINT "vehicle_availability_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

