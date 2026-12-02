# ADR-004: One Flutter project with three flavors (partner, team, management)

- Status: Accepted
- Date: 2026-12-03
- Related: [11-mobile-architecture](../architecture/11-mobile-architecture.md)

## Context

Three mobile audiences with different features, branding and store listings: brokers/owners (low literacy, OTP, quote in one screen), operations/marketing staff (tasks, assisted quotes, inbox), and management (KPIs, approvals, escalations). All need Android and iOS, English and Hindi, offline-capable quoting/acknowledgement, and the same API, auth and design system.

## Decision

Build **one Flutter project** (`apps/mobile`) with **three flavors** and entry points (`main_partner.dart`, `main_team.dart`, `main_management.dart`), shipping three store apps (`com.atol.partner`, `com.atol.team`, `com.atol.management`). Architecture: feature-first clean architecture (presentation / application / domain / data), Riverpod state, go_router, Dio, **drift** SQLite for cache and outbox, generated l10n (EN/HI), `flutter_flavorizr` for flavor scaffolding. A lint prevents flavor-specific features from importing each other.

Deviation noted: the earlier technical document listed Isar for local storage; **drift is chosen instead** because Isar's upstream is no longer actively maintained, while drift is mature, typed, migratable and encryptable (SQLCipher).

## Consequences

- Positive: shared core (auth, outbox, theme, l10n, widgets) built once; flavor bundles stay small; separate store listings and permissions per audience; one CI pipeline with a matrix.
- Negative: three store submissions per release; flavor config (Firebase, signing, icons) adds setup; contract changes affect all flavors (mitigated by an OpenAPI contract test).
- The Partner app can also be distributed as a signed APK for brokers without Play Store access.

## Alternatives considered

| Option | Why not |
|---|---|
| Single app with role-based screens | brokers would receive staff/management code and permissions; store listings and branding mix; larger attack surface |
| Three separate codebases | triple maintenance of shared logic |
| React Native / PWA | team standard is Flutter (decided); a PWA lacks reliable push/offline for partners on basic phones |
