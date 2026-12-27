import type { MethodAnalysis } from "@/engine/experiment";
import { pct, pctPm } from "@/lib/format";
import { MethodTag } from "./lab-ui";

/** Measured metrics per method at one memory budget. */
export function MetricsTable({ analysis, budget }: { analysis: MethodAnalysis[]; budget: number }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[40rem] text-left text-sm">
        <thead className="text-[11px] tracking-wide text-muted-foreground uppercase">
          <tr className="border-b border-border">
            <th className="py-2 pr-3 font-medium">Method</th>
            <th className="px-3 py-2 font-medium">Avg. accuracy</th>
            <th className="px-3 py-2 font-medium">Retention</th>
            <th className="px-3 py-2 font-medium">Forgetting</th>
            <th className="px-3 py-2 font-medium">New learning</th>
            <th className="py-2 pl-3 font-medium">Memory used</th>
          </tr>
        </thead>
        <tbody>
          {analysis.map((a) => {
            const p = a.points.find((x) => x.budget === budget);
            if (!p) return null;
            return (
              <tr key={a.method} className="border-b border-border/60 last:border-0">
                <td className="py-2.5 pr-3">
                  <MethodTag method={a.method} />
                </td>
                <td className="num px-3 py-2.5">
                  {pctPm(p.avgAccuracy.mean, p.avgAccuracy.sd, p.n)}
                </td>
                <td className="num px-3 py-2.5">{pctPm(p.retention.mean, p.retention.sd, p.n)}</td>
                <td className="num px-3 py-2.5">{(p.forgetting.mean * 100).toFixed(1)} pp</td>
                <td className="num px-3 py-2.5">
                  {pctPm(p.newLearning.mean, p.newLearning.sd, p.n)}
                </td>
                <td className="num py-2.5 pl-3 text-xs">
                  {a.method === "naive"
                    ? "0 (no memory)"
                    : a.method === "replay"
                      ? `${p.storedExamples.toFixed(0)} / ${budget} examples`
                      : `0 stored · ${p.fisherSamples.toFixed(0)} for importance`}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
        Test-set values{" "}
        {analysis[0]?.points[0] && analysis[0].points[0].n >= 2
          ? `averaged over ${analysis[0].points[0].n} seeds (± sample standard deviation, percentage points)`
          : "from one seed"}
        . Chance accuracy is {pct(0.5, 0)}. Forgetting is in percentage points of accuracy.
      </p>
    </div>
  );
}
