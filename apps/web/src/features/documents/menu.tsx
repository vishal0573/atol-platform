import { FolderOpenOutlined } from '@ant-design/icons';
import type { MenuEntry } from '@/app/menu';

export const DOCUMENT_MENU_CHILDREN: MenuEntry[] = [
  {
    key: 'documents',
    path: '/documents',
    labelKey: 'documents.nav',
    icon: <FolderOpenOutlined />,
    perm: ['docs.manage'],
  },
];
