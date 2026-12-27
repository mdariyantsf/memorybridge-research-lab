/** Shared, serialisable types for the MemoryBridge research engine. */

export type Method = "naive" | "replay" | "ewc";

export const METHODS: readonly Method[] = ["naive", "replay", "ewc"] as const;

export const METHOD_LABEL: Record<Method, string> = {
  naive: "Naive sequential",
  replay: "Experience replay",
  ewc: "EWC-style consolidation",
};

export const METHOD_SHORT: Record<Method, string> = {
  naive: "Naive",
  replay: "Replay",
  ewc: "EWC",
};

/** Configuration of one training run (one method, one memory budget, one seed). */
export interface RunConfig {
  method: Method;
  /** Replay: buffer capacity (examples). EWC: examples available for importance estimation per finished task. Naive: unused. */
  memoryBudget: number;
  numTasks: number;
  epochs: number;
  learningRate: number;
  seed: number;
  ewcLambda: number;
}

/** Measured outcome of one training run. Every number is computed from the trained model. */
export interface RunResult {
  config: RunConfig;
  /** accMatrix[i][j] = test accuracy (0..1) on task j after training on task i. */
  accMatrix: number[][];
  /** Mean test accuracy over tasks 0..i after training on task i. */
  avgAccuracyPerStep: number[];
  /** Final mean accuracy over all tasks. */
  avgAccuracy: number;
  /** For each earlier task j: best accuracy recorded before the final task minus final accuracy. */
  forgettingPerTask: number[];
  avgForgetting: number;
  /** For each earlier task j: final accuracy / accuracy right after learning task j. */
  retentionPerTask: number[];
  retention: number;
  /** Accuracy on the last task right after learning it. */
  newLearning: number;
  /** Mean of accMatrix[j][j]: how well each task was learned when it was trained. */
  learningAccuracy: number;
  memoryCapacity: number;
  /** Examples held in the replay buffer after each task (always 0 for naive and EWC). */
  storedExamplesPerStep: number[];
  storedExamples: number;
  /** Stored examples per source task at the end of the run. */
  bufferComposition: number[];
  /** EWC only: examples used to estimate parameter importance after each task. */
  fisherSamplesPerTask: number[];
  /** Number of trainable parameters. */
  paramCount: number;
  /** L2 distance between the parameter vector before and after training on each task. */
  paramDeltaPerTask: number[];
  /** Mean training loss per epoch, per task. */
  lossHistory: number[][];
  durationMs: number;
}

export type ExperimentKind = "single" | "sweep";

export interface ExperimentSpec {
  kind: ExperimentKind;
  name: string;
  methods: Method[];
  budgets: number[];
  /** Number of seeds per (method, budget): seed, seed+1, ... */
  replicates: number;
  numTasks: number;
  epochs: number;
  learningRate: number;
  seed: number;
  ewcLambda: number;
  /** Retention target as a fraction (0..1). */
  retentionTarget: number;
  /** Minimum drop in retention (fraction) between adjacent budgets to call a cliff. */
  cliffThreshold: number;
}

export interface ExperimentRecord {
  id: string;
  createdAt: string;
  engineVersion: string;
  spec: ExperimentSpec;
  runs: RunResult[];
  durationMs: number;
}

export interface EpochProgress {
  taskIndex: number;
  epoch: number;
  loss: number;
}
