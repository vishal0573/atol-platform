-- ADR-009: unkeyed sha256 of the canonical placement token, the value exchanged in CSV files and compared by the legacy side.
ALTER TABLE "placement_tokens" ADD COLUMN "token_sha256" VARCHAR(64);
CREATE UNIQUE INDEX "placement_tokens_token_sha256_key" ON "placement_tokens"("token_sha256");
