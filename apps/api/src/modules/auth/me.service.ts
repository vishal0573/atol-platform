import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { AccessService } from './access.service';

@Injectable()
export class MeService {
  constructor(private readonly access: AccessService) {}

  async get(principal: AuthUser) {
    const user = await this.access.loadUser(principal.id);
    if (!user) throw new AppException('UNAUTHENTICATED');
    const roles = user.userRoles.map((ur) => ur.role);
    const fieldGroups = [
      ...new Set(roles.flatMap((r) => r.roleFieldGroups.map((g) => g.fieldGroup.code))),
    ].sort();
    return {
      id: user.id,
      type: user.type,
      name: user.employee?.name ?? user.vendorContact?.name ?? user.email ?? user.mobile,
      email: user.email,
      mobile: user.mobile,
      language: principal.language,
      mustChangePassword: user.mustChangePassword,
      roles: roles.map((r) => ({ code: r.code, name: r.name, dataScope: r.dataScope })),
      permissions: [...principal.permissions].sort(),
      fieldGroups,
      dataScope: principal.scope,
      employee: user.employee
        ? {
            id: user.employee.id,
            code: user.employee.code,
            designation: user.employee.designation.name,
            homeBranchId: user.employee.homeBranchId,
          }
        : null,
      vendor: user.vendorContact
        ? { id: user.vendorContact.vendorId, firm: user.vendorContact.vendor.firm }
        : null,
      featureFlags: {},
      minAppVersion: null,
    };
  }
}
