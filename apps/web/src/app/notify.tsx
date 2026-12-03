import { App } from 'antd';
import type { MessageInstance } from 'antd/es/message/interface';
import { useEffect } from 'react';

let instance: MessageInstance | null = null;

/**
 * Toast bridge: lets non-React code (axios, query cache) show themed AntD toasts.
 * `key` makes AntD update an existing toast instead of stacking a duplicate.
 */
export const notify = {
  error: (content: string, key?: string) => instance?.error({ content, key }),
  success: (content: string, key?: string) => instance?.success({ content, key }),
  info: (content: string, key?: string) => instance?.info({ content, key }),
  warning: (content: string, key?: string) => instance?.warning({ content, key }),
};

/** Mount once inside <AntdApp>. */
export function NotifyBridge() {
  const { message } = App.useApp();
  useEffect(() => {
    instance = message;
    return () => {
      if (instance === message) instance = null;
    };
  }, [message]);
  return null;
}
