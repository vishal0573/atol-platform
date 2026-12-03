import { Tag } from 'antd';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { STATUS_MAP, statusColours } from '@/theme';
import { STATUS_ICONS } from '@/theme/statusIcons';
import type { Task } from './api';

export type TimerState = 'on_track' | 'due_soon' | 'overdue';

/** Seconds left now, counted down from the server snapshot (`remainingSec` at fetch time). */
export function useRemaining(remainingSec: number | null | undefined, fetchedAt: number) {
  const [now, setNow] = useState(() => Date.now());
  const running = remainingSec !== null && remainingSec !== undefined;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, [running]);
  if (!running) return null;
  return Math.round((remainingSec as number) - (now - fetchedAt) / 1000);
}

/** `2h 15m`, `45m`, `under 1m`; the sign is carried by the chip text, not here. */
export function useDurationText() {
  const { t } = useTranslation();
  return (sec: number): string => {
    const abs = Math.abs(sec);
    const d = Math.floor(abs / 86400);
    const h = Math.floor((abs % 86400) / 3600);
    const m = Math.floor((abs % 3600) / 60);
    if (d > 0) return t('tasks.dur.dh', { d, h });
    if (h > 0) return t('tasks.dur.hm', { h, m });
    if (m > 0) return t('tasks.dur.m', { m });
    return t('tasks.dur.lt1');
  };
}

/** Due soon = under 25 percent of the allowed time left (master status table). */
export function timerState(task: Task, remaining: number | null): TimerState | null {
  if (remaining === null) return task.overdue ? 'overdue' : null;
  if (remaining <= 0 || task.overdue) return 'overdue';
  const total = (new Date(task.dueAt).getTime() - new Date(task.createdAt).getTime()) / 1000;
  return total > 0 && remaining / total < 0.25 ? 'due_soon' : 'on_track';
}

/** Countdown chip: colour + icon + text ("2h 10m left" / "Overdue by 1h 5m"). */
export function TimerChip({
  task,
  fetchedAt,
  which = 'due',
}: {
  task: Task;
  fetchedAt: number;
  which?: 'due' | 'ack';
}) {
  const { t } = useTranslation();
  const dur = useDurationText();
  const snapshot = which === 'ack' ? task.ackRemainingSec : task.remainingSec;
  const left = useRemaining(snapshot, fetchedAt);
  if (left === null) return null;
  const state: TimerState =
    which === 'ack' ? (left <= 0 ? 'overdue' : 'on_track') : (timerState(task, left) as TimerState);
  const def = STATUS_MAP.task_timer_chip[state];
  const c = statusColours[def.colour];
  const Icon = STATUS_ICONS[def.icon];
  const text =
    left <= 0
      ? t('tasks.timer.overdue_by', { dur: dur(left) })
      : t('tasks.timer.left', { dur: dur(left) });
  return (
    <Tag
      data-testid="timer-chip"
      data-state={state}
      icon={Icon ? <Icon /> : undefined}
      style={{
        background: c.tint,
        borderColor: c.solid,
        color: c.text,
        borderRadius: 999,
        fontWeight: state === 'overdue' ? 700 : 500,
        marginInlineEnd: 0,
        whiteSpace: 'normal',
      }}
    >
      {which === 'ack' ? `${t('tasks.timer.ack')}: ${text}` : text}
    </Tag>
  );
}
