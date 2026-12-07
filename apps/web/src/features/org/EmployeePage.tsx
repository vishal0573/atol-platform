import { PageContainer } from '@ant-design/pro-components';
import { employeesOwnRecordOnly } from '@atol/shared';
import { useAuthStore } from '@/stores/authStore';
import { Alert, Button, Card, Col, Descriptions, Flex, Row, Tabs } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { StatusChip } from '@/components/StatusChip';
import { QueryState } from '@/components/QueryState';
import { Forbidden } from '@/components/Forbidden';
import { usePermission } from '@/hooks/usePermission';
import { useEmployee, type Employee } from './api';
import { BranchesPanel } from './EmployeeBranchesPanel';
import { DelegationsPanel } from './DelegationsPanel';
import { DeactivateButton } from './DeactivateEmployee';
import { OrgChangeHost } from './orgWrite';
import { EmployeeForm } from './EmployeeForm';

/** Employee detail / create form (ATOL-204): details, branches (many-to-many) and leave delegates. */
export default function EmployeePage() {
  const { id } = useParams();
  const isNew = !id || id === 'new';
  const { t } = useTranslation();
  const navigate = useNavigate();
  const hasManage = usePermission('employees.manage');
  const ownOnly = useAuthStore((s) =>
    employeesOwnRecordOnly((s.me?.roles ?? []).map((r) => r.code)),
  );
  // CMO / CFO may change their own record through the API only (doc 03 "S"); the screens stay read-only
  const canManage = hasManage && !ownOnly;
  const employee = useEmployee(isNew ? undefined : id);
  const [tab, setTab] = useState('details');

  if (isNew) {
    if (!canManage) return <Forbidden />;
    return (
      <PageContainer title={t('org.employee.add')} onBack={() => navigate('/admin/employees')}>
        <Card style={{ maxWidth: 720 }}>
          <EmployeeForm
            onSaved={(e) => navigate(`/admin/employees/${e.id}`, { replace: true })}
            onSent={() => navigate('/admin/employees')}
            onCancel={() => navigate('/admin/employees')}
          />
        </Card>
        <OrgChangeHost />
      </PageContainer>
    );
  }

  return (
    <QueryState query={employee} skeleton={{ variant: 'detail' }}>
      {(e) => (
        <PageContainer
          title={e.name}
          onBack={() => navigate('/admin/employees')}
          tags={<StatusChip entity="employee" status={e.status.toLowerCase() as 'active'} />}
          extra={
            canManage && e.status !== 'EXITED'
              ? [<DeactivateButton key="x" employee={e} />]
              : undefined
          }
        >
          <Tabs
            activeKey={tab}
            onChange={setTab}
            items={[
              {
                key: 'details',
                label: t('org.employee.tab_details'),
                children: canManage ? (
                  <Row gutter={[16, 16]}>
                    <Col xs={24} xl={14}>
                      <Card>
                        <EmployeeForm
                          item={e}
                          onSaved={() => undefined}
                          onCancel={() => navigate('/admin/employees')}
                        />
                      </Card>
                    </Col>
                    <Col xs={24} xl={10}>
                      <Summary employee={e} />
                    </Col>
                  </Row>
                ) : (
                  <Summary employee={e} />
                ),
              },
              ...(canManage
                ? [
                    {
                      key: 'branches',
                      label: t('org.employee.tab_branches'),
                      children: <BranchesPanel employee={e} />,
                    },
                  ]
                : []),
              {
                key: 'delegations',
                label: t('org.employee.tab_delegations'),
                children: <DelegationsPanel employee={e} />,
              },
            ]}
          />
          <OrgChangeHost />
        </PageContainer>
      )}
    </QueryState>
  );
}

function Summary({ employee: e }: { employee: Employee }) {
  const { t } = useTranslation();
  const canAccess = usePermission(['access.roles', 'access.sessions']);
  return (
    <Flex vertical gap={12}>
      {e.currentDelegation && (
        <Alert type="info" showIcon message={t('org.employee.on_delegation')} />
      )}
      <Card title={t('org.employee.summary')}>
        <Descriptions
          column={1}
          size="small"
          items={[
            { key: 'code', label: t('org.employee.code'), children: e.code ?? t('common.dash') },
            {
              key: 'level',
              label: t('org.levels.level'),
              children: `${e.level.rank} - ${e.level.name}`,
            },
            {
              key: 'designation',
              label: t('org.employee.designation'),
              children: e.designation.name,
            },
            { key: 'vertical', label: t('org.employee.vertical'), children: e.vertical.name },
            {
              key: 'branch',
              label: t('org.employee.home_branch'),
              children: e.homeBranch?.name ?? t('common.dash'),
            },
            {
              key: 'manager',
              label: t('org.employee.manager'),
              children: e.manager?.name ?? t('common.dash'),
            },
            {
              key: 'backup',
              label: t('org.employee.backup'),
              children: e.backup?.name ?? t('common.dash'),
            },
          ]}
        />
        {canAccess && e.userId && (
          <Link to={`/admin/user-access/${e.userId}`}>
            <Button type="link" style={{ paddingInline: 0 }}>
              {t('org.employee.open_access')}
            </Button>
          </Link>
        )}
      </Card>
    </Flex>
  );
}
