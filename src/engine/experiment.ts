import { aggregateByBudget, detectCliff, estimateMinBudget } from "./cliff";
import type { BudgetPoint, CliffFinding, MinBudgetFinding } from "./cliff";
import { ENGINE_VERSION, MAX_MEMORY_BUDGET, validateRunConfig } from "./continual";
import { METHODS } from "./types";
import type { ExperimentRecord, ExperimentSpec, Method, RunConfig, RunResult } from "./types";

export const MAX_REPLICATES = 10;
export const MAX_BUDGETS = 12;

export function defaultSpec(kind: ExperimentSpec["kind"]): ExperimentSpec {
  return {
    kind,
    name: "",
    methods: [...METHODS],
    budgets: kind === "sweep" ? [0, 5, 10, 20, 50] : [20],
    replicates: kind === "sweep" ? 3 : 1,
    numTasks: 3,
    epochs: 30,
    learningRate: 0.1,
    seed: 42,
    ewcLambda: 500,
    retentionTarget: 0.9,
    cliffThreshold: 0.1,
  };
}

/** Parses "0, 5, 10" into a sorted list of unique budgets, or returns an error message. */
export function parseBudgets(text: string): { budgets: number[]; error: string | null } {
  const parts = text
    .split(/[\s,;]+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  if (parts.length === 0) return { budgets: [], error: "Enter at least one memory budget." };
  const values: number[] = [];
  for (const p of parts) {
    if (!/^\d+$/.test(p)) {
      return { budgets: [], error: `"${p}" is not a whole number of examples.` };
    }
    values.push(Number(p));
  }
  const budgets = [...new Set(values)].sort((a, b) => a - b);
  return { budgets, error: null };
}

export function validateSpec(spec: ExperimentSpec): string[] {
  const errors: string[] = [];
  if (spec.methods.length === 0) errors.push("Choose at least one learning method.");
  if (spec.budgets.length === 0) errors.push("Enter at least one memory budget.");
  if (spec.budgets.length > MAX_BUDGETS)
    errors.push(`Test at most ${MAX_BUDGETS} memory budgets in one experiment.`);
  if (spec.budgets.some((b) => b > MAX_MEMORY_BUDGET))
    errors.push(`Memory budgets must be at most ${MAX_MEMORY_BUDGET} examples.`);
  if (
    !Number.isFinite(spec.replicates) ||
    Math.floor(spec.replicates) !== spec.replicates ||
    spec.replicates < 1 ||
    spec.replicates > MAX_REPLICATES
  )
    errors.push(`Seeds per budget must be a whole number from 1 to ${MAX_REPLICATES}.`);
  if (
    !Number.isFinite(spec.retentionTarget) ||
    spec.retentionTarget <= 0 ||
    spec.retentionTarget > 1
  )
    errors.push("Retention target must be above 0% and at most 100%.");
  if (!Number.isFinite(spec.cliffThreshold) || spec.cliffThreshold <= 0 || spec.cliffThreshold > 1)
    errors.push("Cliff threshold must be above 0 and at most 100 percentage points.");
  const first = buildJobs({ ...spec, replicates: 1, budgets: spec.budgets.slice(0, 1) })[0];
  if (first) {
    for (const e of validateRunConfig(first)) if (!errors.includes(e)) errors.push(e);
  }
  return errors;
}

/** One job per (budget, method, seed). All methods share data, initial weights and batch order for a given seed. */
export function buildJobs(spec: ExperimentSpec): RunConfig[] {
  const jobs: RunConfig[] = [];
  for (const budget of spec.budgets) {
    for (const method of spec.methods) {
      for (let r = 0; r < spec.replicates; r++) {
        jobs.push({
          method,
          memoryBudget: budget,
          numTasks: spec.numTasks,
          epochs: spec.epochs,
          learningRate: spec.learningRate,
          seed: spec.seed + r,
          ewcLambda: spec.ewcLambda,
        });
      }
    }
  }
  return jobs;
}

export function autoName(spec: ExperimentSpec): string {
  const methods =
    spec.methods.length === METHODS.length ? "all methods" : spec.methods.join(" + ");
  return spec.kind === "sweep"
    ? `Cliff sweep · budgets ${spec.budgets.join("/")} · seed ${spec.seed}`
    : `Lab run · ${methods} · budget ${spec.budgets.join("/")} · seed ${spec.seed}`;
}

export function makeRecord(
  id: string,
  spec: ExperimentSpec,
  runs: RunResult[],
  durationMs: number,
): ExperimentRecord {
  const name = spec.name.trim() || autoName(spec);
  return {
    id,
    createdAt: new Date().toISOString(),
    engineVersion: ENGINE_VERSION,
    spec: { ...spec, name },
    runs,
    durationMs,
  };
}

export interface MethodAnalysis {
  method: Method;
  points: BudgetPoint[];
  cliff: CliffFinding;
  minBudget: MinBudgetFinding;
}

/** Derives every budget-level finding from the stored runs of one experiment. */
export function analyzeRecord(record: ExperimentRecord): MethodAnalysis[] {
  return record.spec.methods.map((method) => {
    const points = aggregateByBudget(record.runs, method);
    return {
      method,
      points,
      cliff: detectCliff(points, record.spec.cliffThreshold),
      minBudget: estimateMinBudget(points, record.spec.retentionTarget),
    };
  });
}

/** Mean accuracy matrix over the seeds of one (method, budget) cell. */
export function meanAccMatrix(runs: readonly RunResult[]): number[][] {
  const first = runs[0];
  if (!first) return [];
  return first.accMatrix.map((row, i) =>
    row.map((_, j) => {
      let s = 0;
      for (const r of runs) s += r.accMatrix[i]?.[j] ?? 0;
      return s / runs.length;
    }),
  );
}

export function runsFor(record: ExperimentRecord, method: Method, budget: number): RunResult[] {
  return record.runs.filter(
    (r) => r.config.method === method && r.config.memoryBudget === budget,
  );
}
