-- ATOL-212 / M22-04: typo-tolerant location search (pg_trgm, extension created in the init migration).
-- array_to_string is only STABLE, so an IMMUTABLE wrapper is needed to index the aliases.
CREATE OR REPLACE FUNCTION atol_alias_text(aliases text[]) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE
  AS $$ SELECT array_to_string(aliases, ' ') $$;

CREATE INDEX IF NOT EXISTS locations_name_trgm_idx ON "locations" USING GIN (lower("name") gin_trgm_ops);
CREATE INDEX IF NOT EXISTS locations_aliases_trgm_idx ON "locations" USING GIN (lower(atol_alias_text("aliases")) gin_trgm_ops);

-- Master list search (clients, employees)
CREATE INDEX IF NOT EXISTS clients_name_trgm_idx ON "clients" USING GIN (lower("name") gin_trgm_ops);
CREATE INDEX IF NOT EXISTS employees_name_trgm_idx ON "employees" USING GIN (lower("name") gin_trgm_ops);

-- Case-insensitive uniqueness helpers for masters (same name must not exist twice with different case/spacing)
CREATE UNIQUE INDEX IF NOT EXISTS designations_vertical_name_ci_uq
  ON "designations" ("vertical_id", lower("name"));
