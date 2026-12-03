import type { ReactNode } from 'react';

/**
 * Search + filters on the left, primary action on the right. From 576px up it is one wrapping row; below that
 * every control is full width and stacked (rules in styles.css). Use it on every list screen.
 */
export function ListToolbar({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="list-toolbar">
      <div className="list-toolbar__filters">{children}</div>
      {action && <div className="list-toolbar__action">{action}</div>}
    </div>
  );
}
