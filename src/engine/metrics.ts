/** Pure metric calculations on a task-by-task accuracy matrix. */

export interface ContinualMetrics {
  avgAccuracyPerStep: number[];
  avgAccuracy: number;
  forgettingPerTask: number[];
  avgForgetting: number;
  retentionPerTask: number[];
  retention: number;
  newLearning: number;
  learningAccuracy: number;
}

export function mean(values: readonly number[]): number {
  if (values.length === 0) return 0;
  let s = 0;
  for (const v of values) s += v;
  return s / values.length;
}

/** Sample standard deviation (n − 1). Returns 0 for fewer than two values. */
export function sampleSd(values: readonly number[]): number {
  if (values.length < 2) return 0;
  const m = mean(values);
  let s = 0;
  for (const v of values) s += (v - m) * (v - m);
  return Math.sqrt(s / (values.length - 1));
}

/**
 * acc[i][j] = accuracy on task j after training on task i (T x T).
 * Requires at least two tasks, otherwise forgetting and retention are undefined.
 */
export function computeMetrics(acc: readonly (readonly number[])[]): ContinualMetrics {
  const T = acc.length;
  if (T < 2) throw new Error("At least two sequential tasks are needed to measure forgetting.");
  const at = (i: number, j: number): number => {
    const v = acc[i]?.[j];
    if (v === undefined) throw new Error("Accuracy matrix is incomplete.");
    return v;
  };
  const avgAccuracyPerStep: number[] = [];
  for (let i = 0; i < T; i++) {
    const row: number[] = [];
    for (let j = 0; j <= i; j++) row.push(at(i, j));
    avgAccuracyPerStep.push(mean(row));
  }
  const forgettingPerTask: number[] = [];
  const retentionPerTask: number[] = [];
  for (let j = 0; j < T - 1; j++) {
    let best = -Infinity;
    for (let i = j; i < T - 1; i++) best = Math.max(best, at(i, j));
    const final = at(T - 1, j);
    forgettingPerTask.push(best - final);
    const learned = at(j, j);
    retentionPerTask.push(learned > 0 ? final / learned : 0);
  }
  const diag: number[] = [];
  for (let j = 0; j < T; j++) diag.push(at(j, j));
  return {
    avgAccuracyPerStep,
    avgAccuracy: avgAccuracyPerStep[T - 1] ?? 0,
    forgettingPerTask,
    avgForgetting: mean(forgettingPerTask),
    retentionPerTask,
    retention: mean(retentionPerTask),
    newLearning: at(T - 1, T - 1),
    learningAccuracy: mean(diag),
  };
}
