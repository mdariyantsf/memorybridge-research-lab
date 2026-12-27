import { stream } from "./rng";

/**
 * Synthetic "context-cued boundaries" benchmark.
 *
 * Every task is a binary classification of points drawn uniformly from the
 * square [-1, 1] x [-1, 1]. Each task labels the SAME input space with a
 * different rule, and a one-hot context cue tells the network which rule is in
 * force. Because the rules disagree about most points, a network that
 * overwrites its shared weights loses the earlier rules.
 *
 * This is algorithmically generated research data. It is not a recording of
 * any biological system.
 */

export const MAX_TASKS = 5;
export const MIN_TASKS = 2;
export const POINT_DIM = 2;
export const INPUT_DIM = POINT_DIM + MAX_TASKS;
export const NUM_CLASSES = 2;
export const TRAIN_PER_TASK = 200;
export const TEST_PER_TASK = 200;

export interface TaskDef {
  name: string;
  rule: string;
  label: (x: number, y: number) => 0 | 1;
}

export const TASK_DEFS: readonly TaskDef[] = [
  { name: "Diagonal", rule: "class 1 if x + y > 0", label: (x, y) => (x + y > 0 ? 1 : 0) },
  {
    name: "Anti-diagonal",
    rule: "class 1 if x − y > 0",
    label: (x, y) => (x - y > 0 ? 1 : 0),
  },
  {
    name: "Quadrants (XOR)",
    rule: "class 1 if x · y > 0",
    label: (x, y) => (x * y > 0 ? 1 : 0),
  },
  {
    name: "Disc",
    rule: "class 1 if x² + y² < 0.64",
    label: (x, y) => (x * x + y * y < 0.64 ? 1 : 0),
  },
  {
    name: "Sine wave",
    rule: "class 1 if y > 0.6 · sin(πx)",
    label: (x, y) => (y > 0.6 * Math.sin(Math.PI * x) ? 1 : 0),
  },
];

export interface Dataset {
  n: number;
  dim: number;
  /** Row-major inputs, n * dim values. */
  x: Float64Array;
  y: Uint8Array;
}

export interface TaskData {
  index: number;
  def: TaskDef;
  train: Dataset;
  test: Dataset;
}

const TRAIN_STREAM = 1000;
const TEST_STREAM = 2000;

function generateSplit(seed: number, streamId: number, taskIndex: number, n: number): Dataset {
  const def = TASK_DEFS[taskIndex];
  if (!def) throw new Error(`Unknown task index ${taskIndex}.`);
  const rng = stream(seed, streamId + taskIndex);
  const x = new Float64Array(n * INPUT_DIM);
  const y = new Uint8Array(n);
  for (let k = 0; k < n; k++) {
    const px = rng() * 2 - 1;
    const py = rng() * 2 - 1;
    const o = k * INPUT_DIM;
    x[o] = px;
    x[o + 1] = py;
    x[o + POINT_DIM + taskIndex] = 1; // context cue
    y[k] = def.label(px, py);
  }
  return { n, dim: INPUT_DIM, x, y };
}

/** Train and test sets come from separate random streams, so no test point is ever trained on. */
export function generateTask(seed: number, taskIndex: number): TaskData {
  const def = TASK_DEFS[taskIndex];
  if (!def) throw new Error(`Unknown task index ${taskIndex}.`);
  return {
    index: taskIndex,
    def,
    train: generateSplit(seed, TRAIN_STREAM, taskIndex, TRAIN_PER_TASK),
    test: generateSplit(seed, TEST_STREAM, taskIndex, TEST_PER_TASK),
  };
}

export function generateBenchmark(seed: number, numTasks: number): TaskData[] {
  const tasks: TaskData[] = [];
  for (let t = 0; t < numTasks; t++) tasks.push(generateTask(seed, t));
  return tasks;
}
