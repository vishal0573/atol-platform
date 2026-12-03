import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { AuthUser } from '../../common/auth-user';
import { RealtimeAuthService } from './realtime-auth.service';

const SECRET = 'x'.repeat(40);
const principal = { id: 'u1', deviceId: 'dev-row-1' } as AuthUser;

function setup(
  over: {
    revoked?: boolean;
    principal?: AuthUser | null;
    device?: { deviceId: string } | null;
  } = {},
) {
  const jwt = new JwtService({ secret: SECRET, signOptions: { algorithm: 'HS256' } });
  const access = {
    isDeviceRevoked: jest.fn().mockResolvedValue(over.revoked ?? false),
    getPrincipal: jest
      .fn()
      .mockResolvedValue(over.principal === undefined ? principal : over.principal),
  };
  const prisma = {
    device: { findFirst: jest.fn().mockResolvedValue(over.device ?? { deviceId: 'phone-1' }) },
  };
  const config = {
    get: (k: string) => (k === 'JWT_SECRET' ? SECRET : undefined),
  } as unknown as ConfigService<never, true>;
  const svc = new RealtimeAuthService(jwt, access as never, prisma as never, config as never);
  return { svc, jwt, access, prisma };
}

describe('RealtimeAuthService (socket handshake)', () => {
  it('accepts a valid access token and returns the principal', async () => {
    const { svc, jwt, access } = setup();
    const token = await jwt.signAsync(
      { sub: 'u1', did: 'dev-row-1', typ: 'STAFF' },
      { expiresIn: 60 },
    );
    await expect(svc.authenticate({ auth: { token } })).resolves.toBe(principal);
    expect(access.getPrincipal).toHaveBeenCalledWith('u1', 'dev-row-1');
  });

  it.each([[undefined], [{}], [{ token: '' }], [{ token: 42 }], [{ token: 'garbage' }]])(
    'rejects missing or malformed token %j',
    async (auth) => {
      await expect(setup().svc.authenticate({ auth: auth as never })).rejects.toMatchObject({
        code: 'UNAUTHENTICATED',
      });
    },
  );

  it('rejects a token signed with another secret', async () => {
    const other = new JwtService({ secret: 'y'.repeat(40) });
    const token = await other.signAsync({ sub: 'u1', did: 'd' });
    await expect(setup().svc.authenticate({ auth: { token } })).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    });
  });

  it('rejects an expired token with TOKEN_EXPIRED so the client refreshes and reconnects', async () => {
    const { svc, jwt } = setup();
    const token = await jwt.signAsync({ sub: 'u1', did: 'd' }, { expiresIn: -10 });
    await expect(svc.authenticate({ auth: { token } })).rejects.toMatchObject({
      code: 'TOKEN_EXPIRED',
    });
  });

  it('rejects a token without sub/did', async () => {
    const { svc, jwt } = setup();
    const token = await jwt.signAsync({ sub: 'u1' });
    await expect(svc.authenticate({ auth: { token } })).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    });
  });

  it('rejects a revoked device and an inactive user', async () => {
    const t = setup({ revoked: true });
    const token = await t.jwt.signAsync({ sub: 'u1', did: 'd' });
    await expect(t.svc.authenticate({ auth: { token } })).rejects.toMatchObject({
      code: 'DEVICE_REVOKED',
    });
    const u = setup({ principal: null });
    await expect(
      u.svc.authenticate({ auth: { token: await u.jwt.signAsync({ sub: 'u1', did: 'd' }) } }),
    ).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    });
  });

  it('checks the claimed deviceId against the device row when provided', async () => {
    const { svc, jwt } = setup();
    const token = await jwt.signAsync({ sub: 'u1', did: 'dev-row-1' });
    await expect(svc.authenticate({ auth: { token, deviceId: 'phone-1' } })).resolves.toBe(
      principal,
    );
    await expect(
      svc.authenticate({ auth: { token, deviceId: 'someone-elses' } }),
    ).rejects.toMatchObject({
      code: 'DEVICE_REVOKED',
    });
  });
});
