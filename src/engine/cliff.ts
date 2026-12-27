import { mean, sampleSd } from "./metrics";
import type { Method, RunResult } from "./types";

/**
 * Memory Cliff Detector: aggregation over seeds, a documented change-detection
 * rule, and a minimum-budget estimate. Nothing here trains a model; every
 * function works only on measured run results.
 */

export interface Stat {
  mean: number;
  /** Sample standard deviation across seeds (0 when there is one seed). */
  sd: number;
  n: number;
}

export interface BudgetPoint {
  budget: number;
  n: number;
  retention: Stat;
  forgetting: Stat;
  newLearning: Stat;
  avgAccuracy: Stat;
  learningAccuracy: Stat;
  /** Mean number of examples held in memory at the end of the run. */
  storedExamples: number;
  /** Mean number of examples used per task for EWC importance estimation. */
  fisherSamples: number;
}

function stat(values: number[]): Stat {
  return { mean: mean(values), sd: sampleSd(values), n: values.length };
}

export function aggregateByBudget(runs: readonly RunResult[], method: Method): BudgetPoint[] {
  const groups = new Map<number, RunResult[]>();
  for (const r of runs) {
    if (r.config.method !== method) continue;
    const list = groups.get(r.config.memoryBudget) ?? [];
    list.push(r);
    groups.set(r.config.memoryBudget, list);
  }
  return [...groups.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([budget, rs]) => ({
      budget,
      n: rs.length,
      retention: stat(rs.map((r) => r.retention)),
      forgetting: stat(rs.map((r) => r.avgForgetting)),
      newLearning: stat(rs.map((r) => r.newLearning)),
      avgAccuracy: stat(rs.map((r) => r.avgAccuracy)),
      learningAccuracy: stat(rs.map((r) => r.learningAccuracy)),
      storedExamples: mean(rs.map((r) => r.storedExamples)),
      fisherSamples: mean(rs.map((r) => mean(r.fisherSamplesPerTask.slice(0, -1)))),
    }));
}

/** Rule constants (documented on the Methodology page). */
export const CLIFF_DOMINANCE_SHARE = 0.5;
export const CLIFF_NOISE_MULTIPLIER = 2;
export const CLIFF_MIN_BUDGETS = 3;

export interface CliffStep {
  lowBudget: number;
  highBudget: number;
  /** Retention at the higher budget minus retention at the lower budget. */
  drop: number;
  /** 2 x standard error of the difference, or null with a single seed. */
  noiseBand: number | null;
  meetsSize: boolean;
  meetsDominance: boolean;
  /** null when noise cannot be assessed (single seed). */
  meetsNoise: boolean | null;
}

export interface CliffFinding {
  status: "cliff" | "none" | "insufficient";
  steps: CliffStep[];
  /** Highest minus lowest mean retention across the tested budgets. */
  range: number;
  /** The step identified as the cliff, when status is "cliff". */
  cliff: CliffStep | null;
  /** True when every budget in the cliff step had at least two seeds. */
  replicated: boolean;
  explanation: string;
}

const pp = (v: number) => `${(v * 100).toFixed(1)} pp`;

/**
 * Change-detection rule. Budgets are sorted ascending and adjacent budgets are
 * compared. The largest single-step loss of retention (moving to the smaller
 * budget) is called a cliff only if ALL of these hold:
 *   1. size:      the loss is at least `threshold`;
 *   2. dominance: the loss is at least half of the total retention range,
 *                 i.e. the decline is concentrated in one step, not gradual;
 *   3. noise:     with two or more seeds, the loss exceeds twice the standard
 *                 error of the difference between the two budgets.
 */
export function detectCliff(points: readonly BudgetPoint[], threshold: number): CliffFinding {
  if (points.length < CLIFF_MIN_BUDGETS) {
    return {
      status: "insufficient",
      steps: [],
      range: 0,
      cliff: null,
      replicated: false,
      explanation: `At least ${CLIFF_MIN_BUDGETS} memory budgets are needed to tell a sharp drop from a gradual one; this experiment tested ${points.length}.`,
    };
  }
  const means = points.map((p) => p.retention.mean);
  const range = Math.max(...means) - Math.min(...means);
  const steps: CliffStep[] = [];
  for (let k = 1; k < points.length; k++) {
    const lo = points[k - 1]!;
    const hi = points[k]!;
    const drop = hi.retention.mean - lo.retention.mean;
    const replicated = lo.n >= 2 && hi.n >= 2;
    const noiseBand = replicated
      ? CLIFF_NOISE_MULTIPLIER *
        Math.sqrt(lo.retention.sd ** 2 / lo.n + hi.retention.sd ** 2 / hi.n)
      : null;
    steps.push({
      lowBudget: lo.budget,
      highBudget: hi.budget,
      drop,
      noiseBand,
      meetsSize: drop >= threshold,
      meetsDominance: range > 0 && drop >= CLIFF_DOMINANCE_SHARE * range,
      meetsNoise: noiseBand === null ? null : drop > noiseBand,
    });
  }
  let largest = steps[0]!;
  for (const s of steps) if (s.drop > largest.drop) largest = s;
  const span = `between ${largest.lowBudget} and ${largest.highBudget} examples`;

  if (range === 0) {
    return {
      status: "none",
      steps,
      range,
      cliff: null,
      replicated: false,
      explanation:
        "No clear cliff found: retention was identical at every tested budget, so memory had no measurable effect.",
    };
  }
  if (!largest.meetsSize) {
    return {
      status: "none",
      steps,
      range,
      cliff: null,
      replicated: false,
      explanation: `No clear cliff found: the largest single-step loss of retention was ${pp(largest.drop)} (${span}), below the ${pp(threshold)} threshold.`,
    };
  }
  if (!largest.meetsDominance) {
    return {
      status: "none",
      steps,
      range,
      cliff: null,
      replicated: false,
      explanation: `No clear cliff found: retention changed by ${pp(range)} overall, but the largest step (${pp(largest.drop)}, ${span}) is less than half of that. The decline is gradual rather than concentrated at one budget.`,
    };
  }
  if (largest.meetsNoise === false) {
    return {
      status: "none",
      steps,
      range,
      cliff: null,
      replicated: false,
      explanation: `No clear cliff found: the largest step (${pp(largest.drop)}, ${span}) does not exceed seed-to-seed variation (2 × standard error = ${pp(largest.noiseBand ?? 0)}).`,
    };
  }
  const replicated = largest.meetsNoise === true;
  return {
    status: "cliff",
    steps,
    range,
    cliff: largest,
    replicated,
    explanation: replicated
      ? `Memory cliff detected ${span}: mean retention falls by ${pp(largest.drop)} when the budget is reduced from ${largest.highBudget} to ${largest.lowBudget}. This step is ${Math.round((largest.drop / range) * 100)}% of the total change across budgets and exceeds seed-to-seed variation (2 × standard error = ${pp(largest.noiseBand ?? 0)}).`
      : `Candidate memory cliff ${span}: retention falls by ${pp(largest.drop)} when the budget is reduced from ${largest.highBudget} to ${largest.lowBudget} (${Math.round((largest.drop / range) * 100)}% of the total change). Only one seed was run, so this could not be checked against seed-to-seed variation; repeat with more seeds before relying on it.`,
  };
}

export interface MinBudgetFinding {
  status: "found" | "met_at_lowest" | "not_reached" | "non_monotonic" | "insufficient";
  /** Smallest tested budget that meets the target (and so does every larger one). */
  budget: number | null;
  /** Largest tested budget below `budget` that failed the target. */
  failingBelow: number | null;
  explanation: string;
}

/**
 * Smallest tested budget whose mean retention meets the target, provided every
 * larger tested budget meets it too. Never extrapolates beyond tested budgets.
 */
export function estimateMinBudget(
  points: readonly BudgetPoint[],
  target: number,
): MinBudgetFinding {
  const t = `${(target * 100).toFixed(0)}%`;
  if (points.length === 0) {
    return {
      status: "insufficient",
      budget: null,
      failingBelow: null,
      explanation: "No results are available for this method.",
    };
  }
  const meets = points.map((p) => p.retention.mean >= target);
  if (!meets.some(Boolean)) {
    const best = points.reduce((a, b) => (b.retention.mean > a.retention.mean ? b : a));
    return {
      status: "not_reached",
      budget: null,
      failingBelow: null,
      explanation: `Insufficient evidence: no tested budget reached ${t} retention (best was ${(best.retention.mean * 100).toFixed(1)}% at ${best.budget} examples). A minimum budget cannot be estimated from these results.`,
    };
  }
  let firstStable = points.length;
  for (let k = points.length - 1; k >= 0; k--) {
    if (meets[k]) firstStable = k;
    else break;
  }
  if (firstStable === points.length) {
    return {
      status: "non_monotonic",
      budget: null,
      failingBelow: null,
      explanation: `Inconclusive: some smaller budgets reached ${t} retention but the largest tested budget did not, so retention does not rise consistently with memory in these results.`,
    };
  }
  const point = points[firstStable]!;
  const metBelow = meets.slice(0, firstStable).some(Boolean);
  if (firstStable === 0) {
    return {
      status: "met_at_lowest",
      budget: point.budget,
      failingBelow: null,
      explanation:
        points.length === 1
          ? `The single tested budget (${point.budget} examples) meets the ${t} target. Whether a smaller budget would also meet it was not tested.`
          : `Every tested budget meets the ${t} target, including the smallest (${point.budget} examples). The minimum is therefore at most ${point.budget}; a lower bound was not established.`,
    };
  }
  const below = points[firstStable - 1]!;
  return {
    status: "found",
    budget: point.budget,
    failingBelow: below.budget,
    explanation:
      `Estimated minimum: ${point.budget} examples is the smallest tested budget from which mean retention stays at or above ${t} (${(point.retention.mean * 100).toFixed(1)}%). The next smaller tested budget, ${below.budget}, reached ${(below.retention.mean * 100).toFixed(1)}%, so the true minimum lies above ${below.budget} and at most ${point.budget}.` +
      (metBelow
        ? " Note: an even smaller budget also met the target once, so the relationship is not strictly increasing."
        : ""),
  };
}
