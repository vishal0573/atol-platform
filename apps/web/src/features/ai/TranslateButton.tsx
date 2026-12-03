import { TranslationOutlined } from '@ant-design/icons';
import { Alert, Button, Dropdown, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePermission } from '@/hooks/usePermission';
import { aiUnavailableKey, useTranslate, type TranslateResult } from './api';
import { AiSuggestion } from './AiSuggestion';

/**
 * "Translate" action for a message (M19 US-M19-03). Needs `ai.use`; hidden without it. The original text is never
 * replaced: the translation appears under it as an AI suggestion. When AI is off the reason is shown and nothing breaks.
 */
export function TranslateButton({ text }: { text: string }) {
  const { t } = useTranslation();
  const can = usePermission('ai.use');
  const mut = useTranslate();
  const [result, setResult] = useState<TranslateResult | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  if (!can || !text.trim()) return null;

  const run = (to: 'en' | 'hi') => {
    setHint(null);
    mut.mutate(
      { text, to },
      {
        onSuccess: (r) => setResult(r),
        onError: (e) => {
          setResult(null);
          setHint(t(aiUnavailableKey(e) ?? 'ai.unavailable.generic'));
        },
      },
    );
  };

  return (
    <div>
      <Dropdown
        trigger={['click']}
        menu={{
          items: [
            { key: 'en', label: t('ai.translate.to_en'), onClick: () => run('en') },
            { key: 'hi', label: t('ai.translate.to_hi'), onClick: () => run('hi') },
          ],
        }}
      >
        <Button size="small" type="text" icon={<TranslationOutlined />} loading={mut.isPending}>
          {t('ai.translate.action')}
        </Button>
      </Dropdown>
      {hint && (
        <Alert
          style={{ marginTop: 6 }}
          type="warning"
          showIcon
          message={hint}
          closable
          onClose={() => setHint(null)}
        />
      )}
      {result && (
        <div style={{ marginTop: 6 }}>
          <AiSuggestion title={t('ai.translate.title')} requestId={result.requestId}>
            <Typography.Paragraph
              data-testid="translation"
              style={{ whiteSpace: 'pre-wrap', marginBottom: 4 }}
            >
              {result.translation}
            </Typography.Paragraph>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {t('ai.translate.original_kept')}
              {result.truncated ? ` ${t('ai.translate.truncated')}` : ''}
            </Typography.Text>
          </AiSuggestion>
        </div>
      )}
    </div>
  );
}
