import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PERMISSIONS } from '@atol/shared';
import {
  DOC_DASH_BUT_GRANTED,
  DOC_SPECIAL_CELLS,
  GRANT_REVOKES,
  ROLE_GRANTS,
  SYSTEM_ROLE_CODES,
  type SystemRoleCode,
} from '../../../prisma/seed/role-grants';

/** Column header in doc 03 section 4 -> system role code. */
const COLUMN_ROLE: Record<string, SystemRoleCode> = {
  MD: 'MD',
  DIR: 'DIRECTOR',
  CMO: 'CMO',
  CFO: 'CFO',
  VP: 'VP',
  GM: 'GM',
  ZH: 'ZONAL_HEAD',
  RM: 'RM',
  BM: 'BRANCH_MANAGER',
  OPS: 'OPS_EXEC',
  MKT: 'MKT_EXEC',
  FIN: 'FIN_EXEC',
  ADM: 'ADMIN',
  VND: 'VENDOR',
};

type Kind = 'YES' | 'NO' | 'APPROVAL' | 'OWN' | 'CONFIG';
const kindOf = (cell: string): Kind => {
  if (cell === '-') return 'NO';
  if (/^A\b/.test(cell)) return 'APPROVAL';
  if (/^S\b/.test(cell)) return 'OWN';
  if (/^Config\b/.test(cell)) return 'CONFIG';
  return 'YES'; // Y, Y (scope), R
};

interface Cell {
  code: string;
  role: SystemRoleCode;
  text: string;
  kind: Kind;
}

function parseDoc03(): Cell[] {
  const file = resolve(__dirname, '../../../../../docs/product/03-roles-permissions.md');
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  const cells: Cell[] = [];
  let columns: string[] | null = null;
  for (const line of lines) {
    if (!line.startsWith('|')) continue;
    const cols = line
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim());
    if (cols[0]?.startsWith('Module / action')) {
      columns = cols.slice(1);
      continue;
    }
    const code = /\(`([a-z_]+\.[a-z_]+)`/.exec(cols[0] ?? '')?.[1];
    if (!columns || !code) continue;
    // a wrong column count would silently shift every role: fail loudly instead
    expect({ code, cells: cols.length - 1 }).toEqual({ code, cells: columns.length });
    columns.forEach((header, i) => {
      const role = COLUMN_ROLE[header];
      if (!role) throw new Error(`Unknown column ${header} in doc 03`);
      const text = cols[i + 1] ?? '';
      cells.push({ code, role, text, kind: kindOf(text) });
    });
  }
  return cells;
}

describe('seeded role grants match doc 03 (docs/process/13-permission-reconciliation.md)', () => {
  const cells = parseDoc03();
  const has = (role: SystemRoleCode, code: string) => ROLE_GRANTS[role].includes(code);

  it('parses every permission row of the matrix with 14 role columns', () => {
    expect(cells.length).toBe(new Set(cells.map((c) => c.code)).size * 14);
    // every catalogue code appears in the matrix, and every matrix code is in the catalogue
    const docCodes = new Set(cells.map((c) => c.code));
    expect([...docCodes].filter((c) => !(PERMISSIONS as readonly string[]).includes(c))).toEqual(
      [],
    );
    expect(PERMISSIONS.filter((c) => !docCodes.has(c))).toEqual([]);
  });

  it('defines every system role and only known permission codes', () => {
    expect(Object.keys(ROLE_GRANTS).sort()).toEqual([...SYSTEM_ROLE_CODES].sort());
    for (const role of SYSTEM_ROLE_CODES) {
      const unknown = ROLE_GRANTS[role].filter(
        (c) => !(PERMISSIONS as readonly string[]).includes(c),
      );
      expect({ role, unknown }).toEqual({ role, unknown: [] });
      expect(new Set(ROLE_GRANTS[role]).size).toBe(ROLE_GRANTS[role].length);
    }
  });

  it('the partner role holds no permission codes (guarded by ownership)', () => {
    expect(ROLE_GRANTS.VENDOR).toEqual([]);
  });

  it('every Y / R cell is granted', () => {
    const missing = cells
      .filter((c) => c.role !== 'VENDOR' && c.kind === 'YES' && !has(c.role, c.code))
      .map((c) => `${c.code}:${c.role}`);
    expect(missing).toEqual([]);
  });

  it('every "-" cell is not granted, except the decisions recorded in DOC_DASH_BUT_GRANTED', () => {
    const allowed = new Set(DOC_DASH_BUT_GRANTED.map((e) => `${e.code}:${e.role}`));
    const extra = cells
      .filter((c) => c.role !== 'VENDOR' && c.kind === 'NO' && has(c.role, c.code))
      .map((c) => `${c.code}:${c.role}`)
      .filter((k) => !allowed.has(k));
    expect(extra).toEqual([]);
    for (const e of DOC_DASH_BUT_GRANTED) expect(has(e.role, e.code)).toBe(true);
  });

  it('every A / S / Config cell is listed with its decision, and the list has no stale entries', () => {
    const special = cells.filter((c) => c.role !== 'VENDOR' && c.kind !== 'YES' && c.kind !== 'NO');
    const key = (c: { code: string; role: string }) => `${c.code}:${c.role}`;
    const listed = new Map(DOC_SPECIAL_CELLS.map((e) => [key(e), e]));
    expect(special.filter((c) => !listed.has(key(c))).map(key)).toEqual([]);
    expect(
      DOC_SPECIAL_CELLS.filter(
        (e) => !special.some((c) => key(c) === key(e) && c.text === e.doc),
      ).map(key),
    ).toEqual([]);
    for (const e of DOC_SPECIAL_CELLS) {
      expect({ cell: key(e), granted: has(e.role, e.code) }).toEqual({
        cell: key(e),
        granted: e.granted,
      });
    }
  });

  it('revoked pairs are not granted and name known codes on system roles', () => {
    for (const r of GRANT_REVOKES) {
      for (const [role, codes] of Object.entries(r.grants)) {
        expect(SYSTEM_ROLE_CODES).toContain(role);
        for (const code of codes ?? []) {
          expect(PERMISSIONS as readonly string[]).toContain(code);
          expect({ role, code, granted: has(role as SystemRoleCode, code) }).toEqual({
            role,
            code,
            granted: false,
          });
        }
      }
    }
  });

  it('revoke batches have unique ids so each runs once, and G10 is a batch of its own', () => {
    const ids = GRANT_REVOKES.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    const g10 = GRANT_REVOKES.find((r) => r.id.endsWith('-g10'));
    expect(g10?.grants).toEqual({ ADMIN: ['wa.report'] });
    // appended after the first batch, so databases that already ran batch 1 still run it
    expect(ids.indexOf(g10!.id)).toBeGreaterThan(0);
  });

  it('G10: the message log follows comms.cost (doc 03); the administrator no longer holds wa.report', () => {
    expect(DOC_DASH_BUT_GRANTED).toEqual([]);
    expect(has('ADMIN', 'wa.report')).toBe(false);
    expect(has('ADMIN', 'comms.cost')).toBe(true);
    const cost = SYSTEM_ROLE_CODES.filter((r) => has(r, 'comms.cost')).sort();
    expect(cost).toEqual(['ADMIN', 'CFO', 'CMO', 'DIRECTOR', 'MD', 'VP']);
  });

  it('keeps the rules decided outside the matrix', () => {
    // D-86: the administrator holds announce.send
    expect(has('ADMIN', 'announce.send')).toBe(true);
    // audit.view is the whole audit log: MD, Director, CFO and the administrator only
    const audit = SYSTEM_ROLE_CODES.filter((r) => has(r, 'audit.view')).sort();
    expect(audit).toEqual(['ADMIN', 'CFO', 'DIRECTOR', 'MD']);
    // Finance has no operational edits (doc 03 section 4 notes)
    const edits =
      /^(enquiries\.(create|post|rate_sent|close|convert)|placements\.(create|allocate|confirm|fail|own_fleet)|quotes\.(select|assist|late)|vendors\.(create|manage|approve))$/;
    expect(ROLE_GRANTS.FIN_EXEC.filter((c) => edits.test(c))).toEqual([]);
    expect(ROLE_GRANTS.CFO.filter((c) => edits.test(c))).toEqual([]);
  });
});
