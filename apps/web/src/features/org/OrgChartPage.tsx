import { PageContainer } from '@ant-design/pro-components';
import { Card, Flex, Segmented, Switch, Tag, Tree, Typography } from 'antd';
import type { DataNode } from 'antd/es/tree';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { QueryState } from '@/components/QueryState';
import { useOrgTree, useReportingTree, type OrgTree, type ReportingNode } from './api';
import { VacantTag } from './ui';

type Mode = 'area' | 'reporting';

/** W-ORG-01 / W-ORG-04: organisation tree with vacancy markers, and the reporting-line chart. */
export default function OrgChartPage() {
  const { t } = useTranslation();
  const [mode, setMode] = useState<Mode>('area');
  const [people, setPeople] = useState(false);
  return (
    <PageContainer title={t('org.chart.title')}>
      <Flex gap={16} wrap align="center" style={{ marginBottom: 16 }}>
        <Segmented<Mode>
          value={mode}
          onChange={setMode}
          options={[
            { value: 'area', label: t('org.chart.by_area') },
            { value: 'reporting', label: t('org.chart.by_reporting') },
          ]}
        />
        {mode === 'area' && (
          <Flex gap={8} align="center">
            <Switch id="chart-people" checked={people} onChange={setPeople} />
            <label htmlFor="chart-people">{t('org.chart.show_people')}</label>
          </Flex>
        )}
      </Flex>
      <Card>{mode === 'area' ? <AreaTree people={people} /> : <ReportingTree />}</Card>
    </PageContainer>
  );
}

function Label({
  name,
  code,
  person,
  vacant,
  extra,
}: {
  name: string;
  code?: string;
  person?: string | null;
  vacant?: boolean;
  extra?: string;
}) {
  return (
    <Flex gap={6} wrap align="center" component="span">
      <Typography.Text strong>{name}</Typography.Text>
      {code && <Typography.Text type="secondary">{code}</Typography.Text>}
      {vacant === undefined ? null : vacant ? (
        <VacantTag />
      ) : (
        <Typography.Text type="secondary">{person}</Typography.Text>
      )}
      {extra && <Tag style={{ marginInlineEnd: 0 }}>{extra}</Tag>}
    </Flex>
  );
}

function toAreaNodes(tree: OrgTree): DataNode[] {
  return tree.zones.map((z) => ({
    key: `z-${z.id}`,
    title: <Label name={z.name} code={z.code} person={z.head?.name} vacant={z.vacant} />,
    children: z.regions.map((r) => ({
      key: `r-${r.id}`,
      title: <Label name={r.name} code={r.code} person={r.manager?.name} vacant={r.vacant} />,
      children: r.branches.map((b) => ({
        key: `b-${b.id}`,
        title: <Label name={b.name} code={b.code} person={b.manager?.name} vacant={b.vacant} />,
        children: (b.employees ?? []).map((e) => ({
          key: `e-${b.id}-${e.id}`,
          isLeaf: true,
          title: <Label name={e.name} person={e.designation} vacant={false} />,
        })),
      })),
    })),
  }));
}

function AreaTree({ people }: { people: boolean }) {
  const { t } = useTranslation();
  const query = useOrgTree(people);
  return (
    <QueryState
      query={query}
      isEmpty={(d) => d.zones.length === 0}
      empty={{ title: t('org.chart.empty') }}
    >
      {(tree) => (
        <ExpandedTree
          key={String(people)}
          nodes={toAreaNodes(tree)}
          depth={2}
          label={t('org.chart.by_area')}
        />
      )}
    </QueryState>
  );
}

function toReportingNodes(n: ReportingNode): DataNode {
  return {
    key: n.id,
    title: (
      <Label
        name={n.name}
        person={n.designation}
        vacant={false}
        extra={[n.vertical, n.branch].filter(Boolean).join(' / ')}
      />
    ),
    children: n.reports.map(toReportingNodes),
  };
}

function ReportingTree() {
  const { t } = useTranslation();
  const query = useReportingTree();
  return (
    <QueryState
      query={query}
      isEmpty={(d) => d.roots.length === 0}
      empty={{ title: t('org.chart.empty') }}
    >
      {(d) => (
        <ExpandedTree
          nodes={d.roots.map(toReportingNodes)}
          depth={2}
          label={t('org.chart.by_reporting')}
        />
      )}
    </QueryState>
  );
}

function collectKeys(nodes: DataNode[], depth: number, level = 0): string[] {
  if (level >= depth) return [];
  return nodes.flatMap((n) => [String(n.key), ...collectKeys(n.children ?? [], depth, level + 1)]);
}

function ExpandedTree({
  nodes,
  depth,
  label,
}: {
  nodes: DataNode[];
  depth: number;
  label: string;
}) {
  const initial = useMemo(() => collectKeys(nodes, depth), [nodes, depth]);
  return (
    <Tree
      aria-label={label}
      treeData={nodes}
      defaultExpandedKeys={initial}
      selectable={false}
      showLine
      blockNode
    />
  );
}
