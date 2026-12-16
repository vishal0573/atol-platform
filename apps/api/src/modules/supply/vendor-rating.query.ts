import { Prisma } from '@prisma/client';
import type { PrismaService } from '../../common/prisma/prisma.service';
import { RATING_WINDOW_DAYS, VendorRating, ratingOf } from './domain/vendor-rating';

interface Row {
  vendorId: string;
  sent: number;
  supplied: number;
}

/**
 * Ratings for a page of vendors in one query. "Sent" = distinct settled placements of the last 180 days the vendor was
 * a requirement recipient of; "supplied" = those where the vendor holds an allocation that is neither cancelled nor
 * backed out. Vendors without a rating (too few sent) are mapped to `null`.
 */
export async function vendorRatings(
  prisma: PrismaService,
  vendorIds: readonly string[],
  now: Date = new Date(),
): Promise<Map<string, VendorRating | null>> {
  const out = new Map<string, VendorRating | null>(vendorIds.map((id) => [id, null]));
  if (!vendorIds.length) return out;
  const since = new Date(now.getTime() - RATING_WINDOW_DAYS * 86_400_000);
  // Only settled requirements count: drafts and cancelled ones never do, and one still collecting quotes counts only
  // once this vendor has supplied for it (a pending requirement must not pull a vendor's stars down).
  const rows = await prisma.$queryRaw<Row[]>`
    WITH r AS (
      SELECT rr.vendor_id, rr.placement_id, p.status,
             EXISTS (
               SELECT 1 FROM placement_allocations pa
                WHERE pa.placement_id = rr.placement_id
                  AND pa.vendor_id = rr.vendor_id
                  AND pa.status NOT IN ('CANCELLED', 'BACKED_OUT')
             ) AS supplied
        FROM requirement_recipients rr
        JOIN placements p ON p.id = rr.placement_id
       WHERE rr.vendor_id IN (${Prisma.join(vendorIds.map((id) => Prisma.sql`${id}::uuid`))})
         AND rr.kind = 'VENDOR'
         AND rr.delivery_status <> 'SUPPRESSED'
         AND p.deleted_at IS NULL
         AND p.created_at >= ${since}
         AND p.status NOT IN ('DRAFT', 'CANCELLED')
    )
    SELECT vendor_id::text AS "vendorId",
           COUNT(DISTINCT placement_id) FILTER (
             WHERE supplied OR status IN ('PARTIALLY_PLACED', 'FULLY_PLACED', 'COMPLETED', 'FAILED')
           )::int AS sent,
           COUNT(DISTINCT placement_id) FILTER (WHERE supplied)::int AS supplied
      FROM r
     GROUP BY vendor_id`;
  for (const r of rows) out.set(r.vendorId, ratingOf(Number(r.sent), Number(r.supplied)));
  return out;
}
