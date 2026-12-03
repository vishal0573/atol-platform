import { CallHandler, ExecutionContext, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { Prisma } from '@prisma/client';
import { lastValueFrom, of, throwError } from 'rxjs';
import { IDEMPOTENCY_REQUIRED_KEY } from './idempotency.decorators';
import { IdempotencyInterceptor, requestHash } from './idempotency.interceptor';

const KEY = 'b9d7f9a0-5c1f-4d5c-9b6e-2f0c6d5a1e11';

function makeCtx(opts: { method?: string; body?: unknown; key?: string; required?: boolean }) {
  const headers: Record<string, string> = opts.key ? { 'idempotency-key': opts.key } : {};
  const res = { setHeader: jest.fn(), status: jest.fn() };
  const req = {
    method: opts.method ?? 'POST',
    originalUrl: '/api/v1/x',
    headers,
    body: opts.body ?? {},
    user: { id: 'u1' },
  };
  const handler = function h() {};
  Reflect.defineMetadata(METHOD_METADATA, RequestMethod.POST, handler);
  const ctx = {
    getType: () => 'http',
    getHandler: () => handler,
    getClass: () => class C {},
    switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }),
  } as unknown as ExecutionContext;
  const reflector = new Reflector();
  jest
    .spyOn(reflector, 'getAllAndOverride')
    .mockImplementation((k) => (k === IDEMPOTENCY_REQUIRED_KEY ? !!opts.required : false));
  return { ctx, res, reflector };
}

const p2002 = () =>
  new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' });

describe('IdempotencyInterceptor', () => {
  let prisma: {
    idempotencyKey: {
      create: jest.Mock;
      update: jest.Mock;
      findUnique: jest.Mock;
      deleteMany: jest.Mock;
    };
  };
  beforeEach(() => {
    prisma = {
      idempotencyKey: {
        create: jest.fn().mockResolvedValue({ id: 'row1' }),
        update: jest.fn().mockResolvedValue({}),
        findUnique: jest.fn(),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
  });
  const run = (c: ReturnType<typeof makeCtx>, next: CallHandler) =>
    lastValueFrom(new IdempotencyInterceptor(c.reflector, prisma as never).intercept(c.ctx, next));

  it('requestHash is stable across key order and sensitive to method, path and body', () => {
    expect(requestHash('POST', '/a', { a: 1, b: 2 })).toBe(
      requestHash('post', '/a', { b: 2, a: 1 }),
    );
    expect(requestHash('POST', '/a', { a: 1 })).not.toBe(requestHash('POST', '/a', { a: 2 }));
    expect(requestHash('POST', '/a', {})).not.toBe(requestHash('POST', '/b', {}));
  });

  it('missing key: 400 when required, pass-through otherwise', async () => {
    expect(() =>
      new IdempotencyInterceptor(makeCtx({ required: true }).reflector, prisma as never).intercept(
        makeCtx({ required: true }).ctx,
        { handle: () => of(1) },
      ),
    ).toThrow(expect.objectContaining({ code: 'IDEMPOTENCY_KEY_REQUIRED' }));
    await expect(run(makeCtx({}), { handle: () => of('x') })).resolves.toBe('x');
    expect(prisma.idempotencyKey.create).not.toHaveBeenCalled();
  });

  it('GET is never intercepted', async () => {
    await run(makeCtx({ method: 'GET', key: KEY }), { handle: () => of('x') });
    expect(prisma.idempotencyKey.create).not.toHaveBeenCalled();
  });

  it('first call runs the handler and stores the response', async () => {
    const next = { handle: jest.fn(() => of({ id: 1 })) };
    await expect(run(makeCtx({ key: KEY, body: { a: 1 } }), next)).resolves.toEqual({ id: 1 });
    expect(next.handle).toHaveBeenCalledTimes(1);
    expect(prisma.idempotencyKey.update).toHaveBeenCalledWith({
      where: { id: 'row1' },
      data: { responseStatus: 201, responseBody: { id: 1 } },
    });
  });

  it('same key + same body replays the stored response with Idempotent-Replay', async () => {
    const c = makeCtx({ key: KEY, body: { a: 1 } });
    prisma.idempotencyKey.create.mockRejectedValue(p2002());
    prisma.idempotencyKey.findUnique.mockResolvedValue({
      id: 'row1',
      requestHash: requestHash('POST', '/api/v1/x', { a: 1 }),
      responseStatus: 201,
      responseBody: { id: 1 },
      expiresAt: new Date(Date.now() + 60_000),
    });
    const next = { handle: jest.fn() };
    await expect(run(c, next)).resolves.toEqual({ id: 1 });
    expect(next.handle).not.toHaveBeenCalled();
    expect(c.res.setHeader).toHaveBeenCalledWith('Idempotent-Replay', 'true');
    expect(c.res.status).toHaveBeenCalledWith(201);
  });

  it('same key + different body -> 422 IDEMPOTENCY_KEY_REUSED', async () => {
    prisma.idempotencyKey.create.mockRejectedValue(p2002());
    prisma.idempotencyKey.findUnique.mockResolvedValue({
      id: 'row1',
      requestHash: 'other',
      responseStatus: 201,
      responseBody: {},
      expiresAt: new Date(Date.now() + 60_000),
    });
    await expect(
      run(makeCtx({ key: KEY, body: { a: 2 } }), { handle: () => of(1) }),
    ).rejects.toMatchObject({
      code: 'IDEMPOTENCY_KEY_REUSED',
      status: 422,
    });
  });

  it('same key while the first call runs -> 409 with Retry-After', async () => {
    prisma.idempotencyKey.create.mockRejectedValue(p2002());
    prisma.idempotencyKey.findUnique.mockResolvedValue({
      id: 'row1',
      requestHash: requestHash('POST', '/api/v1/x', {}),
      responseStatus: null,
      responseBody: null,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
    });
    await expect(run(makeCtx({ key: KEY }), { handle: () => of(1) })).rejects.toMatchObject({
      code: 'IDEMPOTENCY_IN_PROGRESS',
      status: 409,
      options: { headers: { 'Retry-After': '1' } },
    });
  });

  it('an expired key is replaced and the handler runs again', async () => {
    prisma.idempotencyKey.create
      .mockRejectedValueOnce(p2002())
      .mockResolvedValueOnce({ id: 'row2' });
    prisma.idempotencyKey.findUnique.mockResolvedValue({
      id: 'row1',
      requestHash: 'x',
      responseStatus: 201,
      responseBody: {},
      expiresAt: new Date(Date.now() - 1),
    });
    await expect(run(makeCtx({ key: KEY }), { handle: () => of('fresh') })).resolves.toBe('fresh');
    expect(prisma.idempotencyKey.deleteMany).toHaveBeenCalled();
  });

  it('a first call that never finished (crash) stops blocking after two minutes', async () => {
    prisma.idempotencyKey.create
      .mockRejectedValueOnce(p2002())
      .mockResolvedValueOnce({ id: 'row2' });
    prisma.idempotencyKey.findUnique.mockResolvedValue({
      id: 'row1',
      requestHash: requestHash('POST', '/api/v1/x', {}),
      responseStatus: null,
      responseBody: null,
      createdAt: new Date(Date.now() - 3 * 60_000),
      expiresAt: new Date(Date.now() + 60_000),
    });
    await expect(run(makeCtx({ key: KEY }), { handle: () => of('again') })).resolves.toBe('again');
  });

  it('a failing handler releases the key so the client can retry', async () => {
    const boom = new Error('boom');
    await expect(run(makeCtx({ key: KEY }), { handle: () => throwError(() => boom) })).rejects.toBe(
      boom,
    );
    expect(prisma.idempotencyKey.deleteMany).toHaveBeenCalledWith({ where: { id: 'row1' } });
  });

  it('rejects a malformed key', () => {
    expect(() =>
      new IdempotencyInterceptor(makeCtx({}).reflector, prisma as never).intercept(
        makeCtx({ key: 'short' }).ctx,
        {
          handle: () => of(1),
        },
      ),
    ).toThrow(expect.objectContaining({ code: 'INVALID_QUERY' }));
  });
});
