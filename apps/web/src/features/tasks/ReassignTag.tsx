import { StatusChip } from '@/components/StatusChip';
import type { Task } from './api';

/** "Needs reassignment" overlay (master status table: task_flag). Shown beside the task status, never in place of it. */
export function ReassignTag({ task }: { task: Pick<Task, 'reassignFlaggedAt'> }) {
  if (!task.reassignFlaggedAt) return null;
  return <StatusChip entity="task_flag" status="needs_reassignment" />;
}
