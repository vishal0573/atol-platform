import { BadRequestException, HttpException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { IsEnum, IsInt, IsNotEmpty, IsString, Max, validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { ERROR_CODES } from '@atol/shared';
import { AppException } from '../exceptions/app.exception';
import { flattenValidationErrors } from '../exceptions/validation-errors';
import {
  buildProblem,
  normalizeException,
  pickLang,
  problemType,
  Translator,
} from './all-exceptions.filter';
import en from '../../i18n/en/errors.json';
import hi from '../../i18n/hi/errors.json';

/** Translator over the real JSON files (same lookup as nestjs-i18n: dotted path + {arg} interpolation). */
const translator: Translator = {
  translate(key, { lang, args }) {
    const dict: unknown = lang === 'hi' ? hi : en;
    const value = key
      .replace(/^errors\./, '')
      .split('.')
      .reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], dict);
    if (typeof value !== 'string') return key;
    return value.replace(/\{(\w+)\}/g, (_, k: string) => String(args?.[k] ?? `{${k}}`));
  },
};

class Dto {
  @IsString() @IsNotEmpty() name: string;
  @IsInt() @Max(500) qty: number;
  @IsEnum(['A', 'B']) kind: string;
}

describe('AllExceptionsFilter mapping', () => {
  it('maps ValidationPipe errors to 422 VALIDATION_FAILED with REQUIRED/MAX/ENUM field codes and params', async () => {
    const errors = await validate(plainToInstance(Dto, { qty: 900, kind: 'Z' }));
    const exc = new AppException('VALIDATION_FAILED', undefined, {
      errors: flattenValidationErrors(errors),
    });
    const p = buildProblem(normalizeException(exc), 'en', translator, 'req-1');
    expect(p.status).toBe(422);
    expect(p.code).toBe('VALIDATION_FAILED');
    expect(p.requestId).toBe('req-1');
    expect(p.type).toBe(problemType('VALIDATION_FAILED'));
    const byField = Object.fromEntries((p.errors ?? []).map((e) => [e.field, e]));
    expect(byField['name']).toMatchObject({ code: 'REQUIRED', message: 'name is required' });
    expect(byField['qty']).toMatchObject({
      code: 'MAX',
      params: { max: 500 },
      message: 'qty must be at most 500',
    });
    expect(byField['kind']?.code).toBe('ENUM');
  });

  it('localises to Hindi', () => {
    const p = buildProblem(
      normalizeException(new AppException('NOT_FOUND')),
      'hi',
      translator,
      undefined,
    );
    expect(p.title).toBe('नहीं मिला');
  });

  it('Prisma P2002 -> 409 DUPLICATE with the unique field', () => {
    const e = new Prisma.PrismaClientKnownRequestError('x', {
      code: 'P2002',
      clientVersion: 't',
      meta: { target: ['email'] },
    });
    const n = normalizeException(e);
    expect(n.status).toBe(409);
    expect(n.code).toBe('DUPLICATE');
    expect(n.errors).toEqual([{ field: 'email', code: 'UNIQUE' }]);
  });

  it('Prisma P2025 -> 404 NOT_FOUND', () => {
    const e = new Prisma.PrismaClientKnownRequestError('x', { code: 'P2025', clientVersion: 't' });
    expect(normalizeException(e)).toMatchObject({ status: 404, code: 'NOT_FOUND' });
  });

  it('unknown errors -> 500 INTERNAL_ERROR without leaking internals', () => {
    const n = normalizeException(new Error('connection string postgres://user:secret@host'));
    expect(n).toMatchObject({ status: 500, code: 'INTERNAL_ERROR' });
    const p = buildProblem({ status: n.status, code: n.code }, 'en', translator, 'r');
    expect(JSON.stringify(p)).not.toContain('secret');
  });

  it('maps Nest HttpExceptions and body-parser errors', () => {
    expect(normalizeException(new NotFoundException()).code).toBe('NOT_FOUND');
    expect(normalizeException(new HttpException('x', 429)).code).toBe('RATE_LIMITED');
    expect(normalizeException(new BadRequestException()).code).toBe('INVALID_QUERY');
    const parse = Object.assign(new SyntaxError('bad'), {
      type: 'entity.parse.failed',
      status: 400,
    });
    expect(normalizeException(parse).code).toBe('MALFORMED_JSON');
  });

  it('exposes business params at top level (additive), never on 5xx', () => {
    const p = buildProblem(
      normalizeException(new AppException('LEVEL_IN_USE', { count: 4, rank: 5 })),
      'en',
      translator,
      'r',
    );
    expect(p.params).toEqual({ count: 4, rank: 5 });
    const dup = buildProblem(
      normalizeException(new AppException('SIMILAR_EXISTS', { existing: '32 ft SXL', id: 'x' })),
      'en',
      translator,
      'r',
    );
    expect(dup.params).toEqual({ existing: '32 ft SXL', id: 'x' });
    expect(
      buildProblem(normalizeException(new AppException('NOT_FOUND')), 'en', translator, 'r'),
    ).not.toHaveProperty('params');
    const boom = buildProblem(
      { status: 500, code: 'INTERNAL_ERROR', params: { secret: 'x' } },
      'en',
      translator,
      'r',
    );
    expect(boom).not.toHaveProperty('params');
  });

  it('AppException status follows ERROR_CODES', () => {
    expect(new AppException('ACCOUNT_LOCKED').status).toBe(ERROR_CODES.ACCOUNT_LOCKED);
  });

  it('picks the language from Accept-Language', () => {
    expect(pickLang('hi-IN,hi;q=0.9,en;q=0.8')).toBe('hi');
    expect(pickLang('en-US,en;q=0.9')).toBe('en');
    expect(pickLang('fr')).toBe('en');
    expect(pickLang(undefined)).toBe('en');
  });
});

describe('error i18n completeness', () => {
  const fieldCodes = [
    'REQUIRED',
    'MIN',
    'MAX',
    'MIN_LENGTH',
    'MAX_LENGTH',
    'PATTERN',
    'ENUM',
    'UNIQUE',
    'INVALID_FORMAT',
    'UNKNOWN_FIELD',
  ];
  for (const [lang, dict] of [
    ['en', en],
    ['hi', hi],
  ] as const) {
    it(`${lang}: has a title for every ERROR_CODES entry and every field code`, () => {
      const d = dict as Record<string, any>;
      for (const code of Object.keys(ERROR_CODES)) expect(typeof d[code]).toBe('string');
      for (const code of fieldCodes) expect(typeof d['fields'][code]).toBe('string');
    });
  }
});
