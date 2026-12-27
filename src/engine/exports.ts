import { analyzeRecord } from "./experiment";
import type { ExperimentRecord } from "./types";

function csvCell(v: string | number): string {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** One row per training run. Accuracies are fractions between 0 and 1. */
export function recordsToCsv(records: readonly ExperimentRecord[]): string {
  const maxTasks = Math.max(2, ...records.map((r) => r.spec.numTasks));
  const header = [
    "experiment_id",
    "experiment_name",
    "created_at",
    "kind",
    "method",
    "memory_budget",
    "seed",
    "num_tasks",
    "epochs",
    "learning_rate",
    "ewc_lambda",
    "avg_accuracy",
    "retention",
    "avg_forgetting",
    "new_learning",
    "learning_accuracy",
    "stored_examples",
    "memory_capacity",
    "ewc_importance_samples_per_task",
    "param_count",
    "param_change_l2_total",
    "duration_ms",
  ];
  for (let i = 0; i < maxTasks; i++)
    for (let j = 0; j < maxTasks; j++) header.push(`acc_after_task${i + 1}_on_task${j + 1}`);
  const rows = [header.join(",")];
  for (const rec of records) {
    for (const r of rec.runs) {
      const row: (string | number)[] = [
        rec.id,
        rec.spec.name,
        rec.createdAt,
        rec.spec.kind,
        r.config.method,
        r.config.memoryBudget,
        r.config.seed,
        r.config.numTasks,
        r.config.epochs,
        r.config.learningRate,
        r.config.ewcLambda,
        r.avgAccuracy,
        r.retention,
        r.avgForgetting,
        r.newLearning,
        r.learningAccuracy,
        r.storedExamples,
        r.memoryCapacity,
        Math.max(0, ...r.fisherSamplesPerTask),
        r.paramCount,
        r.paramDeltaPerTask.reduce((s, v) => s + v, 0),
        r.durationMs,
      ];
      for (let i = 0; i < maxTasks; i++)
        for (let j = 0; j < maxTasks; j++) row.push(r.accMatrix[i]?.[j] ?? "");
      rows.push(row.map(csvCell).join(","));
    }
  }
  return rows.join("\n") + "\n";
}

export function recordToJson(record: ExperimentRecord): string {
  return JSON.stringify(
    {
      application: "MemoryBridge AI",
      dataNotice:
        "Results of training a small neural network on algorithmically generated synthetic data. Not biological data.",
      experiment: record,
      derivedAnalysis: analyzeRecord(record),
    },
    null,
    2,
  );
}

export function downloadText(filename: string, text: string, mime: string): void {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function fileSlug(record: ExperimentRecord): string {
  return `memorybridge-${record.createdAt.slice(0, 19).replace(/[:T]/g, "-")}`;
}
