export type FileProblem = 'type' | 'size' | 'empty';

export interface FileRule {
  /** Lower-case extensions with the dot, e.g. `.pdf`. */
  exts: readonly string[];
  maxMb: number;
}

/** Checks a picked file against the same type and size rules the API enforces (the API still sniffs the content). */
export function checkFile(
  file: { name: string; size: number },
  rule: FileRule,
): FileProblem | null {
  const dot = file.name.lastIndexOf('.');
  const ext = dot >= 0 ? file.name.slice(dot).toLowerCase() : '';
  if (!rule.exts.includes(ext)) return 'type';
  if (file.size <= 0) return 'empty';
  if (file.size > rule.maxMb * 1_048_576) return 'size';
  return null;
}

export const formatBytes = (n: number): string =>
  n >= 1_048_576 ? `${(n / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
