import { createFileRoute, Link } from "@tanstack/react-router";
import { BudgetChart } from "@/components/charts";
import { CliffFindings, CliffStepsTable } from "@/components/cliff-findings";
import { ExperimentForm } from "@/components/experiment-form";
import { EmptyState, MethodTag, PageHeader, Panel } from "@/components/lab-ui";
import { RunStatus } from "@/components/run-status";
import { Button } from "@/components/ui/button";
import { analyzeRecord } from "@/engine/experiment";
import { useHistory } from "@/state/history";
import { useRunner } from "@/state/runner";

export const Route = createFileRoute("/cliff")({
  head: () => ({
    meta: [
      { title: "Memory Cliff Detector — MemoryBridge AI" },
      { name: "description", content: "Find sharp drops in knowledge retention across memory budgets and estimate the minimum budget for a retention target." },
      { property: "og:title", content: "Memory Cliff Detector — MemoryBridge AI" },
      { property: "og:description", content: "Find sharp drops in knowledge retention across memory budgets and estimate the minimum budget for a retention target." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Cliff,
});

function Cliff() {
  const records = useHistory();
  const { state } = useRunner();
  const sweeps = records.filter((r) => r.spec.budgets.length >= 2);
  const record = sweeps.find((r) => r.id === state.recordId) ?? sweeps[0];
  const analysis = record ? analyzeRecord(record) : [];
  return (
    <>
      <PageHeader
        eyebrow="Central research feature"
        title="Memory Cliff Detector"
        description="Trains all selected methods at each memory budget, then checks whether retention falls sharply between two adjacent budgets. A cliff is reported only when the measurements support it."
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <ExperimentForm kind="sweep" />
        <RunStatus />
      </div>
      <div className="mt-6 space-y-6">
        {record ? (
          <>
            <Panel
              title={`Findings — ${record.spec.name}`}
              description="Derived from the saved runs of this experiment."
              actions={
                <Button asChild size="sm" variant="outline">
                  <Link to="/results" search={{ id: record.id }}>
                    Full results
                  </Link>
                </Button>
              }
            >
              <CliffFindings analysis={analysis} target={record.spec.retentionTarget} />
            </Panel>
            <Panel
              title="Retention versus memory budget"
              description="Shaded bands mark a detected cliff. Error bars show the standard deviation across seeds."
            >
              <BudgetChart
                analysis={analysis}
                metric="retention"
                target={record.spec.retentionTarget}
                showCliffs
              />
            </Panel>
            <Panel title="Rule evaluation" description="Every adjacent budget step the rule checked.">
              <div className="space-y-6">
                {analysis.map((a) => (
                  <div key={a.method}>
                    <div className="mb-2">
                      <MethodTag method={a.method} />
                    </div>
                    <CliffStepsTable a={a} />
                  </div>
                ))}
              </div>
            </Panel>
          </>
        ) : (
          <EmptyState title="No budget sweep has been run yet">
            Choose the memory budgets above and run cliff detection. Findings and charts appear here
            once training has finished.
          </EmptyState>
        )}
      </div>
    </>
  );
}
