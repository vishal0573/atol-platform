import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { Page, toPage, toSkipTake } from '../../common/dto/pagination.dto';
import { parseSort } from '../../common/dto/sort';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { cleanText } from '../../common/validation/indian-formats';
import { aliasKey, cleanAliases } from './domain/aliases';
import { ListOptionsService } from './list-options.service';
import { CreateLocationDto, LocationListQueryDto, UpdateLocationDto } from './dto/masters.dto';

/** Similarity above which a new spelling is offered the nearest existing location instead (US-M02-09). */
const SIMILAR_THRESHOLD = 0.55;

interface SearchHit {
  id: string;
  score: number;
}

@Injectable()
export class LocationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly options: ListOptionsService,
  ) {}

  // ------------------------------------------------------------------ search (pg_trgm over name + aliases)
  /**
   * Typo-tolerant search over the name and the aliases (ATOL-212, M22-04). Alias hits return the canonical
   * location with `matchedAlias`. Backed by the GIN trigram indexes from migration masters_search_indexes.
   */
  async search(q: LocationListQueryDto): Promise<Page<unknown>> {
    const term = cleanText(q.q ?? '').toLowerCase();
    if (!term) return this.plainList(q);

    const filters: Prisma.Sql[] = [];
    if (q.isActive !== undefined) filters.push(Prisma.sql`AND is_active = ${q.isActive}`);
    if (q.state) filters.push(Prisma.sql`AND lower(state) = ${q.state.toLowerCase()}`);
    const extra = filters.length ? Prisma.join(filters, ' ') : Prisma.empty;
    const digits = /^\d{3,6}$/.test(term);

    const match = digits
      ? Prisma.sql`pin LIKE ${term + '%'}`
      : Prisma.sql`(lower(name) % ${term} OR ${term} <% lower(name) OR ${term} <% lower(atol_alias_text(aliases))
          OR lower(name) LIKE ${term + '%'} OR lower(atol_alias_text(aliases)) LIKE ${'%' + term + '%'})`;
    const score = digits
      ? Prisma.sql`1.0`
      : Prisma.sql`GREATEST(
          similarity(lower(name), ${term}),
          word_similarity(${term}, lower(name)),
          word_similarity(${term}, lower(atol_alias_text(aliases))),
          CASE WHEN lower(name) LIKE ${term + '%'} THEN 1.0 ELSE 0 END
        )`;

    const { skip, take } = toSkipTake(q);
    const [hits, total] = await Promise.all([
      this.prisma.$queryRaw<SearchHit[]>`
        SELECT id::text AS id, ${score}::float8 AS score
        FROM locations
        WHERE ${match} ${extra}
        ORDER BY score DESC, name ASC
        LIMIT ${take} OFFSET ${skip}`,
      this.prisma.$queryRaw<{ n: bigint }[]>`
        SELECT count(*) AS n FROM locations WHERE ${match} ${extra}`,
    ]);
    const rows = await this.prisma.location.findMany({
      where: { id: { in: hits.map((h) => h.id) } },
    });
    const byId = new Map(rows.map((r) => [r.id, r]));
    const data = hits
      .map((h) => {
        const loc = byId.get(h.id);
        if (!loc) return null;
        const matchedAlias =
          loc.aliases.find((a) => aliasKey(a).includes(term) || term.includes(aliasKey(a))) ??
          (aliasKey(loc.name).includes(term) ? null : this.closestAlias(loc.aliases, term));
        return { ...loc, score: Number(h.score.toFixed(3)), matchedAlias };
      })
      .filter((x): x is NonNullable<typeof x> => !!x);
    return toPage(data, Number(total[0]?.n ?? 0), q);
  }

  /** The alias that shares most characters with the term (cosmetic: tells the UI which spelling matched). */
  private closestAlias(aliases: string[], term: string): string | null {
    const grams = (s: string) =>
      new Set(Array.from({ length: Math.max(s.length - 1, 0) }, (_, i) => s.slice(i, i + 2)));
    const t = grams(term);
    let best: string | null = null;
    let bestN = 0;
    for (const a of aliases) {
      const n = [...grams(aliasKey(a))].filter((g) => t.has(g)).length;
      if (n > bestN) {
        best = a;
        bestN = n;
      }
    }
    return best;
  }

  private async plainList(q: LocationListQueryDto): Promise<Page<unknown>> {
    const where: Prisma.LocationWhereInput = {
      ...(q.isActive === undefined ? {} : { isActive: q.isActive }),
      ...(q.state ? { state: { equals: q.state, mode: 'insensitive' } } : {}),
    };
    const orderBy = parseSort(q.sort, ['name', 'state', 'createdAt'], [{ name: 'asc' }]);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.location.findMany({ where, orderBy, ...toSkipTake(q) }),
      this.prisma.location.count({ where }),
    ]);
    return toPage(rows, total, q);
  }

  async get(id: string) {
    const loc = await this.prisma.location.findUnique({ where: { id } });
    if (!loc) throw new AppException('NOT_FOUND');
    return loc;
  }

  // ------------------------------------------------------------------ rules
  /** Aliases are unique across ALL locations and may not equal another location's name (M22 s4). */
  async assertAliasesFree(aliases: string[], exceptId?: string, alsoNames = true): Promise<void> {
    if (!aliases.length) return;
    const keys = aliases.map(aliasKey);
    const ownedByAlias = await this.prisma.$queryRaw<{ id: string; name: string; alias: string }[]>`
      SELECT l.id::text AS id, l.name, a AS alias
      FROM locations l, unnest(l.aliases) AS a
      WHERE lower(btrim(a)) = ANY(${keys}::text[])
        AND (${exceptId ?? null}::uuid IS NULL OR l.id <> ${exceptId ?? null}::uuid)
      LIMIT 1`;
    const ownedByName =
      ownedByAlias.length || !alsoNames
        ? []
        : await this.prisma.$queryRaw<{ id: string; name: string; alias: string }[]>`
          SELECT l.id::text AS id, l.name, l.name AS alias
          FROM locations l
          WHERE lower(btrim(l.name)) = ANY(${keys}::text[])
            AND (${exceptId ?? null}::uuid IS NULL OR l.id <> ${exceptId ?? null}::uuid)
          LIMIT 1`;
    const hit = ownedByAlias[0] ?? ownedByName[0];
    if (hit) {
      const idx = keys.indexOf(aliasKey(hit.alias));
      throw new AppException(
        'ALIAS_TAKEN',
        { alias: aliases[idx] ?? hit.alias, location: hit.name, locationId: hit.id },
        {
          errors: [
            {
              field: `aliases[${Math.max(idx, 0)}]`,
              code: 'UNIQUE',
              params: { location: hit.name },
            },
          ],
        },
      );
    }
  }

  /** Nearest existing locations to a new spelling (excluding an identical name, which is a different state). */
  async similarTo(
    name: string,
    exceptId?: string,
  ): Promise<{ id: string; name: string; state: string; score: number }[]> {
    const term = name.toLowerCase();
    return this.prisma.$queryRaw`
      SELECT id::text AS id, name, state,
             GREATEST(similarity(lower(name), ${term}), word_similarity(${term}, lower(atol_alias_text(aliases))))::float8 AS score
      FROM locations
      WHERE is_active
        AND lower(name) <> ${term}
        AND (${exceptId ?? null}::uuid IS NULL OR id <> ${exceptId ?? null}::uuid)
        AND (lower(name) % ${term} OR ${term} <% lower(atol_alias_text(aliases)))
        AND GREATEST(similarity(lower(name), ${term}), word_similarity(${term}, lower(atol_alias_text(aliases)))) >= ${SIMILAR_THRESHOLD}
      ORDER BY score DESC
      LIMIT 3`;
  }

  /** Suggest the closest names for a list of unknown spellings (used by the import error file). */
  async suggest(names: string[]): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    for (const n of [...new Set(names)].slice(0, 200)) {
      const [hit] = await this.similarTo(n);
      if (hit) out.set(n, `${hit.name} (${hit.state})`);
    }
    return out;
  }

  // ------------------------------------------------------------------ writes
  async create(dto: CreateLocationDto, user: AuthUser) {
    const name = cleanText(dto.name);
    const state = await this.options.resolveStateName(dto.state);
    const exact = await this.prisma.location.findFirst({
      where: {
        name: { equals: name, mode: 'insensitive' },
        state: { equals: state, mode: 'insensitive' },
      },
    });
    if (exact)
      throw new AppException(
        'DUPLICATE',
        { existing: `${exact.name} (${exact.state})`, id: exact.id },
        {
          errors: [{ field: 'name', code: 'UNIQUE' }],
        },
      );

    const { aliases } = cleanAliases(name, dto.aliases ?? []);
    await this.assertAliasesFree([name], undefined, false); // the new name must not already be an alias
    await this.assertAliasesFree(aliases);
    if (!dto.confirmSimilar) {
      const [near] = await this.similarTo(name);
      if (near)
        throw new AppException('SIMILAR_EXISTS', {
          existing: `${near.name} (${near.state})`,
          id: near.id,
        });
    }
    return this.prisma.audited.location.create({
      data: {
        name,
        state,
        district: dto.district,
        pin: dto.pin,
        lat: dto.lat,
        lng: dto.lng,
        aliases,
        createdBy: user.id,
      },
    });
  }

  async update(id: string, dto: UpdateLocationDto) {
    const current = await this.get(id);
    const name = dto.name ? cleanText(dto.name) : current.name;
    const state = dto.state
      ? await this.options.resolveStateName(dto.state, 'state', current.state)
      : current.state;
    if (
      (dto.name || dto.state) &&
      (aliasKey(name) !== aliasKey(current.name) || state !== current.state)
    ) {
      const exact = await this.prisma.location.findFirst({
        where: {
          id: { not: id },
          name: { equals: name, mode: 'insensitive' },
          state: { equals: state, mode: 'insensitive' },
        },
      });
      if (exact)
        throw new AppException(
          'DUPLICATE',
          { existing: `${exact.name} (${exact.state})`, id: exact.id },
          { errors: [{ field: 'name', code: 'UNIQUE' }] },
        );
    }
    let aliases: string[] | undefined;
    if (dto.aliases || dto.name) {
      aliases = cleanAliases(name, dto.aliases ?? current.aliases).aliases;
      if (aliasKey(name) !== aliasKey(current.name))
        await this.assertAliasesFree([name], id, false);
      await this.assertAliasesFree(aliases, id);
    }
    if (dto.isActive === false && current.isActive) await this.assertUnused(id);
    return this.prisma.audited.location.update({
      where: { id },
      data: {
        name,
        state,
        district: dto.district,
        pin: dto.pin,
        lat: dto.lat,
        lng: dto.lng,
        isActive: dto.isActive,
        ...(aliases ? { aliases } : {}),
      },
    });
  }

  /** A location used by routes, branches, coverage or clients cannot be deactivated until they move (US-M02-01). */
  private async assertUnused(id: string): Promise<void> {
    const [routes, branches, coverage, clients] = await Promise.all([
      this.prisma.route.count({
        where: { isActive: true, OR: [{ originId: id }, { destinationId: id }] },
      }),
      this.prisma.branch.count({ where: { isActive: true, locationId: id } }),
      this.prisma.branchCoverage.count({ where: { locationId: id } }),
      this.prisma.client.count({ where: { isActive: true, cityId: id } }),
    ]);
    const total = routes + branches + coverage + clients;
    if (total)
      throw new AppException('DEPENDENCIES_EXIST', {
        entity: 'routes, branches, coverage or clients',
        count: total,
      });
  }
}
