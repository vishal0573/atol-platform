import type { TFunction } from 'i18next';
import { Drawer, Tag, Timeline, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { formatInr } from '@atol/shared';
import { QueryState } from '@/components/QueryState';
import { useBp } from '@/hooks/useBp';
import { useOptionLabel } from '@/hooks/useOptions';
import { formatDate, formatDateTime } from '@/lib/dates';
import { useQuoteRevisions, type RevisionChange } from './api';

function show(
  field: string,
  v: unknown,
  t: TFunction,
  availability: (code: string) => string,
): string {
  if (v === null || v === undefined || v === '') return t('common.dash');
  if ((field === 'ratePaise' || field === 'rate2Paise') && typeof v === 'number')
    return formatInr(v, { showPaise: v % 100 !== 0 });
  if (field === 'availability') return availability(String(v));
  if (field === 'availableAt') return formatDate(String(v));
  return String(v);
}

function Change({ c }: { c: RevisionChange }) {
  const { t } = useTranslation();
  const availability = useOptionLabel('AVAILABILITY');
  return (
    <div style={{ overflowWrap: 'anywhere' }}>
      <Typography.Text type="secondary">{t(`quotes.field.${c.field}`)}: </Typography.Text>
      <Typography.Text delete type="secondary">
        {show(c.field, c.from, t, availability)}
      </Typography.Text>{' '}
      <Typography.Text strong>{show(c.field, c.to, t, availability)}</Typography.Text>
    </div>
  );
}

/** W-QUO-03: every revision of one quote, newest first, with old and new values and the source. */
export function RevisionsDrawer({
  quoteId,
  vendor,
  onClose,
}: {
  quoteId: string | null;
  vendor?: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const bp = useBp();
  const query = useQuoteRevisions(quoteId);
  return (
    <Drawer
      open={!!quoteId}
      onClose={onClose}
      destroyOnHidden
      width={bp === 'xs' ? '100%' : 440}
      title={t('quotes.revisions.title', { vendor: vendor ?? '' })}
    >
      <QueryState
        query={query}
        skeleton={{ variant: 'detail' }}
        isEmpty={(d) => d.data.length === 0}
      >
        {(d) => (
          <Timeline
            items={[...d.data].reverse().map((r) => ({
              key: r.revisionNo,
              children: (
                <div data-testid="revision-item">
                  <Typography.Text strong>
                    {t('quotes.revisions.rev', { n: r.revisionNo })}
                  </Typography.Text>{' '}
                  <Tag>{t(`quotes.source.${r.source}`, { defaultValue: r.source })}</Tag>
                  <div>
                    <Typography.Text type="secondary">
                      {formatDateTime(r.at)}
                      {r.changedBy?.name ? ` - ${r.changedBy.name}` : ''}
                    </Typography.Text>
                  </div>
                  {r.changes.length === 0 ? (
                    <Typography.Text type="secondary">
                      {r.revisionNo === 1
                        ? r.values.ratePaise !== undefined
                          ? t('quotes.revisions.first_rate', {
                              rate: formatInr(r.values.ratePaise, {
                                showPaise: r.values.ratePaise % 100 !== 0,
                              }),
                            })
                          : t('quotes.revisions.first')
                        : t('quotes.revisions.no_change')}
                    </Typography.Text>
                  ) : (
                    r.changes.map((c) => <Change key={c.field} c={c} />)
                  )}
                  {r.reason && (
                    <div>
                      <Typography.Text type="secondary">
                        {t('quotes.revisions.reason', { reason: r.reason })}
                      </Typography.Text>
                    </div>
                  )}
                </div>
              ),
            }))}
          />
        )}
      </QueryState>
    </Drawer>
  );
}
