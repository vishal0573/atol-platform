import { Injectable } from '@nestjs/common';
import { EmailAccount, Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { registerScopeRule, ScopeService } from '../../common/scope';

// A thread is in scope through its mailbox's branch, the owner's home branch, or when the user owns it (doc 06 section 3.2)
registerScopeRule('EmailThread', {
  branch: ['account.branchId', 'assignedTo.homeBranchId'],
  owner: 'assignedToId',
  vertical: 'assignedTo.verticalId',
});

/**
 * Who may see which mailbox and thread. Data scope comes from `ScopeService`; on top of it a restricted mailbox is only
 * visible to employees with a grant (US-M18-02 AC3: a mailbox the user cannot access never lists and never searches).
 */
@Injectable()
export class EmailAccess {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
  ) {}

  mailboxWhere(user: AuthUser): Prisma.EmailAccountWhereInput {
    return {
      OR: [
        { restricted: false },
        ...(user.employeeId ? [{ accessGrants: { some: { employeeId: user.employeeId } } }] : []),
      ],
    };
  }

  /** Mailboxes the user may open (without scope on the account itself: a shared mailbox is company-wide). */
  accounts(user: AuthUser) {
    return this.prisma.emailAccount.findMany({
      where: this.mailboxWhere(user),
      orderBy: { address: 'asc' },
    });
  }

  /** `where` AND the user's data scope AND mailbox visibility. */
  async threadWhere(
    user: AuthUser,
    where: Prisma.EmailThreadWhereInput = {},
  ): Promise<Prisma.EmailThreadWhereInput> {
    const scoped = await this.scope.scoped<Prisma.EmailThreadWhereInput>(
      user,
      'EmailThread',
      where,
    );
    return { AND: [scoped, { account: this.mailboxWhere(user) }] };
  }

  /** By-id thread inside the caller's scope; outside = 404 (never 403). */
  async requireThread(user: AuthUser, id: string) {
    const row = await this.prisma.emailThread.findFirst({
      where: await this.threadWhere(user, { id }),
      include: { account: true },
    });
    if (!row) throw new AppException('NOT_FOUND');
    return row;
  }

  async canSend(
    user: AuthUser,
    account: Pick<EmailAccount, 'id' | 'restricted'>,
  ): Promise<boolean> {
    if (!user.permissions.has('email.reply')) return false;
    if (!account.restricted) return true;
    if (!user.employeeId) return false;
    const g = await this.prisma.emailAccountAccess.findUnique({
      where: { accountId_employeeId: { accountId: account.id, employeeId: user.employeeId } },
    });
    return !!g?.canSend;
  }
}
