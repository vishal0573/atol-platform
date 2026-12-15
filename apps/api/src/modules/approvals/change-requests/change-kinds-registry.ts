import {
  AiSettingsKind,
  FunnelTargetsKind,
  RoleFieldGroupsKind,
  RolePermissionsKind,
  SettingChangeKind,
} from './change-kinds';
import {
  EscalationLadderKind,
  RoleAdminKind,
  SettingResetKind,
  TrendAlertsKind,
} from './change-kinds-config';
import { IntegrationSettingsKind } from './change-kinds-integrations';
import { EmployeesKind, OrgLevelsKind, OrgStructureKind } from './change-kinds-org';

/**
 * Every registered kind of change request, in one list: the module provides and injects from it, and the route coverage
 * test (D-95) builds each class to read its `kind` and `permission`. Add the next kind here and nowhere else.
 */
export const ALL_CHANGE_KIND_CLASSES = [
  RolePermissionsKind,
  RoleFieldGroupsKind,
  SettingChangeKind,
  AiSettingsKind,
  FunnelTargetsKind,
  OrgStructureKind,
  OrgLevelsKind,
  EmployeesKind,
  RoleAdminKind,
  EscalationLadderKind,
  TrendAlertsKind,
  SettingResetKind,
  IntegrationSettingsKind,
] as const;
