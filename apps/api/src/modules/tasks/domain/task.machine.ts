import type { TaskStatus } from '@prisma/client';
import { StateMachine } from '../../requirements/domain/transitions';

export type TaskAction = 'acknowledge' | 'pause' | 'resume' | 'complete' | 'cancel';

/**
 * Task status machine (docs/product/04 section 1.6). `resume` goes back to ACKNOWLEDGED when the task was
 * acknowledged before the pause, otherwise to OPEN; the caller passes the wanted target.
 */
export const TASK_MACHINE = new StateMachine<TaskStatus, TaskAction>('Task', {
  OPEN: {
    acknowledge: 'ACKNOWLEDGED',
    pause: 'PAUSED',
    complete: 'COMPLETED',
    cancel: 'CANCELLED',
  },
  ACKNOWLEDGED: { pause: 'PAUSED', complete: 'COMPLETED', cancel: 'CANCELLED' },
  PAUSED: { resume: ['OPEN', 'ACKNOWLEDGED'], cancel: 'CANCELLED' },
  COMPLETED: {},
  CANCELLED: {},
});

export const ACTIVE_TASK: readonly TaskStatus[] = ['OPEN', 'ACKNOWLEDGED', 'PAUSED'];
/** Statuses in which the clocks run (a paused task has no pending jobs). */
export const RUNNING_TASK: readonly TaskStatus[] = ['OPEN', 'ACKNOWLEDGED'];
