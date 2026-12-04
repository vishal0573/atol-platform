import { Button, Modal, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { useIdleLogout } from './idle';

/** Warns before an idle sign-out and runs `onExpire` (sign out + back to login) when time is up. */
export function IdleGuard({ onExpire, minutes }: { onExpire: () => void; minutes?: number }) {
  const { t } = useTranslation();
  const { secondsLeft, stay } = useIdleLogout({ onExpire, minutes });
  return (
    <Modal
      open={secondsLeft !== null}
      title={t('shell.idle.title')}
      closable={false}
      maskClosable={false}
      keyboard={false}
      zIndex={2000}
      footer={[
        <Button key="out" onClick={onExpire}>
          {t('shell.idle.sign_out')}
        </Button>,
        <Button key="stay" type="primary" onClick={stay}>
          {t('shell.idle.stay')}
        </Button>,
      ]}
    >
      <Typography.Paragraph role="alert">
        {t('shell.idle.body', { count: secondsLeft ?? 0 })}
      </Typography.Paragraph>
    </Modal>
  );
}
