import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  AccuracyHeatmap,
  AverageAccuracyChart,
  BudgetChart,
  SequentialAccuracyChart,
  TradeoffChart,
} from "@/components/charts";
import { CliffFindings } from "@/components/cliff-findings";
import { ExperimentPicker } from "@/components/experiment-picker";
import { EmptyState, MethodTag, PageHeader, Panel } from "@/components/lab-ui";
import { MetricsTable } from "@/components/metrics-table";
import { Button } from "@/components/ui/button";
import { idSearch, useSelectedRecord } from "@/components/use-record";
import { analyzeRecord, meanAccMatrix, runsFor } from "@/engine/experiment";

export const Route = createFileRoute("/results")({
  validateSearch: idSearch,
  head: () => ({
    meta: [
      { title: "Results & Analysis — MemoryBridge AI" },
      { name: "description", content: "Accuracy, retention and forgetting measured in saved continual learning experiments." },
      { property: "og:title", content: "Results & Analysis — MemoryBridge AI" },
      { property: "og:description", content: "Accuracy, retention and forgetting measured in saved continual learning experiments." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Results,
});

function Results() {
  const { id } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { records, record } = useSelectedRecord(id);
  const [budgetChoice, setBudgetChoice] = useState<number | null>(null);

  if (!record) {
    return (
      <>
        <PageHeader eyebrow="Results" title="Results & Analysis" />
        <EmptyState
          title="No experiment results yet"
          action={
            <Button asChild>
              <Link to="/lab">Open Experiment Lab</Link>
            </Button>
          }
        >
          Charts and tables on this page are drawn only from experiments you have run. Start one in
          the Experiment Lab or the Memory Cliff Detector, and its measured results appear here.
        </EmptyState>
      </>
    );
  }
  const analysis = analyzeRecord(record);
  const budgets = record.spec.budgets;
  const budget =
    budgetChoice !== null && budgets.includes(budgetChoice)
      ? budgetChoice
      : (budgets[budgets.length - 1] ?? 0);
  const matrices = record.spec.methods.map((method) => ({
    method,
    matrix: meanAccMatrix(runsFor(record, method, budget)),
  }));
  const avgSeries = matrices.map(({ method, matrix }) => ({
    method,
    values: matrix.map((row, i) => row.slice(0, i + 1).reduce((s, v) => s + v, 0) / (i + 1)),
  }));

  return (
    <>
      <PageHeader
        eyebrow="Results"
        title="Results & Analysis"
        description="Measured on held-out test sets. Nothing on this page is sample data."
      />
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <ExperimentPicker
          records={records}
          value={record.id}
          onChange={(next) => void navigate({ search: { id: next } })}
        />
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted-foreground">Memory budget</span>
          {budgets.map((b) => (
            <Button
              key={b}
              size="sm"
              variant={b === budget ? "default" : "outline"}
              className="num h-8 px-2.5"
              onClick={() => setBudgetChoice(b)}
            >
              {b}
            </Button>
          ))}
        </div>
      </div>
      <div className="space-y-6">
        <Panel title={`Method comparison at a budget of ${budget} examples`}>
          <MetricsTable analysis={analysis} budget={budget} />
        </Panel>
        <Panel
          title="Task accuracy matrix"
          description="Rows: after training each task. Columns: task tested. Dashed cells are tasks not trained yet."
        >
          <div className="grid gap-5 lg:grid-cols-3">
            {matrices.map(({ method, matrix }) => (
              <div key={method}>
                <div className="mb-2">
                  <MethodTag method={method} />
                </div>
                <AccuracyHeatmap matrix={matrix} />
              </div>
            ))}
          </div>
        </Panel>
        <Panel
          title="Accuracy across sequential tasks"
          description="Each line follows one task's test accuracy as later tasks are learned."
        >
          <div className="grid gap-5 lg:grid-cols-3">
            {matrices.map(({ method, matrix }) => (
              <div key={method} className="min-w-0">
                <MethodTag method={method} />
                <SequentialAccuracyChart matrix={matrix} />
              </div>
            ))}
          </div>
        </Panel>
        <Panel
          title="Average accuracy over tasks learned so far"
          description="Mean test accuracy across all tasks trained up to each point."
        >
          <AverageAccuracyChart series={avgSeries} />
        </Panel>
        {budgets.length >= 2 ? (
          <>
            <div className="grid gap-6 lg:grid-cols-2">
              <Panel title="Retention versus memory budget">
                <BudgetChart
                  analysis={analysis}
                  metric="retention"
                  target={record.spec.retentionTarget}
                  showCliffs
                />
              </Panel>
              <Panel title="Forgetting versus memory budget">
                <BudgetChart analysis={analysis} metric="forgetting" />
              </Panel>
            </div>
            <Panel title="Memory Cliff Detector findings">
              <CliffFindings analysis={analysis} target={record.spec.retentionTarget} />
            </Panel>
          </>
        ) : (
          <Panel title="Memory budget comparison">
            <p className="text-sm text-muted-foreground">
              This experiment tested one memory budget, so budget charts are not available. Run the
              Memory Cliff Detector to compare several budgets.
            </p>
          </Panel>
        )}
        <Panel
          title="Learning versus retention trade-off"
          description="Each point is one method at one budget (label = budget). Up and to the right is better on both."
        >
          <TradeoffChart analysis={analysis} />
        </Panel>
      </div>
    </>
  );
}
