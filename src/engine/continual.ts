import {
  generateBenchmark,
  INPUT_DIM,
  MAX_TASKS,
  MIN_TASKS,
  NUM_CLASSES,
  type Dataset,
} from "./benchmark";
import { computeMetrics } from "./metrics";
import { MLP } from "./mlp";
import { sampleWithoutReplacement, shuffleInPlace, stream, type Rng } from "./rng";
import type { EpochProgress, RunConfig, RunResult } from "./types";

export const HIDDEN_LAYERS: readonly number[] = [32, 32];
export const LAYER_SIZES: readonly number[] = [INPUT_DIM, ...HIDDEN_LAYERS, NUM_CLASSES];
export const BATCH_SIZE = 16;
export const MAX_MEMORY_BUDGET = 1000;
export const ENGINE_VERSION = "1.0.0";

const INIT_STREAM = 1;
const SHUFFLE_STREAM = 100;
const REPLAY_STREAM = 200;
const BUFFER_STREAM = 300;
const FISHER_STREAM = 400;

export function validateRunConfig(c: RunConfig): string[] {
  const errors: string[] = [];
  const isInt = (v: number) => Number.isFinite(v) && Math.floor(v) === v;
  if (c.method !== "naive" && c.method !== "replay" && c.method !== "ewc")
    errors.push("Unknown learning method.");
  if (!isInt(c.memoryBudget) || c.memoryBudget < 0 || c.memoryBudget > MAX_MEMORY_BUDGET)
    errors.push(`Memory budget must be a whole number from 0 to ${MAX_MEMORY_BUDGET}.`);
  if (!isInt(c.numTasks) || c.numTasks < MIN_TASKS || c.numTasks > MAX_TASKS)
    errors.push(`Number of tasks must be a whole number from ${MIN_TASKS} to ${MAX_TASKS}.`);
  if (!isInt(c.epochs) || c.epochs < 1 || c.epochs > 200)
    errors.push("Training epochs must be a whole number from 1 to 200.");
  if (!Number.isFinite(c.learningRate) || c.learningRate <= 0 || c.learningRate > 1)
    errors.push("Learning rate must be greater than 0 and at most 1.");
  if (!isInt(c.seed) || c.seed < 0 || c.seed > 2147483647)
    errors.push("Random seed must be a whole number from 0 to 2147483647.");
  if (!Number.isFinite(c.ewcLambda) || c.ewcLambda < 0 || c.ewcLambda > 1e6)
    errors.push("EWC strength must be between 0 and 1,000,000.");
  return errors;
}

export interface StoredExample {
  x: Float64Array;
  y: number;
  task: number;
}

/**
 * Bounded replay memory. After each task the capacity is split evenly between
 * all tasks seen so far. Earlier tasks can only be thinned from what is already
 * stored: the original training data of an earlier task is never read again.
 */
export class ReplayBuffer {
  readonly capacity: number;
  private items: StoredExample[] = [];

  constructor(capacity: number) {
    this.capacity = Math.max(0, Math.floor(capacity));
  }

  get size(): number {
    return this.items.length;
  }

  get examples(): readonly StoredExample[] {
    return this.items;
  }

  composition(numTasks: number): number[] {
    const counts = new Array<number>(numTasks).fill(0);
    for (const it of this.items) counts[it.task] = (counts[it.task] ?? 0) + 1;
    return counts;
  }

  /** Stores examples of the task that was just learned and thins earlier tasks to make room. */
  addTask(train: Dataset, taskIndex: number, rng: Rng): void {
    if (this.capacity === 0) return;
    const tasksSeen = taskIndex + 1;
    const base = Math.floor(this.capacity / tasksSeen);
    const extra = this.capacity % tasksSeen;
    const next: StoredExample[] = [];
    for (let t = 0; t < taskIndex; t++) {
      const quota = base + (t < extra ? 1 : 0);
      const existing = this.items.filter((it) => it.task === t);
      const keep = sampleWithoutReplacement(existing.length, quota, rng);
      for (const k of keep) next.push(existing[k]!);
    }
    const quotaNew = base + (taskIndex < extra ? 1 : 0);
    const picks = sampleWithoutReplacement(train.n, quotaNew, rng);
    for (const k of picks) {
      next.push({
        x: train.x.slice(k * train.dim, (k + 1) * train.dim),
        y: train.y[k]!,
        task: taskIndex,
      });
    }
    if (next.length > this.capacity) throw new Error("Replay buffer exceeded its capacity.");
    this.items = next;
  }
}

/**
 * Diagonal empirical Fisher information: the mean squared gradient of the
 * log-likelihood of the true label, over at most `maxSamples` training
 * examples of the task. The result is divided by its largest entry so the
 * regularisation strength has the same meaning for every task.
 */
export function estimateDiagonalFisher(
  model: MLP,
  data: Dataset,
  maxSamples: number,
  rng: Rng,
): { fisher: Float64Array; samples: number } {
  const P = model.paramCount;
  const fisher = new Float64Array(P);
  const picks = sampleWithoutReplacement(data.n, Math.max(0, Math.floor(maxSamples)), rng);
  const n = picks.length;
  if (n === 0) return { fisher, samples: 0 };
  const g = new Float64Array(P);
  for (const k of picks) {
    g.fill(0);
    model.accumulateGradient(data.x, k * data.dim, data.y[k]!, g, 1);
    for (let i = 0; i < P; i++) fisher[i] = fisher[i]! + (g[i]! * g[i]!) / n;
  }
  let max = 0;
  for (let i = 0; i < P; i++) if (fisher[i]! > max) max = fisher[i]!;
  if (max > 0) for (let i = 0; i < P; i++) fisher[i] = fisher[i]! / max;
  return { fisher, samples: n };
}

export function evaluateAccuracy(model: MLP, data: Dataset): number {
  let correct = 0;
  for (let k = 0; k < data.n; k++) {
    if (model.predict(data.x, k * data.dim) === data.y[k]) correct++;
  }
  return correct / data.n;
}

/**
 * Runs one complete continual-learning experiment: trains one network on the
 * tasks in order and measures test accuracy on every task after each one.
 */
export function runContinual(
  config: RunConfig,
  onEpoch?: (progress: EpochProgress) => void,
): RunResult {
  const errors = validateRunConfig(config);
  if (errors.length > 0) throw new Error(errors.join(" "));
  const started = Date.now();
  const { method, numTasks, epochs, learningRate: lr, seed } = config;
  const tasks = generateBenchmark(seed, numTasks);
  const model = new MLP(LAYER_SIZES, stream(seed, INIT_STREAM));
  const P = model.paramCount;
  const theta = model.params;
  const grad = new Float64Array(P);

  const buffer = new ReplayBuffer(method === "replay" ? config.memoryBudget : 0);
  const replayRng = stream(seed, REPLAY_STREAM);
  const bufferRng = stream(seed, BUFFER_STREAM);

  // EWC: the sum of quadratic penalties over finished tasks only needs
  // sum_k F_k and sum_k F_k * theta*_k (per parameter).
  const fisherSum = new Float64Array(P);
  const fisherAnchor = new Float64Array(P);
  let ewcActive = false;
  const lambda = method === "ewc" ? config.ewcLambda : 0;

  const accMatrix: number[][] = [];
  const lossHistory: number[][] = [];
  const paramDeltaPerTask: number[] = [];
  const storedExamplesPerStep: number[] = [];
  const fisherSamplesPerTask: number[] = [];

  for (let t = 0; t < numTasks; t++) {
    const train = tasks[t]!.train;
    const before = theta.slice();
    const order = new Int32Array(train.n);
    for (let i = 0; i < train.n; i++) order[i] = i;
    const shuffleRng = stream(seed, SHUFFLE_STREAM + t);
    const taskLosses: number[] = [];

    for (let e = 0; e < epochs; e++) {
      shuffleInPlace(order, shuffleRng);
      let lossSum = 0;
      for (let start = 0; start < train.n; start += BATCH_SIZE) {
        const end = Math.min(start + BATCH_SIZE, train.n);
        const b = end - start;
        grad.fill(0);
        for (let k = start; k < end; k++) {
          const idx = order[k]!;
          lossSum += model.accumulateGradient(train.x, idx * train.dim, train.y[idx]!, grad, 1 / b);
        }
        if (buffer.size > 0) {
          const r = Math.min(BATCH_SIZE, buffer.size);
          const picks = sampleWithoutReplacement(buffer.size, r, replayRng);
          const mem = buffer.examples;
          for (const k of picks) {
            const ex = mem[k]!;
            model.accumulateGradient(ex.x, 0, ex.y, grad, 1 / r);
          }
        }
        if (ewcActive && lambda > 0) {
          // Semi-implicit step on  L_task + (lambda/2) * sum_k F_k (theta - theta*_k)^2.
          // The penalty is solved exactly inside the step, so it stays stable for any lambda.
          const c = lr * lambda;
          for (let i = 0; i < P; i++) {
            theta[i] =
              (theta[i]! - lr * grad[i]! + c * fisherAnchor[i]!) / (1 + c * fisherSum[i]!);
          }
        } else {
          for (let i = 0; i < P; i++) theta[i] = theta[i]! - lr * grad[i]!;
        }
      }
      const epochLoss = lossSum / train.n;
      if (!Number.isFinite(epochLoss)) {
        throw new Error(
          "Training diverged (the loss is no longer a finite number). Try a smaller learning rate.",
        );
      }
      taskLosses.push(epochLoss);
      onEpoch?.({ taskIndex: t, epoch: e, loss: epochLoss });
    }

    let delta = 0;
    for (let i = 0; i < P; i++) delta += (theta[i]! - before[i]!) ** 2;
    paramDeltaPerTask.push(Math.sqrt(delta));
    lossHistory.push(taskLosses);

    if (method === "replay") buffer.addTask(train, t, bufferRng);
    storedExamplesPerStep.push(buffer.size);

    if (method === "ewc") {
      const { fisher, samples } = estimateDiagonalFisher(
        model,
        train,
        config.memoryBudget,
        stream(seed, FISHER_STREAM + t),
      );
      fisherSamplesPerTask.push(samples);
      if (samples > 0) {
        for (let i = 0; i < P; i++) {
          fisherSum[i] = fisherSum[i]! + fisher[i]!;
          fisherAnchor[i] = fisherAnchor[i]! + fisher[i]! * theta[i]!;
        }
        ewcActive = true;
      }
    } else {
      fisherSamplesPerTask.push(0);
    }

    accMatrix.push(tasks.map((task) => evaluateAccuracy(model, task.test)));
  }

  const metrics = computeMetrics(accMatrix);
  return {
    config: { ...config },
    accMatrix,
    ...metrics,
    memoryCapacity: method === "naive" ? 0 : config.memoryBudget,
    storedExamplesPerStep,
    storedExamples: buffer.size,
    bufferComposition: buffer.composition(numTasks),
    fisherSamplesPerTask,
    paramCount: P,
    paramDeltaPerTask,
    lossHistory,
    durationMs: Date.now() - started,
  };
}
