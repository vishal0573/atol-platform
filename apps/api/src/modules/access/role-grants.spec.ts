import type { AuthUser } from '../../common/auth-user';
import {
  assignmentScopeAllowed,
  grantViolations,
  hasViolations,
  isPlatformAdmin,
} from './role-grants';

const user = (
  over: Partial<AuthUser> & { perms?: string[]; groups?: string[] } = {},
): AuthUser => ({
  id: 'u1',
  type: 'STAFF',
  deviceId: 'd',
  roles: ['X'],
  permissions: new Set(over.perms ?? ['access.roles']),
  fieldGroups: new Set(over.groups ?? []),
  language: 'en',
  scope: {
    scope: 'BRANCH',
    company: false,
    zoneIds: ['z1'],
    regionIds: ['r1'],
    branchIds: ['b1'],
  },
  ...over,
});

describe('grantViolations', () => {
  it('blocks permissions, field groups and wider data scopes the actor does not hold', () => {
    const v = grantViolations(
      user({ perms: ['access.roles', 'tasks.view'], groups: ['outstanding'] }),
      {
        permissions: ['tasks.view', 'enquiries.view'],
        fieldGroups: ['outstanding', 'client_rate'],
        dataScope: 'REGION',
      },
    );
    expect(v).toEqual({
      permissions: ['enquiries.view'],
      fieldGroups: ['client_rate'],
      dataScope: 'REGION',
    });
    expect(hasViolations(v)).toBe(true);
  });

  it('allows equal or narrower scope and held rights', () => {
    const v = grantViolations(user({ perms: ['tasks.view'], groups: ['margin'] }), {
      permissions: ['tasks.view'],
      fieldGroups: ['margin'],
      dataScope: 'OWN',
    });
    expect(hasViolations(v)).toBe(false);
  });

  it('lets the platform administrator (company scope + both access permissions) grant anything', () => {
    const admin = user({
      perms: ['access.roles', 'access.field_groups'],
      scope: { scope: 'COMPANY', company: true, zoneIds: [], regionIds: [], branchIds: [] },
    });
    expect(isPlatformAdmin(admin)).toBe(true);
    expect(
      hasViolations(
        grantViolations(admin, {
          permissions: ['enquiries.view'],
          fieldGroups: ['client_rate'],
          dataScope: 'COMPANY',
        }),
      ),
    ).toBe(false);
  });

  it('a company-scope user without access.field_groups is not an administrator', () => {
    const u = user({
      perms: ['access.roles'],
      scope: { scope: 'COMPANY', company: true, zoneIds: [], regionIds: [], branchIds: [] },
    });
    expect(isPlatformAdmin(u)).toBe(false);
  });
});

describe('assignmentScopeAllowed', () => {
  const actor = user();
  it('requires the area to be inside the actor scope', () => {
    expect(assignmentScopeAllowed(actor, undefined, undefined)).toBe(true);
    expect(assignmentScopeAllowed(actor, 'BRANCH', 'b1')).toBe(true);
    expect(assignmentScopeAllowed(actor, 'BRANCH', 'b2')).toBe(false);
    expect(assignmentScopeAllowed(actor, 'ZONE', 'z1')).toBe(true);
    expect(assignmentScopeAllowed(actor, 'REGION', 'r2')).toBe(false);
    expect(assignmentScopeAllowed(actor, 'COMPANY', null)).toBe(false);
  });
  it('company scope may assign anywhere', () => {
    const co = user({
      scope: { scope: 'COMPANY', company: true, zoneIds: [], regionIds: [], branchIds: [] },
    });
    expect(assignmentScopeAllowed(co, 'COMPANY', null)).toBe(true);
  });

  it('an MD or Director holding the access permissions to propose changes is not an administrator (G1)', () => {
    for (const role of ['MD', 'DIRECTOR']) {
      const u = user({
        roles: [role],
        perms: ['access.roles', 'access.field_groups', 'tasks.view'],
        scope: { scope: 'COMPANY', company: true, zoneIds: [], regionIds: [], branchIds: [] },
      });
      expect(isPlatformAdmin(u)).toBe(false);
      expect(grantViolations(u, { permissions: ['import.run', 'tasks.view'] }).permissions).toEqual(
        ['import.run'],
      );
    }
  });
});
