export const COMPLETE_AT = 90;

export interface ProgressState {
  percent: number;
  completed: boolean;
  durationSeconds: number;
}
export interface ProgressInput {
  positionSeconds: number;
  durationSeconds: number;
  completed?: boolean;
}

/** Progress only moves forward. Reaching 90% counts as done, and done stays done. */
export function computeProgress(prev: ProgressState | null, i: ProgressInput) {
  const duration = i.durationSeconds > 0 ? Math.floor(i.durationSeconds) : (prev?.durationSeconds ?? 0);
  const rawPosition = Math.max(0, Math.floor(i.positionSeconds));
  const position = duration > 0 ? Math.min(rawPosition, duration) : rawPosition;
  const seen = duration > 0 ? Math.min(100, Math.round((position / duration) * 1000) / 10) : 0;
  const explicit = i.completed === true;
  const percent = Math.max(prev?.percent ?? 0, explicit ? 100 : seen);
  const completed = (prev?.completed ?? false) || explicit || percent >= COMPLETE_AT;
  return { positionSeconds: position, durationSeconds: duration, percent, completed };
}
