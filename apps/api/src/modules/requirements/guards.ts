import type { Prisma, ReasonType } from '@prisma/client';
import { AppException } from '../../common/exceptions/app.exception';
import type { PrismaService } from '../../common/prisma/prisma.service';

/** Optimistic concurrency (doc 03 section 1): the caller's `If-Match`/`version` must equal the stored version. */
export function checkVersion(current: number, provided?: number | null): void {
  if (provided !== undefined && provided !== null && provided !== current) {
    throw new AppException('VERSION_CONFLICT', { current, provided });
  }
}

/** Reads `If-Match: "3"` (quotes and W/ optional). */
export function parseIfMatch(header: string | undefined): number | undefined {
  if (!header) return undefined;
  const n = Number(header.replace(/^W\//, '').replace(/"/g, '').trim());
  return Number.isInteger(n) && n > 0 ? n : undefined;
}

/** Active reason code of one of the allowed types, else a field error on `field`. */
export async function requireReason(
  prisma: PrismaService | Prisma.TransactionClient,
  id: string | undefined | null,
  types: ReasonType[],
  field = 'reasonCodeId',
) {
  if (!id)
    throw new AppException('VALIDATION_FAILED', undefined, {
      errors: [{ field, code: 'REQUIRED' }],
    });
  const r = await prisma.reasonCode.findUnique({ where: { id } });
  if (!r) {
    throw new AppException('VALIDATION_FAILED', undefined, {
      errors: [{ field, code: 'REF_NOT_FOUND' }],
    });
  }
  if (!r.isActive) {
    throw new AppException('VALIDATION_FAILED', undefined, {
      errors: [{ field, code: 'REF_INACTIVE' }],
    });
  }
  if (!types.includes(r.type)) {
    throw new AppException('VALIDATION_FAILED', undefined, {
      errors: [{ field, code: 'REASON_TYPE_MISMATCH', params: { types: types.join(', ') } }],
    });
  }
  return r;
}

export const fieldError = (field: string, code: string, params?: Record<string, unknown>) =>
  new AppException('VALIDATION_FAILED', undefined, { errors: [{ field, code, params }] });
