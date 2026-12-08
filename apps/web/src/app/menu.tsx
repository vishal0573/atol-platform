import {
  ApartmentOutlined,
  AlertOutlined,
  BarChartOutlined,
  DashboardOutlined,
  FileSearchOutlined,
  LineChartOutlined,
  MessageOutlined,
  SettingOutlined,
  TruckOutlined,
} from '@ant-design/icons';
import type { ReactNode } from 'react';
import type { PermissionCode } from '@atol/shared';
import { ACCESS_MENU_CHILDREN } from '@/features/access/menu';
import { AUDIT_MENU_CHILDREN } from '@/features/audit/menu';
import { FLAG_MENU_CHILDREN } from '@/features/flags/menu';
import { LEGACY_MENU_CHILDREN } from '@/features/legacy/menu';
import { TASKS_MENU_CHILDREN } from '@/features/tasks/menu';
import { AI_MENU_CHILDREN } from '@/features/ai/menu';
import { EMAIL_MENU_CHILDREN } from '@/features/email/menu';
import { COMMUNICATION_MENU_CHILDREN } from '@/features/whatsapp/menu';
import { MASTERS_MENU_CHILDREN } from '@/features/masters/menu';
import { BROKERS_MENU_CHILDREN } from '@/features/supply/menu';
import { ORG_MENU_CHILDREN } from '@/features/org/menu';
import { FUNNEL_MENU_CHILDREN } from '@/features/dashboards/menu';
import { FINDER_MENU_CHILDREN } from '@/features/finder/menu';
import { ANNOUNCEMENT_MENU_CHILDREN } from '@/features/announcements/menu';
import { DOCUMENT_MENU_CHILDREN } from '@/features/documents/menu';
import { FOLLOWUP_MENU_CHILDREN } from '@/features/followups/menu';
import { MAP_MENU_CHILDREN } from '@/features/maps/menu';
import { APPROVAL_MENU_CHILDREN, APPROVAL_PERMISSIONS } from '@/features/approvals/menu';
import { FEEDBACK_MENU_CHILDREN } from '@/features/feedback/menu';
import { COST_MENU_CHILDREN, REGISTER_MENU_CHILDREN } from '@/features/registers/menu';
import { SCORECARD_MENU_CHILDREN } from '@/features/scorecards/menu';
import { ANALYSIS_MENU_CHILDREN } from '@/features/analysis/menu';
import { DRILLDOWN_MENU_CHILDREN } from '@/features/drilldown/menu';
import { SCHEDULE_MENU_CHILDREN } from '@/features/schedules/menu';
import { SLA_MENU_CHILDREN } from '@/features/sla/menu';
import { WA_RESPONSE_MENU_CHILDREN } from '@/features/waresp/menu';
import { ADOPTION_MENU_CHILDREN } from '@/features/adoption/menu';

export interface MenuEntry {
  key: string;
  path: string;
  /** i18n key of the label */
  labelKey: string;
  icon: ReactNode;
  /** User needs ANY of these. Omitted = every signed-in user. */
  perm?: PermissionCode[];
  /** Sub-items shown under this entry (Administration groups). Filtered by their own `perm`. */
  children?: MenuEntry[];
}

/**
 * Top-level sidebar (design 08 s1.2: max 8 items). The menu shown is this list filtered by the
 * permissions in /me; the same `perm` also guards the route (RequirePermission). Sub-items are
 * added by each feature module.
 */
export const MENU_ENTRIES: MenuEntry[] = [
  { key: 'overview', path: '/', labelKey: 'nav.overview', icon: <DashboardOutlined /> },
  {
    key: 'enquiries',
    path: '/enquiries',
    labelKey: 'nav.enquiries',
    icon: <FileSearchOutlined />,
    perm: ['enquiries.view'],
  },
  {
    key: 'placements',
    path: '/placements',
    labelKey: 'nav.placements',
    icon: <TruckOutlined />,
    perm: ['placements.view'],
  },
  {
    key: 'brokers',
    path: '/brokers',
    labelKey: 'nav.brokers',
    icon: <ApartmentOutlined />,
    perm: [
      'vendors.view',
      'ownfleet.update',
      'wa.inbox',
      'comms.templates',
      'comms.cost',
      'email.inbox',
      'email.report',
      'email.connect',
      'docs.manage',
      'maps.view',
    ],
    children: [
      ...BROKERS_MENU_CHILDREN,
      ...DOCUMENT_MENU_CHILDREN,
      ...MAP_MENU_CHILDREN,
      {
        // Brokers are reached on WhatsApp first (doc 05), so the Communication centre sits here and the
        // sidebar stays at the 8 top-level items of design 08 s1.2 (decision D-36).
        key: 'communication',
        path: '/communication', // group only
        labelKey: 'nav.communication',
        icon: <MessageOutlined />,
        perm: [
          'wa.inbox',
          'comms.templates',
          'comms.cost',
          'email.inbox',
          'email.report',
          'email.connect',
          'announce.send',
        ],
        children: [
          ...COMMUNICATION_MENU_CHILDREN,
          ...ANNOUNCEMENT_MENU_CHILDREN,
          ...COST_MENU_CHILDREN,
          ...EMAIL_MENU_CHILDREN,
        ],
      },
    ],
  },
  {
    key: 'rates',
    path: '/rates',
    labelKey: 'nav.rates',
    icon: <LineChartOutlined />,
    perm: ['rates.view'],
  },
  {
    key: 'escalations',
    path: '/work', // group only: its children hold the real routes
    labelKey: 'nav.escalations',
    icon: <AlertOutlined />,
    perm: ['tasks.view', ...APPROVAL_PERMISSIONS],
    children: [...TASKS_MENU_CHILDREN, ...FOLLOWUP_MENU_CHILDREN, ...APPROVAL_MENU_CHILDREN],
  },
  {
    key: 'reports',
    path: '/reports', // group only: Registers, Funnels and the Vendor finder are its children (D-36: 8 top-level items)
    labelKey: 'nav.reports',
    icon: <BarChartOutlined />,
    perm: [
      'reports.registers',
      'analytics.funnels',
      'finder.view',
      'scores.league',
      'scores.view',
      'rates.analysis',
      'analytics.advanced',
      'reports.schedule',
      'feedback.view',
      'tasks.sla_report',
      'wa.report',
      'quotes.adoption',
    ],
    children: [
      ...REGISTER_MENU_CHILDREN,
      ...FUNNEL_MENU_CHILDREN,
      ...SCORECARD_MENU_CHILDREN,
      ...DRILLDOWN_MENU_CHILDREN,
      ...ANALYSIS_MENU_CHILDREN,
      ...SCHEDULE_MENU_CHILDREN,
      ...SLA_MENU_CHILDREN,
      ...WA_RESPONSE_MENU_CHILDREN,
      ...ADOPTION_MENU_CHILDREN,
      ...FINDER_MENU_CHILDREN,
      ...FEEDBACK_MENU_CHILDREN,
    ],
  },
  {
    key: 'admin',
    path: '/admin',
    labelKey: 'nav.admin',
    icon: <SettingOutlined />,
    perm: [
      'access.roles',
      'access.sessions',
      'org.view',
      'org.manage',
      'masters.manage',
      'config.manage',
      'config.flags',
      'masters.view',
      'clients.view',
      'import.run',
      'audit.view',
      'config.ai',
      'integration.view',
    ],
    children: [
      ...ORG_MENU_CHILDREN,
      ...ACCESS_MENU_CHILDREN,
      ...MASTERS_MENU_CHILDREN,
      ...AUDIT_MENU_CHILDREN,
      ...FLAG_MENU_CHILDREN,
      ...LEGACY_MENU_CHILDREN,
      ...AI_MENU_CHILDREN,
    ],
  },
];
