import { Badge } from "@/components/ui/badge";
import type { MethodAnalysis } from "@/engine/experiment";
import { pct, pp } from "@/lib/format";
import { MethodTag } from "./lab-ui";

function statusBadge(a: MethodAnalysis) {
  if (a.cliff.status === "cliff") {
    return a.cliff.replicated ? (
      <Badge className="border-warning/50 bg-warning/15 text-warning">Cliff detected</Badge>
    ) : (
      <Badge className="border-warning/50 bg-warning/10 text-warning">Candidate cliff</Badge>
    );
  }
  if (a.cliff.status === "none") return <Badge variant="secondary">No clear cliff</Badge>;
  return <Badge variant="outline">Not enough budgets</Badge>;
}

export function CliffFindings({
  analysis,
  target,
}: {
  analysis: MethodAnalysis[];
  target: number;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {analysis.map((a) => (
        <article
          key={a.method}
          className="flex flex-col rounded-lg border border-border bg-card p-4"
          data-testid={`finding-${a.method}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <MethodTag method={a.method} />
            {statusBadge(a)}
          </div>
          <p className="mt-3 text-sm leading-relaxed">{a.cliff.explanation}</p>
          <div className="mt-4 border-t border-border pt-3">
            <p className="text-[11px] tracking-wide text-muted-foreground uppercase">
              Minimum budget for {pct(target, 0)} retention
            </p>
            <p className="num mt-1 text-xl font-medium">
              {a.minBudget.status === "found"
                ? `${a.minBudget.budget} examples`
                : a.minBudget.status === "met_at_lowest"
                  ? `≤ ${a.minBudget.budget} examples`
                  : "Not established"}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              {a.minBudget.explanation}
            </p>
          </div>
        </article>
      ))}
    </div>
  );
}

const yn = (b: boolean | null) => (b === null ? "n/a" : b ? "yes" : "no");

/** Shows every step the rule evaluated, so a finding can be checked by hand. */
export function CliffStepsTable({ a }: { a: MethodAnalysis }) {
  if (a.cliff.steps.length === 0) {
    return <p className="text-sm text-muted-foreground">{a.cliff.explanation}</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[34rem] text-left text-sm">
        <thead className="text-[11px] tracking-wide text-muted-foreground uppercase">
          <tr className="border-b border-border">
            <th className="py-2 pr-3 font-medium">Budget step</th>
            <th className="px-3 py-2 font-medium">Retention change</th>
            <th className="px-3 py-2 font-medium">2 × std. error</th>
            <th className="px-3 py-2 font-medium">Size</th>
            <th className="px-3 py-2 font-medium">Dominance</th>
            <th className="py-2 pl-3 font-medium">Above noise</th>
          </tr>
        </thead>
        <tbody className="num">
          {a.cliff.steps.map((s) => {
            const isCliff = a.cliff.cliff === s;
            return (
              <tr
                key={s.lowBudget}
                className={`border-b border-border/60 last:border-0 ${isCliff ? "bg-warning/10" : ""}`}
              >
                <td className="py-2 pr-3">
                  {s.lowBudget} → {s.highBudget}
                </td>
                <td className="px-3 py-2">{pp(s.drop)}</td>
                <td className="px-3 py-2">
                  {s.noiseBand === null ? "n/a" : `${(s.noiseBand * 100).toFixed(1)} pp`}
                </td>
                <td className="px-3 py-2">{yn(s.meetsSize)}</td>
                <td className="px-3 py-2">{yn(s.meetsDominance)}</td>
                <td className="py-2 pl-3">{yn(s.meetsNoise)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
