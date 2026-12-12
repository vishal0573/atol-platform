import { Modal, Table, Tag, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { hasPermission, useAuthStore } from '@/stores/authStore';
import { isElectron } from '@/features/notifications/desktop';
import { activeForm, matchShortcut, SHORTCUTS } from './shortcuts';

/**
 * Global keyboard shortcuts and the "?" cheat sheet. `menuPaths` are the visible top-level menu
 * routes in order (Alt+1..9). Shortcuts never fire for things the user may not do.
 */
export function ShortcutsHost({ menuPaths }: { menuPaths: string[] }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const me = useAuthStore((s) => s.me);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const id = matchShortcut(e);
      if (!id) return;
      const go = (path: string) => {
        e.preventDefault();
        navigate(path);
      };
      if (id === 'help') {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (id === 'newEnquiry') {
        if (hasPermission(me, 'enquiries.create')) go('/enquiries/new');
      } else if (id === 'newPlacement') {
        if (hasPermission(me, 'placements.create')) go('/placements/new');
      } else if (id === 'save' || id === 'submit') {
        const form = activeForm();
        if (form) {
          e.preventDefault();
          form.requestSubmit();
        } else if (id === 'save') {
          e.preventDefault(); // never open the browser's "save page" dialog
        }
      } else {
        const path = menuPaths[Number(id.slice(4)) - 1];
        if (path) go(path);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [me, menuPaths, navigate]);

  const rows = SHORTCUTS.filter((s) => hasPermission(me, s.perm));
  return (
    <Modal
      open={open}
      onCancel={() => setOpen(false)}
      footer={null}
      title={t('shell.keys.title')}
      destroyOnHidden
    >
      <Table
        size="small"
        pagination={false}
        rowKey="id"
        dataSource={rows}
        columns={[
          {
            title: t('shell.keys.col_keys'),
            dataIndex: 'keys',
            width: 180,
            render: (k: string) => <Tag style={{ fontFamily: 'monospace' }}>{k}</Tag>,
          },
          {
            title: t('shell.keys.col_action'),
            dataIndex: 'labelKey',
            render: (k: string, r) => (
              <>
                {t(k)}
                {r.desktopOnly && !isElectron() && (
                  <Typography.Text type="secondary">
                    {' '}
                    {t('shell.keys.desktop_only')}
                  </Typography.Text>
                )}
              </>
            ),
          },
        ]}
      />
    </Modal>
  );
}
