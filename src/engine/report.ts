import {
  BATCH_SIZE,
  LAYER_SIZES,
} from "./continual";
import { TASK_DEFS, TEST_PER_TASK, TRAIN_PER_TASK } from "./benchmark";
import {
  CLIFF_DOMINANCE_SHARE,
  CLIFF_MIN_BUDGETS,
  CLIFF_NOISE_MULTIPLIER,
} from "./cliff";
import { analyzeRecord, meanAccMatrix, runsFor } from "./experiment";
import { METHOD_LABEL } from "./types";
import type { ExperimentRecord } from "./types";

export const DISCLAIMER =
  "This application is a computational research prototype inspired by concepts in neuroscience and continual learning. It does not simulate the human brain, diagnose neurological conditions, or establish biological mechanisms.";

export const RESEARCH_QUESTION =
  "How does limited memory capacity affect the trade-off between learning new information and retaining previously learned knowledge?";

const pct = (v: number, d = 1) => `${(v * 100).toFixed(d)}%`;
const pm = (mean: number, sd: number, n: number) =>
  n >= 2 ? `${pct(mean)} ± ${(sd * 100).toFixed(1)}` : pct(mean);

/** Builds the research report as Markdown, using only the stored record. */
export function buildReport(record: ExperimentRecord): string {
  const { spec } = record;
  const analysis = analyzeRecord(record);
  const L: string[] = [];
  const seeds = Array.from({ length: spec.replicates }, (_, i) => spec.seed + i);

  L.push(`# MemoryBridge AI — Research Report`);
  L.push("");
  L.push(`**Experiment:** ${spec.name}  `);
  L.push(`**Recorded:** ${record.createdAt}  `);
  L.push(`**Experiment ID:** ${record.id}  `);
  L.push(`**Engine version:** ${record.engineVersion}`);
  L.push("");
  L.push(`> ${DISCLAIMER}`);
  L.push("");
  L.push(`## 1. Research question`);
  L.push("");
  L.push(RESEARCH_QUESTION);
  L.push("");
  L.push(`## 2. Hypothesis`);
  L.push("");
  L.push(
    "Retention of earlier tasks increases with the memory budget, and the increase is uneven: below some budget, retention falls sharply (a \"memory cliff\"). This is a hypothesis to be tested, not an assumed result; the detector reports no cliff when the measurements do not show one.",
  );
  L.push("");
  L.push(`## 3. Experimental setup`);
  L.push("");
  L.push(`| Setting | Value |`);
  L.push(`| --- | --- |`);
  L.push(`| Experiment type | ${spec.kind === "sweep" ? "Memory budget sweep (Memory Cliff Detector)" : "Single-budget lab run"} |`);
  L.push(`| Learning methods | ${spec.methods.map((m) => METHOD_LABEL[m]).join(", ")} |`);
  L.push(`| Memory budgets (examples) | ${spec.budgets.join(", ")} |`);
  L.push(`| Sequential tasks | ${spec.numTasks} |`);
  L.push(`| Training epochs per task | ${spec.epochs} |`);
  L.push(`| Learning rate | ${spec.learningRate} |`);
  L.push(`| Batch size | ${BATCH_SIZE} |`);
  L.push(`| Random seed(s) | ${seeds.join(", ")} |`);
  L.push(`| EWC regularisation strength (λ) | ${spec.ewcLambda} |`);
  L.push(`| Retention target | ${pct(spec.retentionTarget, 0)} |`);
  L.push(`| Cliff threshold | ${(spec.cliffThreshold * 100).toFixed(0)} percentage points |`);
  L.push(`| Network | Multilayer perceptron ${LAYER_SIZES.join(" → ")}, ReLU, softmax, cross-entropy, mini-batch SGD |`);
  L.push(`| Trainable parameters | ${record.runs[0]?.paramCount ?? "n/a"} |`);
  L.push(`| Training runs performed | ${record.runs.length} |`);
  L.push(`| Total compute time | ${(record.durationMs / 1000).toFixed(1)} s (in the browser) |`);
  L.push("");
  L.push(
    "For a given seed, every method starts from the same initial weights, sees the same training data and the same mini-batch order. Only the anti-forgetting mechanism differs.",
  );
  L.push("");
  L.push(`## 4. Dataset`);
  L.push("");
  L.push(
    `**Synthetic research data.** Each task is a two-class problem on points drawn uniformly from the square [−1, 1] × [−1, 1], generated deterministically from the seed. All tasks label the same input space with different rules; a one-hot context cue tells the network which rule applies. Each task has ${TRAIN_PER_TASK} training and ${TEST_PER_TASK} test points drawn from separate random streams. Test points are never used for training, replay or importance estimation. Chance accuracy is 50%.`,
  );
  L.push("");
  L.push(`| Task | Name | Rule |`);
  L.push(`| --- | --- | --- |`);
  for (let t = 0; t < spec.numTasks; t++) {
    const def = TASK_DEFS[t];
    if (def) L.push(`| ${t + 1} | ${def.name} | ${def.rule} |`);
  }
  L.push("");
  L.push(`## 5. Learning methods`);
  L.push("");
  L.push(
    "- **Naive sequential learning:** plain SGD on each task in turn. No stored examples, no regularisation. The memory budget is not used.",
  );
  L.push(
    "- **Experience replay:** a bounded buffer holds at most the budgeted number of training examples, split evenly across finished tasks. Each new-task mini-batch is trained together with a mini-batch drawn from the buffer.",
  );
  L.push(
    "- **EWC-style consolidation:** after each task, a diagonal empirical Fisher estimate (mean squared gradient of the log-likelihood) marks important parameters, and later training is penalised by (λ/2)·Σ F·(θ − θ*)². No examples are stored; the memory budget limits how many examples of the just-finished task may be used to estimate importance. With a budget of 0 there is no estimate, and the method reduces to naive learning.",
  );
  L.push("");
  L.push(`## 6. Results (measured)`);
  L.push("");
  L.push(
    spec.replicates >= 2
      ? `Values are means over ${spec.replicates} seeds ± sample standard deviation (percentage points).`
      : "Values come from a single seed; no variability estimate is available.",
  );
  L.push("");
  L.push(`| Method | Budget | Avg. accuracy | Retention | Forgetting | New learning | Stored examples |`);
  L.push(`| --- | --- | --- | --- | --- | --- | --- |`);
  for (const a of analysis) {
    for (const p of a.points) {
      const stored =
        a.method === "replay"
          ? `${p.storedExamples.toFixed(0)} / ${p.budget}`
          : a.method === "ewc"
            ? `0 (importance from ${p.fisherSamples.toFixed(0)} examples per task)`
            : "0";
      L.push(
        `| ${METHOD_LABEL[a.method]} | ${a.method === "naive" ? `${p.budget} (unused)` : p.budget} | ${pm(p.avgAccuracy.mean, p.avgAccuracy.sd, p.n)} | ${pm(p.retention.mean, p.retention.sd, p.n)} | ${(p.forgetting.mean * 100).toFixed(1)} pp | ${pm(p.newLearning.mean, p.newLearning.sd, p.n)} | ${stored} |`,
      );
    }
  }
  L.push("");
  L.push(`### Accuracy after each task`);
  L.push("");
  const largest = spec.budgets[spec.budgets.length - 1] ?? 0;
  L.push(
    `Test accuracy on each task (columns) after training on each task in sequence (rows), at the largest tested budget (${largest} examples)${spec.replicates >= 2 ? ", averaged over seeds" : ""}.`,
  );
  L.push("");
  for (const method of spec.methods) {
    const m = meanAccMatrix(runsFor(record, method, largest));
    if (m.length === 0) continue;
    L.push(`**${METHOD_LABEL[method]}**`);
    L.push("");
    L.push(`| After training | ${m.map((_, j) => `Task ${j + 1}`).join(" | ")} |`);
    L.push(`| --- | ${m.map(() => "---").join(" | ")} |`);
    m.forEach((row, i) => {
      L.push(
        `| Task ${i + 1} | ${row.map((v, j) => (j <= i ? pct(v) : `(${pct(v)})`)).join(" | ")} |`,
      );
    });
    L.push("");
  }
  L.push("Values in brackets are for tasks the network had not been trained on yet.");
  L.push("");
  L.push(`## 7. Memory Cliff Detector findings`);
  L.push("");
  L.push(
    `Rule: budgets are compared in ascending order. The largest single-step loss of retention is called a cliff only if it is at least ${(spec.cliffThreshold * 100).toFixed(0)} percentage points, makes up at least ${CLIFF_DOMINANCE_SHARE * 100}% of the total change across budgets, and (with two or more seeds) exceeds ${CLIFF_NOISE_MULTIPLIER} × the standard error of the difference. At least ${CLIFF_MIN_BUDGETS} budgets are required.`,
  );
  L.push("");
  for (const a of analysis) {
    L.push(`### ${METHOD_LABEL[a.method]}`);
    L.push("");
    L.push(`- **Cliff analysis:** ${a.cliff.explanation}`);
    L.push(`- **Minimum budget for ${pct(spec.retentionTarget, 0)} retention:** ${a.minBudget.explanation}`);
    if (a.cliff.steps.length > 0) {
      L.push("");
      L.push(`| Budget step | Retention change | 2 × std. error | Size | Dominance | Above noise |`);
      L.push(`| --- | --- | --- | --- | --- | --- |`);
      for (const s of a.cliff.steps) {
        const yn = (b: boolean | null) => (b === null ? "n/a" : b ? "yes" : "no");
        L.push(
          `| ${s.lowBudget} → ${s.highBudget} | ${s.drop >= 0 ? "+" : ""}${(s.drop * 100).toFixed(1)} pp | ${s.noiseBand === null ? "n/a" : `${(s.noiseBand * 100).toFixed(1)} pp`} | ${yn(s.meetsSize)} | ${yn(s.meetsDominance)} | ${yn(s.meetsNoise)} |`,
        );
      }
    }
    L.push("");
  }
  L.push(`## 8. Interpretation`);
  L.push("");
  L.push(
    "The statements in this section are readings of the measurements above, produced by fixed comparison rules. They are not additional measurements.",
  );
  L.push("");
  const byMethod = new Map(analysis.map((a) => [a.method, a]));
  const naive = byMethod.get("naive");
  const replay = byMethod.get("replay");
  const ewc = byMethod.get("ewc");
  const top = <T extends { points: { retention: { mean: number }; budget: number }[] }>(a: T) =>
    a.points[a.points.length - 1];
  const naiveTop = naive ? top(naive) : undefined;
  if (naiveTop) {
    L.push(
      `- Without any protection, the network kept ${pct(naiveTop.retention.mean)} of its earlier-task accuracy after learning all ${spec.numTasks} tasks. With two classes, 50% accuracy is chance, so retention close to 50–60% means an earlier task was largely lost.`,
    );
  }
  for (const a of [replay, ewc]) {
    if (!a || !naiveTop) continue;
    const t = top(a);
    if (!t) continue;
    const diff = t.retention.mean - naiveTop.retention.mean;
    L.push(
      `- At the largest tested budget (${t.budget}), ${METHOD_LABEL[a.method]} retention was ${Math.abs(diff * 100).toFixed(1)} percentage points ${diff >= 0 ? "higher" : "lower"} than naive learning in this experiment.`,
    );
  }
  const cliffs = analysis.filter((a) => a.cliff.status === "cliff");
  if (cliffs.length > 0) {
    for (const a of cliffs) {
      L.push(
        `- For ${METHOD_LABEL[a.method]}, the loss of retention is concentrated between ${a.cliff.cliff?.lowBudget} and ${a.cliff.cliff?.highBudget} examples, which is consistent with the cliff hypothesis for this benchmark and configuration.`,
      );
    }
  } else if (spec.budgets.length >= CLIFF_MIN_BUDGETS) {
    L.push(
      "- No method showed a cliff under the stated rule. In this experiment the hypothesis of a sharp threshold is not supported; where retention changed with memory, it changed gradually or within noise.",
    );
  } else {
    L.push(
      "- Too few budgets were tested to assess the cliff hypothesis. Run the Memory Cliff Detector with at least three budgets.",
    );
  }
  L.push("");
  L.push(`## 9. Limitations`);
  L.push("");
  L.push("- The data are synthetic, low-dimensional and noise-free. Results may not transfer to natural data or larger models.");
  L.push("- One small network architecture and one optimiser (plain SGD) were used. No hyperparameter search was performed.");
  L.push(
    spec.replicates >= 2
      ? `- Variability is estimated from ${spec.replicates} seeds, which is a small sample.`
      : "- Only one seed was run, so differences between methods or budgets may be due to chance.",
  );
  L.push("- The cliff rule only compares the budgets that were tested. A cliff between two tested budgets cannot be located more precisely, and one outside the tested range cannot be seen.");
  L.push("- The network is told which task it is facing through a context cue. Settings without such a cue are harder and were not tested.");
  L.push("- The EWC implementation is simplified: diagonal empirical Fisher, normalised per task, with the quadratic penalty applied in a semi-implicit update. The memory budget for EWC limits importance-estimation examples, which is a design choice of this study, not part of the original method.");
  L.push("- The algorithms compared are established methods; this study makes no claim of algorithmic novelty.");
  L.push(`- ${DISCLAIMER}`);
  L.push("");
  L.push(`## 10. Future research directions`);
  L.push("");
  L.push("- Test finer-grained budgets around any detected cliff to locate it more precisely.");
  L.push("- Increase the number of seeds and report confidence intervals.");
  L.push("- Compare buffer selection strategies (random, class-balanced, herding) under the same budget.");
  L.push("- Combine replay with consolidation and measure whether the required budget decreases.");
  L.push("- Repeat on standard benchmarks (e.g. permuted or split image tasks) and without a context cue.");
  L.push("- Express the memory cost of all methods in a common unit (bytes) to compare stored examples against stored importance values.");
  L.push("");
  return L.join("\n");
}
