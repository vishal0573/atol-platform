import { CopyOutlined } from '@ant-design/icons';
import { Alert, Button, Form, Input, Modal, Space, Typography } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/errorHandler';
import { toAppError } from '@/api/problem';
import { notify } from '@/app/notify';

/** A revealed secret stays on screen this long, then it is cleared from memory (D-113). */
export const SECRET_VISIBLE_SECONDS = 30;

/** Read-only secret with the eye on, a Copy button and a countdown; `onExpire` fires once when the time is up. */
export function SecretDisplay({
  secret,
  onExpire,
  seconds = SECRET_VISIBLE_SECONDS,
}: {
  secret: string;
  onExpire: () => void;
  seconds?: number;
}) {
  const { t } = useTranslation();
  const [left, setLeft] = useState(seconds);
  const [visible, setVisible] = useState(true);
  const expire = useRef(onExpire);
  expire.current = onExpire;

  useEffect(() => {
    const id = window.setInterval(() => setLeft((s) => s - 1), 1000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    if (left <= 0) expire.current();
  }, [left]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(secret);
      notify.success(t('secret.copied'));
    } catch {
      notify.error(t('secret.copy_failed'));
    }
  };

  return (
    <Space direction="vertical" size="small" style={{ width: '100%' }}>
      <Space.Compact style={{ width: '100%' }}>
        <Input.Password
          readOnly
          value={secret}
          visibilityToggle={{ visible, onVisibleChange: setVisible }}
          autoComplete="off"
          aria-label={t('secret.value')}
        />
        <Button icon={<CopyOutlined />} onClick={() => void copy()}>
          {t('secret.copy')}
        </Button>
      </Space.Compact>
      <Typography.Text type="secondary" role="timer">
        {t('secret.hides_in', { count: Math.max(left, 0) })}
      </Typography.Text>
    </Space>
  );
}

interface Props {
  open: boolean;
  title: string;
  /** Ask for the signed-in user's own password first (mailbox passwords). */
  requirePassword: boolean;
  /** Fetch the secret; `currentPassword` is set only when `requirePassword`. Never keep the result outside this modal. */
  reveal: (currentPassword?: string) => Promise<string>;
  onClose: () => void;
}

function Inner({ requirePassword, reveal, onClose }: Omit<Props, 'open' | 'title'>) {
  const { t } = useTranslation();
  const [password, setPassword] = useState('');
  const [secret, setSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const submit = async () => {
    if (inFlight.current || (requirePassword && !password)) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      setSecret(await reveal(requirePassword ? password : undefined));
    } catch (e) {
      setError(errorMessage(toAppError(e)));
    } finally {
      setPassword('');
      setBusy(false);
      inFlight.current = false;
    }
  };

  if (secret !== null)
    return (
      <SecretDisplay
        secret={secret}
        onExpire={() => {
          setSecret(null);
          onClose();
        }}
      />
    );

  return (
    <Form layout="vertical" onFinish={() => void submit()}>
      {error && (
        <Alert type="error" showIcon message={error} style={{ marginBottom: 12 }} role="alert" />
      )}
      {requirePassword ? (
        <Form.Item label={t('secret.enter_password')} style={{ marginBottom: 12 }}>
          <Input.Password
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-label={t('secret.enter_password')}
          />
        </Form.Item>
      ) : (
        <Typography.Paragraph>{t('secret.confirm_note')}</Typography.Paragraph>
      )}
      <Space>
        <Button onClick={onClose}>{t('common.button.cancel')}</Button>
        <Button
          type="primary"
          htmlType="submit"
          loading={busy}
          disabled={requirePassword && !password}
        >
          {t('secret.show')}
        </Button>
      </Space>
    </Form>
  );
}

/** Reveal flow: (optional) password check, then the secret for 30 seconds. All state is dropped when the modal closes. */
export function RevealSecretModal({ open, title, ...rest }: Props) {
  return (
    <Modal open={open} title={title} footer={null} onCancel={rest.onClose} destroyOnHidden>
      {open && <Inner {...rest} />}
    </Modal>
  );
}
