import { createFileRoute, Link } from "@tanstack/react-router";
import { EmptyState, PageHeader, Panel, StatTile } from "@/components/lab-ui";
import { TaskPreview } from "@/components/task-preview";
import { Button } from "@/components/ui/button";
import { LAYER_SIZES } from "@/engine/continual";
import { DISCLAIMER, RESEARCH_QUESTION } from "@/engine/report";
import { formatDate } from "@/lib/format";
import { useHistory } from "@/state/history";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Research Overview — MemoryBridge AI" },
      { name: "description", content: "Learning new things without losing old knowledge: how memory limits shape continual learning." },
      { property: "og:title", content: "Research Overview — MemoryBridge AI" },
      { property: "og:description", content: "Learning new things without losing old knowledge: how memory limits shape continual learning." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Overview,
});

function Overview() {
  const records = useHistory();
  const runs = records.reduce((s, r) => s + r.runs.length, 0);
  return (
    <>
      <PageHeader
        eyebrow="Research overview"
        title="Learning New Things Without Losing Old Knowledge"
        description={RESEARCH_QUESTION}
        actions={
          <>
            <Button asChild>
              <Link to="/cliff">Run Memory Cliff Detector</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/lab">Open Experiment Lab</Link>
            </Button>
          </>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Saved experiments" value={records.length} hint="in this browser" />
        <StatTile label="Training runs recorded" value={runs} />
        <StatTile label="Network" value={LAYER_SIZES.join("–")} hint="multilayer perceptron" />
        <StatTile label="Learning methods" value="3" hint="naive · replay · EWC-style" />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="What this lab measures">
          <p className="text-sm leading-relaxed text-muted-foreground">
            A small neural network learns several classification tasks one after another. After each
            task it is tested on every task, so loss of earlier knowledge is measured directly. The
            Memory Cliff Detector repeats this at several memory budgets and checks whether
            retention falls sharply below some budget, reporting no cliff when the results do not
            show one.
          </p>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{DISCLAIMER}</p>
        </Panel>
        <Panel title="Latest experiment">
          {records[0] ? (
            <div className="space-y-3">
              <p className="text-sm font-medium">{records[0].spec.name}</p>
              <p className="num text-xs text-muted-foreground">
                {formatDate(records[0].createdAt)} · {records[0].runs.length} training runs
              </p>
              <Button asChild size="sm">
                <Link to="/results" search={{ id: records[0].id }}>
                  Open results
                </Link>
              </Button>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              No experiment has been run in this browser yet. Results appear here only after a real
              training run finishes.
            </p>
          )}
        </Panel>
      </div>
      <div className="mt-6">
        <Panel
          title="Synthetic benchmark (seed 42)"
          description="Actual generated training points. Each task labels the same square with a different rule. Synthetic research data, not biological recordings."
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[0, 1, 2, 3, 4].map((t) => (
              <TaskPreview key={t} seed={42} taskIndex={t} />
            ))}
          </div>
        </Panel>
      </div>
      {records.length === 0 ? (
        <div className="mt-6">
          <EmptyState title="No results yet">
            Start with the Memory Cliff Detector: it trains all three methods at five memory budgets
            and takes a few seconds.
          </EmptyState>
        </div>
      ) : null}
    </>
  );
}
