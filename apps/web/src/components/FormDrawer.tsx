import { Drawer } from 'antd';
import type { ReactNode } from 'react';
import { useBp } from '@/hooks/useBp';

export interface FormDrawerProps {
  open: boolean;
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
}

/** Side panel for create/edit forms: 560 on lg/xl, 480 on md, full screen below (design 08 s1.2). */
export function FormDrawer({ open, title, onClose, children }: FormDrawerProps) {
  const bp = useBp();
  const width = bp === 'xl' || bp === 'lg' ? 560 : bp === 'md' ? 480 : '100%';
  return (
    <Drawer open={open} title={title} onClose={onClose} width={width} destroyOnHidden>
      {children}
    </Drawer>
  );
}
