import { describe, expect, it } from "vitest";
import { generateBenchmark, INPUT_DIM, TEST_PER_TASK, TRAIN_PER_TASK } from "@/engine/benchmark";
import { aggregateByBudget, detectCliff, estimateMinBudget, type BudgetPoint } from "@/engine/cliff";
import {
  estimateDiagonalFisher,
  LAYER_SIZES,
  ReplayBuffer,
  runContinual,
  validateRunConfig,
} from "@/engine/continual";
import { buildJobs, defaultSpec, makeRecord, parseBudgets, validateSpec } from "@/engine/experiment";
import { recordsToCsv, recordToJson } from "@/engine/exports";
import { computeMetrics } from "@/engine/metrics";
import { MLP } from "@/engine/mlp";
import { buildReport } from "@/engine/report";
import { stream } from "@/engine/rng";
import type { RunConfig } from "@/engine/types";

const base: RunConfig = {
  method: "naive",
  memoryBudget: 20,
  numTasks: 3,
  epochs: 20,
  learningRate: 0.1,
  seed: 7,
  ewcLambda: 500,
};

function point(budget: number, mean: number, sd = 0, n = 1): BudgetPoint {
  const s = { mean, sd, n };
  return {
    budget,
    n,
    retention: s,
    forgetting: s,
    newLearning: s,
    avgAccuracy: s,
    learningAccuracy: s,
    storedExamples: budget,
    fisherSamples: 0,
  };
}

describe("neural network", () => {
  it("backpropagation matches a numerical gradient", () => {
    const model = new MLP([4, 6, 5, 3], stream(1, 1));
    const x = [0.3, -0.7, 0.9, 0.1];
    const grad = new Float64Array(model.paramCount);
    model.accumulateGradient(x, 0, 2, grad, 1);
    const loss = () => -Math.log(model.forward(x)[2]!);
    for (const i of [0, 5, 17, 30, 44, 60, model.paramCount - 1]) {
      const orig = model.params[i]!;
      model.params[i] = orig + 1e-5;
      const up = loss();
      model.params[i] = orig - 1e-5;
      const down = loss();
      model.params[i] = orig;
      expect(grad[i]!).toBeCloseTo((up - down) / 2e-5, 5);
    }
  });

  it("training changes the parameters and lowers the loss", () => {
    const r = runContinual(base);
    for (const d of r.paramDeltaPerTask) expect(d).toBeGreaterThan(0.1);
    for (const losses of r.lossHistory) expect(losses[losses.length - 1]!).toBeLessThan(losses[0]!);
    expect(r.accMatrix[0]![0]!).toBeGreaterThan(0.9);
  });
});

describe("benchmark", () => {
  it("is deterministic and keeps train and test sets separate", () => {
    const a = generateBenchmark(11, 3);
    const b = generateBenchmark(11, 3);
    expect(Array.from(a[1]!.train.x)).toEqual(Array.from(b[1]!.train.x));
    for (const task of a) {
      expect(task.train.n).toBe(TRAIN_PER_TASK);
      expect(task.test.n).toBe(TEST_PER_TASK);
      const seen = new Set<string>();
      for (let k = 0; k < task.train.n; k++)
        seen.add(`${task.train.x[k * INPUT_DIM]},${task.train.x[k * INPUT_DIM + 1]}`);
      for (let k = 0; k < task.test.n; k++)
        expect(seen.has(`${task.test.x[k * INPUT_DIM]},${task.test.x[k * INPUT_DIM + 1]}`)).toBe(
          false,
        );
    }
    expect(Array.from(a[0]!.test.x)).not.toEqual(Array.from(a[1]!.test.x));
  });
});

describe("learning methods", () => {
  it("same seed and configuration reproduce identical results", () => {
    const a = runContinual({ ...base, method: "replay" });
    const b = runContinual({ ...base, method: "replay" });
    expect(a.accMatrix).toEqual(b.accMatrix);
    expect(a.lossHistory).toEqual(b.lossHistory);
    const c = runContinual({ ...base, method: "replay", seed: 8 });
    expect(c.lossHistory).not.toEqual(a.lossHistory);
  });

  it("naive learning stores nothing and ignores budget and EWC strength", () => {
    const a = runContinual({ ...base, memoryBudget: 0, ewcLambda: 0 });
    const b = runContinual({ ...base, memoryBudget: 500, ewcLambda: 9999 });
    expect(a.storedExamplesPerStep).toEqual([0, 0, 0]);
    expect(a.fisherSamplesPerTask).toEqual([0, 0, 0]);
    expect(b.accMatrix).toEqual(a.accMatrix);
    expect(b.lossHistory).toEqual(a.lossHistory);
  });

  it("records old-task accuracy after later tasks and shows forgetting", () => {
    const r = runContinual(base);
    expect(r.accMatrix).toHaveLength(3);
    for (const row of r.accMatrix) expect(row).toHaveLength(3);
    expect(r.accMatrix[2]![0]!).toBeLessThan(r.accMatrix[0]![0]!);
    expect(r.avgForgetting).toBeGreaterThan(0);
  });

  it("replay never holds more examples than its budget", () => {
    for (const budget of [0, 1, 5, 10, 50, 1000]) {
      const r = runContinual({ ...base, method: "replay", memoryBudget: budget, epochs: 3 });
      for (const used of r.storedExamplesPerStep) expect(used).toBeLessThanOrEqual(budget);
      expect(r.storedExamples).toBe(Math.min(budget, 3 * TRAIN_PER_TASK));
      expect(r.bufferComposition.reduce((s, v) => s + v, 0)).toBe(r.storedExamples);
    }
  });

  it("replay buffer only keeps training examples and thins old tasks", () => {
    const tasks = generateBenchmark(3, 3);
    const buf = new ReplayBuffer(10);
    const rng = stream(3, 9);
    buf.addTask(tasks[0]!.train, 0, rng);
    expect(buf.composition(3)).toEqual([10, 0, 0]);
    const firstTask = new Set(buf.examples.map((e) => e.x.join(",")));
    buf.addTask(tasks[1]!.train, 1, rng);
    expect(buf.composition(3)).toEqual([5, 5, 0]);
    buf.addTask(tasks[2]!.train, 2, rng);
    expect(buf.composition(3)).toEqual([4, 3, 3]);
    for (const e of buf.examples.filter((x) => x.task === 0))
      expect(firstTask.has(e.x.join(","))).toBe(true);
    const test = new Set<string>();
    for (const t of tasks)
      for (let k = 0; k < t.test.n; k++)
        test.add(t.test.x.slice(k * INPUT_DIM, (k + 1) * INPUT_DIM).join(","));
    for (const e of buf.examples) expect(test.has(e.x.join(","))).toBe(false);
  });

  it("replay with zero budget equals naive; a larger budget retains more", () => {
    const naive = runContinual(base);
    const zero = runContinual({ ...base, method: "replay", memoryBudget: 0 });
    expect(zero.accMatrix).toEqual(naive.accMatrix);
    const big = runContinual({ ...base, method: "replay", memoryBudget: 200 });
    expect(big.retention).toBeGreaterThan(naive.retention + 0.1);
  });

  it("EWC uses a non-trivial importance estimate and changes training", () => {
    const tasks = generateBenchmark(7, 2);
    const model = new MLP(LAYER_SIZES, stream(7, 1));
    const { fisher, samples } = estimateDiagonalFisher(model, tasks[0]!.train, 50, stream(7, 2));
    expect(samples).toBe(50);
    const values = Array.from(fisher);
    expect(Math.max(...values)).toBeCloseTo(1, 10);
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(new Set(values.map((v) => v.toFixed(6))).size).toBeGreaterThan(50); // graded, not a freeze mask

    const naive = runContinual(base);
    const ewc = runContinual({ ...base, method: "ewc", memoryBudget: 200 });
    expect(ewc.storedExamples).toBe(0);
    expect(ewc.fisherSamplesPerTask).toEqual([200, 200, 200]);
    expect(ewc.accMatrix[0]).toEqual(naive.accMatrix[0]); // first task is unpenalised
    expect(ewc.accMatrix[2]).not.toEqual(naive.accMatrix[2]);
    expect(ewc.paramDeltaPerTask[1]!).toBeGreaterThan(0.1); // still learning, not frozen
    expect(ewc.accMatrix[1]![1]!).toBeGreaterThan(0.85);
    const seeds = [7, 8, 9, 10];
    const ret = (method: "naive" | "ewc") =>
      seeds.reduce(
        (s, seed) => s + runContinual({ ...base, method, memoryBudget: 200, seed }).retention,
        0,
      ) / seeds.length;
    expect(ret("ewc")).toBeGreaterThan(ret("naive") + 0.05);
  });

  it("EWC reduces to naive with zero strength or zero budget, and strength matters", () => {
    const naive = runContinual(base);
    expect(runContinual({ ...base, method: "ewc", ewcLambda: 0 }).accMatrix).toEqual(naive.accMatrix);
    expect(runContinual({ ...base, method: "ewc", memoryBudget: 0 }).accMatrix).toEqual(
      naive.accMatrix,
    );
    const weak = runContinual({ ...base, method: "ewc", memoryBudget: 200, ewcLambda: 5 });
    const strong = runContinual({ ...base, method: "ewc", memoryBudget: 200, ewcLambda: 5000 });
    expect(strong.accMatrix).not.toEqual(weak.accMatrix);
    expect(strong.retention).toBeGreaterThan(weak.retention);
  });

  it("rejects invalid configurations", () => {
    expect(validateRunConfig(base)).toEqual([]);
    expect(validateRunConfig({ ...base, numTasks: 1 }).length).toBe(1);
    expect(validateRunConfig({ ...base, learningRate: 0 }).length).toBe(1);
    expect(validateRunConfig({ ...base, memoryBudget: -1 }).length).toBe(1);
    expect(validateRunConfig({ ...base, epochs: Number.NaN }).length).toBe(1);
    expect(() => runContinual({ ...base, numTasks: 9 })).toThrow();
  });
});

describe("metrics", () => {
  it("computes accuracy, forgetting and retention from the matrix", () => {
    const m = computeMetrics([
      [0.9, 0.5, 0.5],
      [0.6, 0.8, 0.5],
      [0.45, 0.7, 1.0],
    ]);
    expect(m.avgAccuracyPerStep[1]).toBeCloseTo(0.7);
    expect(m.avgAccuracy).toBeCloseTo((0.45 + 0.7 + 1) / 3);
    expect(m.forgettingPerTask[0]).toBeCloseTo(0.45);
    expect(m.forgettingPerTask[1]).toBeCloseTo(0.1);
    expect(m.retentionPerTask[0]).toBeCloseTo(0.5);
    expect(m.retention).toBeCloseTo((0.5 + 0.875) / 2);
    expect(m.newLearning).toBe(1);
  });
});

describe("memory cliff detector", () => {
  const T = 0.1;
  it("reports no cliff for flat retention", () => {
    const f = detectCliff([point(0, 0.7), point(5, 0.7), point(10, 0.7), point(50, 0.7)], T);
    expect(f.status).toBe("none");
    expect(f.cliff).toBeNull();
  });
  it("reports no cliff for a gradual rise", () => {
    const f = detectCliff(
      [point(0, 0.6), point(5, 0.68), point(10, 0.76), point(20, 0.84), point(50, 0.92)],
      T,
    );
    expect(f.status).toBe("none");
  });
  it("reports no cliff when steps are large but evenly spread", () => {
    const f = detectCliff([point(0, 0.5), point(5, 0.62), point(10, 0.74), point(20, 0.86)], T);
    expect(f.status).toBe("none");
    expect(f.explanation).toContain("gradual");
  });
  it("detects a sharp step and locates it", () => {
    const f = detectCliff(
      [point(0, 0.6), point(5, 0.62), point(10, 0.9), point(20, 0.92), point(50, 0.93)],
      T,
    );
    expect(f.status).toBe("cliff");
    expect(f.cliff?.lowBudget).toBe(5);
    expect(f.cliff?.highBudget).toBe(10);
    expect(f.replicated).toBe(false);
  });
  it("rejects a step that is within seed-to-seed noise", () => {
    const f = detectCliff(
      [point(0, 0.6, 0.3, 3), point(5, 0.62, 0.3, 3), point(10, 0.9, 0.3, 3)],
      T,
    );
    expect(f.status).toBe("none");
    const g = detectCliff(
      [point(0, 0.6, 0.02, 3), point(5, 0.62, 0.02, 3), point(10, 0.9, 0.02, 3)],
      T,
    );
    expect(g.status).toBe("cliff");
    expect(g.replicated).toBe(true);
  });
  it("needs at least three budgets", () => {
    expect(detectCliff([point(0, 0.5), point(50, 0.95)], T).status).toBe("insufficient");
  });
  it("estimates a minimum budget only when the results support it", () => {
    const pts = [point(0, 0.6), point(5, 0.8), point(10, 0.91), point(20, 0.95)];
    const found = estimateMinBudget(pts, 0.9);
    expect(found.status).toBe("found");
    expect(found.budget).toBe(10);
    expect(found.failingBelow).toBe(5);
    expect(estimateMinBudget(pts, 0.99).status).toBe("not_reached");
    expect(estimateMinBudget(pts, 0.99).budget).toBeNull();
    expect(estimateMinBudget(pts, 0.5).status).toBe("met_at_lowest");
    expect(estimateMinBudget([point(0, 0.95), point(5, 0.8)], 0.9).status).toBe("non_monotonic");
    expect(estimateMinBudget([], 0.9).status).toBe("insufficient");
  });
  it("derives findings from real runs, and none for naive learning", () => {
    const spec = { ...defaultSpec("sweep"), budgets: [0, 10, 100], replicates: 2, epochs: 10 };
    expect(validateSpec(spec)).toEqual([]);
    const jobs = buildJobs(spec);
    expect(jobs).toHaveLength(3 * 3 * 2);
    expect(new Set(jobs.map((j) => j.memoryBudget))).toEqual(new Set([0, 10, 100]));
    const runs = jobs.map((j) => runContinual(j));
    const naive = aggregateByBudget(runs, "naive");
    expect(naive.map((p) => p.budget)).toEqual([0, 10, 100]);
    expect(naive[0]!.n).toBe(2);
    expect(detectCliff(naive, spec.cliffThreshold).status).toBe("none");
    const replay = aggregateByBudget(runs, "replay");
    expect(replay[2]!.retention.mean).toBeGreaterThan(replay[0]!.retention.mean);
    expect(replay[0]!.retention.mean).toBeCloseTo(naive[0]!.retention.mean, 12);

    const record = makeRecord("exp_test", spec, runs, 1);
    const csv = recordsToCsv([record]).trim().split("\n");
    expect(csv).toHaveLength(1 + runs.length);
    expect(csv[1]).toContain(String(runs[0]!.retention));
    const json = JSON.parse(recordToJson(record)) as {
      experiment: { runs: { accMatrix: number[][] }[] };
    };
    expect(json.experiment.runs[0]!.accMatrix).toEqual(runs[0]!.accMatrix);
    const report = buildReport(record);
    expect(report).toContain((replay[2]!.retention.mean * 100).toFixed(1));
    expect(report).toContain("does not simulate the human brain");
  });
  it("parses budget lists", () => {
    expect(parseBudgets("50, 0 5;10 10").budgets).toEqual([0, 5, 10, 50]);
    expect(parseBudgets("5, x").error).not.toBeNull();
    expect(parseBudgets("").error).not.toBeNull();
  });
});
