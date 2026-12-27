import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { EmptyState, MethodTag, PageHeader, Panel } from "@/components/lab-ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { analyzeRecord } from "@/engine/experiment";
import { downloadText, fileSlug, recordsToCsv, recordToJson } from "@/engine/exports";
import { formatDate, pct, seconds } from "@/lib/format";
import { deleteRecord, useHistory } from "@/state/history";

export const Route = createFileRoute("/history")({
  head: () => ({
    meta: [
      { title: "Experiment History — MemoryBridge AI" },
      { name: "description", content: "Review, compare, export and delete experiments saved in this browser." },
      { property: "og:title", content: "Experiment History — MemoryBridge AI" },
      { property: "og:description", content: "Review, compare, export and delete experiments saved in this browser." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: HistoryPage,
});

function HistoryPage() {
  const records = useHistory();
  const [selected, setSelected] = useState<string[]>([]);
  const compared = records.filter((r) => selected.includes(r.id));
  return (
    <>
      <PageHeader
        eyebrow="History"
        title="Experiment History"
        description="Completed experiments saved in this browser. Stopped or failed experiments are never saved."
        actions={
          records.length > 0 ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => downloadText("memorybridge-all-experiments.csv", recordsToCsv(records), "text/csv")}
            >
              Export all as CSV
            </Button>
          ) : undefined
        }
      />
      {records.length === 0 ? (
        <EmptyState
          title="No saved experiments"
          action={
            <Button asChild>
              <Link to="/lab">Open Experiment Lab</Link>
            </Button>
          }
        >
          Experiments are saved here automatically when they finish.
        </EmptyState>
      ) : (
        <div className="space-y-6">
          <div className="space-y-3">
            {records.map((r) => (
              <article key={r.id} className="rounded-lg border border-border bg-card p-4">
                <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
                  <Checkbox
                    className="mt-1"
                    aria-label={`Compare ${r.spec.name}`}
                    checked={selected.includes(r.id)}
                    onCheckedChange={(c) =>
                      setSelected((p) => (c === true ? [...p, r.id] : p.filter((x) => x !== r.id)))
                    }
                  />
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-semibold">{r.spec.name}</h2>
                    <p className="num mt-1 text-xs text-muted-foreground">
                      {formatDate(r.createdAt)} · {r.runs.length} runs · {r.spec.numTasks} tasks ·{" "}
                      {r.spec.epochs} epochs · lr {r.spec.learningRate} · seed {r.spec.seed} ·{" "}
                      {seconds(r.durationMs)}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button asChild size="sm">
                        <Link to="/results" search={{ id: r.id }}>
                          Results
                        </Link>
                      </Button>
                      <Button asChild size="sm" variant="outline">
                        <Link to="/report" search={{ id: r.id }}>
                          Report
                        </Link>
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => downloadText(`${fileSlug(r)}.json`, recordToJson(r), "application/json")}
                      >
                        JSON
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => downloadText(`${fileSlug(r)}.csv`, recordsToCsv([r]), "text/csv")}
                      >
                        CSV
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => {
                          deleteRecord(r.id);
                          setSelected((p) => p.filter((x) => x !== r.id));
                        }}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
          <Panel
            title="Compare saved experiments"
            description="Tick two or more experiments above. Values are at each experiment's largest tested budget."
          >
            {compared.length < 2 ? (
              <p className="text-sm text-muted-foreground">Select at least two experiments to compare.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[38rem] text-left text-sm">
                  <thead className="text-[11px] tracking-wide text-muted-foreground uppercase">
                    <tr className="border-b border-border">
                      <th className="py-2 pr-3 font-medium">Experiment</th>
                      <th className="px-3 py-2 font-medium">Method</th>
                      <th className="px-3 py-2 font-medium">Budget</th>
                      <th className="px-3 py-2 font-medium">Avg. accuracy</th>
                      <th className="px-3 py-2 font-medium">Retention</th>
                      <th className="py-2 pl-3 font-medium">Forgetting</th>
                    </tr>
                  </thead>
                  <tbody>
                    {compared.flatMap((r) =>
                      analyzeRecord(r).map((a) => {
                        const p = a.points[a.points.length - 1];
                        if (!p) return null;
                        return (
                          <tr key={r.id + a.method} className="border-b border-border/60 last:border-0">
                            <td className="max-w-56 truncate py-2 pr-3 text-xs">{r.spec.name}</td>
                            <td className="px-3 py-2">
                              <MethodTag method={a.method} />
                            </td>
                            <td className="num px-3 py-2">{p.budget}</td>
                            <td className="num px-3 py-2">{pct(p.avgAccuracy.mean)}</td>
                            <td className="num px-3 py-2">{pct(p.retention.mean)}</td>
                            <td className="num py-2 pl-3">{(p.forgetting.mean * 100).toFixed(1)} pp</td>
                          </tr>
                        );
                      }),
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}
    </>
  );
}
