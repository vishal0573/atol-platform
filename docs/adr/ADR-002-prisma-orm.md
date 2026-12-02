# ADR-002: Prisma ORM on PostgreSQL 16

- Status: Accepted
- Date: 2026-12-03
- Related: [02-data-model](../architecture/02-data-model.md), [schema.draft.prisma](../architecture/schema.draft.prisma)

## Context

The domain is relational (hierarchy, vendors, routes, requirements, quotes, tasks) with strong integrity needs, money in paise, soft delete and audit conventions, partitioned history tables, trigram search and materialized views. The team wants type-safe queries shared with the NestJS DTO layer and readable schema and migrations.

## Decision

Use **Prisma 5** with PostgreSQL 16 as the system of record.

- `schema.prisma` is the source of entity definitions; `prisma migrate` manages DDL; **hand-written raw SQL migrations** carry what Prisma cannot express (partitions, GIN/trigram, partial unique indexes, CHECKs, materialized views, grants) and a CI check asserts they exist.
- Prisma **client extensions** implement cross-cutting rules: UUID v7 ids, soft delete (`prisma-extension-soft-delete`), data-scope injection, audit capture, `created_by`.
- Analytics and heavy reads use `$queryRaw` through reviewed repositories against aggregate tables/MVs (read-only role `atol_ro`).
- Money is `BigInt` paise; no floats.

## Consequences

- Positive: end-to-end types, concise queries, generated client, good migration workflow; the draft schema (88 models) already validates.
- Positive: extensions give one place to enforce scope and audit instead of scattering checks.
- Negative: no native partitioning/MV modelling (documented raw-SQL list, CI guard); `BigInt` serialisation needs a global mapper; large `createMany` loops need chunking; Prisma upgrades need care with extensions.
- A shadow database is needed in dev/CI only.

## Alternatives considered

| Option | Why not |
|---|---|
| TypeORM | weaker typing, historically brittle migrations |
| Drizzle / Kysely | strong SQL control but less mature NestJS ecosystem and more hand-written mapping for 85+ entities |
| Raw SQL + query builder only | slower delivery, loses generated types, more audit/scope boilerplate |
