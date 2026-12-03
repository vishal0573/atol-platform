import type { ResolvedScope } from '../auth-user';
import { buildScopeWhere, MATCH_NONE, SCOPE_RULES } from './scope.rules';

const base: ResolvedScope = {
  scope: 'BRANCH',
  company: false,
  zoneIds: [],
  regionIds: [],
  branchIds: [],
};
const who = { userId: 'u1', employeeId: 'e1' };
const enquiry = SCOPE_RULES['Enquiry']!;

describe('buildScopeWhere', () => {
  it('company scope is unrestricted', () => {
    expect(buildScopeWhere({ ...base, scope: 'COMPANY', company: true }, enquiry, who)).toBeNull();
  });

  it('branch scope restricts to the user branches', () => {
    expect(buildScopeWhere({ ...base, branchIds: ['b1', 'b2'] }, enquiry, who)).toEqual({
      branchId: { in: ['b1', 'b2'] },
    });
  });

  it('zone and region scopes use the expanded branch ids', () => {
    const zone: ResolvedScope = {
      ...base,
      scope: 'ZONE',
      zoneIds: ['z1'],
      branchIds: ['b1', 'b9'],
    };
    expect(buildScopeWhere(zone, enquiry, who)).toEqual({ branchId: { in: ['b1', 'b9'] } });
  });

  it('adds zone/region columns where the model has them (Region model)', () => {
    const zone: ResolvedScope = {
      ...base,
      scope: 'ZONE',
      zoneIds: ['z1'],
      regionIds: ['r1'],
      branchIds: ['b1'],
    };
    expect(buildScopeWhere(zone, SCOPE_RULES['Region']!, who)).toEqual({
      OR: [{ zoneId: { in: ['z1'] } }, { id: { in: ['r1'] } }],
    });
  });

  it('OWN scope sees only own records; TEAM adds reports', () => {
    expect(buildScopeWhere({ ...base, scope: 'OWN' }, enquiry, who)).toEqual({
      ownerId: { in: ['e1'] },
    });
    const team = buildScopeWhere({ ...base, scope: 'TEAM' }, enquiry, {
      ...who,
      teamEmployeeIds: ['e2', 'e3'],
    });
    expect(team).toEqual({ ownerId: { in: ['e1', 'e2', 'e3'] } });
  });

  it('nested paths and alternatives (Quote via enquiry or placement)', () => {
    expect(buildScopeWhere({ ...base, branchIds: ['b1'] }, SCOPE_RULES['Quote']!, who)).toEqual({
      OR: [{ enquiry: { branchId: { in: ['b1'] } } }, { placement: { branchId: { in: ['b1'] } } }],
    });
    expect(buildScopeWhere({ ...base, branchIds: ['b1'] }, SCOPE_RULES['User']!, who)).toEqual({
      employee: { homeBranchId: { in: ['b1'] } },
    });
  });

  it('partner users only see their own vendor rows', () => {
    const vendor: ResolvedScope = { ...base, scope: 'OWN', vendorId: 'v1' };
    expect(buildScopeWhere(vendor, SCOPE_RULES['Quote']!, who, 'VENDOR')).toEqual({
      vendorId: { equals: 'v1' },
    });
    expect(buildScopeWhere(vendor, enquiry, who, 'VENDOR')).toEqual(MATCH_NONE);
  });

  it('fails closed when nothing can express the scope', () => {
    expect(buildScopeWhere({ ...base, branchIds: [] }, enquiry, who)).toEqual(MATCH_NONE);
    expect(buildScopeWhere({ ...base, scope: 'VERTICAL' }, enquiry, who)).toEqual(MATCH_NONE);
    expect(buildScopeWhere({ ...base, scope: 'OWN' }, SCOPE_RULES['Branch']!, who)).toEqual(
      MATCH_NONE,
    );
    expect(buildScopeWhere({ ...base, scope: 'OWN' }, enquiry, { userId: 'u' })).toEqual(
      MATCH_NONE,
    );
  });

  it('vertical scope uses the vertical column when the model has one', () => {
    const v: ResolvedScope = { ...base, scope: 'VERTICAL', verticalId: 'vert1' };
    expect(buildScopeWhere(v, SCOPE_RULES['Employee']!, who)).toEqual({
      verticalId: { equals: 'vert1' },
    });
  });
});
