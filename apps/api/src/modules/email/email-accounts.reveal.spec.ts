import { AppException } from '../../common/exceptions/app.exception';
import type { AuthUser } from '../../common/auth-user';
import { EmailAccountsService } from './email-accounts.service';

const user = { id: 'u1' } as AuthUser;

function make(account: Record<string, unknown> | null, reauth: () => Promise<void>) {
  const audit = { record: jest.fn().mockResolvedValue(undefined) };
  const secrets = { decrypt: jest.fn().mockReturnValue('mailbox-pass-123') };
  const prisma = { emailAccount: { findUnique: jest.fn().mockResolvedValue(account) } };
  const auth = { reauthenticate: jest.fn(reauth) };
  const svc = new EmailAccountsService(
    prisma as never,
    undefined as never,
    undefined as never,
    secrets as never,
    auth as never,
    undefined as never,
    undefined as never,
    audit as never,
    undefined as never,
    undefined as never,
  );
  return { svc, audit, auth, secrets };
}

describe('EmailAccountsService.revealSecret', () => {
  const imap = {
    id: 'a1',
    address: 'x@atol.local',
    provider: 'IMAP_SMTP',
    passwordEnc: 'k1:e:n:c',
  };

  it('returns the secret after a good password and audits without the secret', async () => {
    const { svc, audit, auth } = make(imap, async () => undefined);
    await expect(svc.revealSecret('a1', 'right', user)).resolves.toEqual({
      secret: 'mailbox-pass-123',
    });
    expect(auth.reauthenticate).toHaveBeenCalledWith('u1', 'right');
    expect(audit.record).toHaveBeenCalledTimes(1);
    const entry = audit.record.mock.calls[0]![0];
    expect(entry).toMatchObject({
      action: 'READ_CONFIDENTIAL',
      entity: 'EmailAccount',
      entityId: 'a1',
      reason: 'REVEAL_SECRET',
    });
    expect(JSON.stringify(entry)).not.toContain('mailbox-pass-123');
    expect(JSON.stringify(entry)).not.toContain('right');
  });

  it('refuses a wrong password: no secret decrypted, no audit', async () => {
    const { svc, audit, secrets } = make(imap, async () => {
      throw new AppException('REAUTH_FAILED');
    });
    await expect(svc.revealSecret('a1', 'bad', user)).rejects.toMatchObject({
      code: 'REAUTH_FAILED',
    });
    expect(secrets.decrypt).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('refuses OAuth (Zoho) mailboxes before asking for the password', async () => {
    const { svc, auth } = make(
      { id: 'a2', address: 'z@atol.local', provider: 'ZOHO_API', passwordEnc: null },
      async () => undefined,
    );
    await expect(svc.revealSecret('a2', 'x', user)).rejects.toMatchObject({
      code: 'SECRET_NOT_REVEALABLE',
    });
    expect(auth.reauthenticate).not.toHaveBeenCalled();
  });

  it('404 for an unknown mailbox', async () => {
    const { svc } = make(null, async () => undefined);
    await expect(svc.revealSecret('nope', 'x', user)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
