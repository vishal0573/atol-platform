import type { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';

/**
 * An import batch belongs to its uploader (doc 03 section 4.1: `import.run` is "S (branch)" for a Branch Manager).
 * Company-scope users (administrators) see every batch; everyone else sees their own, and those of uploaders whose
 * home branch is inside their data scope. Anything else is a 404 (ATOL-641: the batch preview carries uploaded rows).
 */
export async function assertImportBatchVisible(
  prisma: PrismaService,
  user: AuthUser,
  uploadedById: string,
): Promise<void> {
  if (user.type !== 'STAFF') throw new AppException('NOT_FOUND');
  if (user.scope.company || uploadedById === user.id) return;
  const branchIds = user.scope.branchIds;
  if (branchIds.length) {
    const n = await prisma.user.count({
      where: { id: uploadedById, employee: { homeBranchId: { in: branchIds } } },
    });
    if (n > 0) return;
  }
  throw new AppException('NOT_FOUND');
}

/** List filter with the same rule as `assertImportBatchVisible`. */
export function importBatchScope(user: AuthUser): Prisma.ImportBatchWhereInput {
  if (user.type !== 'STAFF') return { id: { in: [] } };
  if (user.scope.company) return {};
  return {
    uploadedBy: {
      OR: [{ id: user.id }, { employee: { homeBranchId: { in: user.scope.branchIds } } }],
    },
  };
}
