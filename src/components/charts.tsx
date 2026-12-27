import type { ReactNode } from "react";
import {
  CartesianGrid,
  ErrorBar,
  LabelList,
  Legend,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import { TASK_DEFS } from "@/engine/benchmark";
import type { MethodAnalysis } from "@/engine/experiment";
import { METHOD_LABEL, type Method } from "@/engine/types";
import { METHOD_COLOR } from "./lab-ui";

const TICK = { fill: "var(--muted-foreground)", fontSize: 11 };
const AXIS_LINE = { stroke: "var(--border)" };
const TASK_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

interface TipEntry {
  name?: string | number;
  value?: number | string | (number | string)[];
  color?: string;
  payload?: Record<string, unknown>;
}

function ChartTip({
  active,
  payload,
  label,
  title,
  unit = "%",
}: {
  active?: boolean;
  payload?: TipEntry[];
  label?: string | number;
  title?: (label: string | number | undefined, entry: TipEntry | undefined) => string;
  unit?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-md border border-border bg-popover px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-medium">{title ? title(label, payload[0]) : String(label ?? "")}</p>
      {payload.map((e, i) => (
        <p key={i} className="num flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: e.color }} />
          <span className="text-muted-foreground">{e.name}</span>
          <span className="ml-auto pl-3">
            {typeof e.value === "number" ? `${e.value.toFixed(1)}${unit}` : "—"}
          </span>
        </p>
      ))}
    </div>
  );
}

function Frame({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div className="h-72 w-full" role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        {children as React.ReactElement}
      </ResponsiveContainer>
    </div>
  );
}

const axisLabel = (value: string, vertical = false) =>
  vertical
    ? {
        value,
        angle: -90,
        position: "insideLeft" as const,
        fill: "var(--muted-foreground)",
        fontSize: 11,
        style: { textAnchor: "middle" as const },
      }
    : {
        value,
        position: "insideBottom" as const,
        offset: -4,
        fill: "var(--muted-foreground)",
        fontSize: 11,
      };

/** Task-by-task accuracy matrix. Rows: after training on task i. Columns: tested task j. */
export function AccuracyHeatmap({ matrix }: { matrix: number[][] }) {
  const T = matrix.length;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-1 text-center">
        <thead>
          <tr>
            <th className="w-24 text-left text-[10px] font-normal text-muted-foreground">
              Trained ↓ / Tested →
            </th>
            {Array.from({ length: T }, (_, j) => (
              <th key={j} className="text-[11px] font-medium text-muted-foreground">
                Task {j + 1}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {matrix.map((row, i) => (
            <tr key={i}>
              <th className="text-left text-[11px] font-medium whitespace-nowrap text-muted-foreground">
                After task {i + 1}
              </th>
              {row.map((v, j) => {
                const learned = j <= i;
                const strength = Math.max(0, Math.min(1, (v - 0.5) / 0.5));
                return (
                  <td
                    key={j}
                    title={`After task ${i + 1}, accuracy on task ${j + 1}: ${(v * 100).toFixed(1)}%${learned ? "" : " (not trained yet)"}`}
                    className={`num rounded-md px-1 py-2.5 text-xs ${learned ? "" : "border border-dashed border-border text-muted-foreground italic"}`}
                    style={
                      learned
                        ? {
                            backgroundColor: `color-mix(in oklab, var(--primary) ${Math.round(8 + strength * 62)}%, var(--muted))`,
                            color: strength > 0.6 ? "var(--primary-foreground)" : "var(--foreground)",
                          }
                        : undefined
                    }
                  >
                    {(v * 100).toFixed(0)}%
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Accuracy on each task as later tasks are learned (one method). */
export function SequentialAccuracyChart({ matrix }: { matrix: number[][] }) {
  const T = matrix.length;
  const data = matrix.map((row, i) => {
    const point: Record<string, number | string | null> = { step: `After task ${i + 1}` };
    row.forEach((v, j) => {
      point[`t${j}`] = j <= i ? v * 100 : null;
    });
    return point;
  });
  return (
    <Frame label="Test accuracy per task after each sequential task">
      <LineChart data={data} margin={{ top: 8, right: 16, bottom: 18, left: 4 }}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="step" tick={TICK} axisLine={AXIS_LINE} tickLine={false} />
        <YAxis
          domain={[40, 100]}
          tick={TICK}
          axisLine={AXIS_LINE}
          tickLine={false}
          unit="%"
          label={axisLabel("Test accuracy", true)}
        />
        <ReferenceLine
          y={50}
          stroke="var(--muted-foreground)"
          strokeDasharray="4 4"
          label={{ value: "chance", fill: "var(--muted-foreground)", fontSize: 10, position: "insideBottomRight" }}
        />
        <Tooltip content={<ChartTip />} />
        <Legend wrapperStyle={{ fontSize: 11 }} verticalAlign="top" height={28} />
        {Array.from({ length: T }, (_, j) => (
          <Line
            key={j}
            type="linear"
            dataKey={`t${j}`}
            name={`Task ${j + 1} · ${TASK_DEFS[j]?.name ?? ""}`}
            stroke={TASK_COLORS[j % TASK_COLORS.length] ?? "var(--chart-1)"}
            strokeWidth={2}
            dot={{ r: 3 }}
            isAnimationActive={false}
            connectNulls={false}
          />
        ))}
      </LineChart>
    </Frame>
  );
}

/** Mean accuracy over tasks learned so far, per method. */
export function AverageAccuracyChart({
  series,
}: {
  series: { method: Method; values: number[] }[];
}) {
  const steps = series[0]?.values.length ?? 0;
  const data = Array.from({ length: steps }, (_, i) => {
    const point: Record<string, number | string> = { step: `After task ${i + 1}` };
    for (const s of series) point[s.method] = (s.values[i] ?? 0) * 100;
    return point;
  });
  return (
    <Frame label="Average accuracy over learned tasks, per method">
      <LineChart data={data} margin={{ top: 8, right: 16, bottom: 18, left: 4 }}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="step" tick={TICK} axisLine={AXIS_LINE} tickLine={false} />
        <YAxis
          domain={[40, 100]}
          tick={TICK}
          axisLine={AXIS_LINE}
          tickLine={false}
          unit="%"
          label={axisLabel("Average accuracy", true)}
        />
        <Tooltip content={<ChartTip />} />
        <Legend wrapperStyle={{ fontSize: 11 }} verticalAlign="top" height={28} />
        {series.map((s) => (
          <Line
            key={s.method}
            type="linear"
            dataKey={s.method}
            name={METHOD_LABEL[s.method]}
            stroke={METHOD_COLOR[s.method]}
            strokeWidth={2}
            dot={{ r: 3 }}
            isAnimationActive={false}
          />
        ))}
      </LineChart>
    </Frame>
  );
}

export type BudgetMetric = "retention" | "forgetting";

/** Retention or forgetting against memory budget, one line per method. */
export function BudgetChart({
  analysis,
  metric,
  target,
  showCliffs = false,
}: {
  analysis: MethodAnalysis[];
  metric: BudgetMetric;
  target?: number;
  showCliffs?: boolean;
}) {
  const budgets = analysis[0]?.points.map((p) => p.budget) ?? [];
  const replicated = (analysis[0]?.points[0]?.n ?? 1) >= 2;
  const data = budgets.map((b) => {
    const row: Record<string, number | string> = { budget: String(b) };
    for (const a of analysis) {
      const p = a.points.find((x) => x.budget === b);
      if (!p) continue;
      row[a.method] = p[metric].mean * 100;
      row[`${a.method}_sd`] = p[metric].sd * 100;
    }
    return row;
  });
  const yLabel =
    metric === "retention" ? "Retention (% of learned accuracy)" : "Forgetting (percentage points)";
  return (
    <Frame label={`${yLabel} against memory budget`}>
      <LineChart data={data} margin={{ top: 8, right: 16, bottom: 18, left: 4 }}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey="budget"
          type="category"
          tick={TICK}
          axisLine={AXIS_LINE}
          tickLine={false}
          label={axisLabel("Memory budget (examples, tested values)")}
        />
        <YAxis
          domain={
            metric === "retention"
              ? [
                  (min: number) => Math.floor(Math.min(min, 50) / 10) * 10,
                  (max: number) => Math.max(100, Math.ceil(max / 5) * 5),
                ]
              : [
                  (min: number) => Math.min(0, Math.floor(min / 5) * 5),
                  (max: number) => Math.max(10, Math.ceil(max / 5) * 5),
                ]
          }
          tick={TICK}
          axisLine={AXIS_LINE}
          tickLine={false}
          unit={metric === "retention" ? "%" : ""}
          label={axisLabel(yLabel, true)}
        />
        {showCliffs
          ? analysis.map((a) =>
              a.cliff.cliff ? (
                <ReferenceArea
                  key={a.method}
                  x1={String(a.cliff.cliff.lowBudget)}
                  x2={String(a.cliff.cliff.highBudget)}
                  fill={METHOD_COLOR[a.method]}
                  fillOpacity={0.12}
                  stroke={METHOD_COLOR[a.method]}
                  strokeOpacity={0.5}
                  strokeDasharray="3 3"
                />
              ) : null,
            )
          : null}
        {target !== undefined ? (
          <ReferenceLine
            y={target * 100}
            stroke="var(--success)"
            strokeDasharray="5 4"
            label={{
              value: `target ${(target * 100).toFixed(0)}%`,
              fill: "var(--success)",
              fontSize: 10,
              position: "insideTopRight",
            }}
          />
        ) : null}
        <Tooltip
          content={
            <ChartTip
              title={(l) => `Memory budget: ${String(l)} examples`}
              unit={metric === "retention" ? "%" : " pp"}
            />
          }
        />
        <Legend wrapperStyle={{ fontSize: 11 }} verticalAlign="top" height={28} />
        {analysis.map((a) => (
          <Line
            key={a.method}
            type="linear"
            dataKey={a.method}
            name={METHOD_LABEL[a.method]}
            stroke={METHOD_COLOR[a.method]}
            strokeWidth={2}
            strokeDasharray={a.method === "naive" ? "6 4" : "0"}
            dot={{ r: 3.5 }}
            isAnimationActive={false}
          >
            {replicated ? (
              <ErrorBar
                dataKey={`${a.method}_sd`}
                width={5}
                strokeWidth={1}
                stroke={METHOD_COLOR[a.method]}
                direction="y"
              />
            ) : null}
          </Line>
        ))}
      </LineChart>
    </Frame>
  );
}

/** New-task accuracy against retention: each point is one method at one budget. */
export function TradeoffChart({ analysis }: { analysis: MethodAnalysis[] }) {
  return (
    <Frame label="New learning against retention, one point per method and budget">
      <ScatterChart margin={{ top: 8, right: 20, bottom: 18, left: 4 }}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
        <XAxis
          type="number"
          dataKey="x"
          name="New learning"
          unit="%"
          domain={[
            (min: number) => Math.floor((min - 2) / 5) * 5,
            (max: number) => Math.min(100, Math.ceil((max + 1) / 5) * 5),
          ]}
          tick={TICK}
          axisLine={AXIS_LINE}
          tickLine={false}
          label={axisLabel("New learning: accuracy on the last task (%)")}
        />
        <YAxis
          type="number"
          dataKey="y"
          name="Retention"
          unit="%"
          domain={[
            (min: number) => Math.floor((min - 2) / 10) * 10,
            (max: number) => Math.max(100, Math.ceil(max / 5) * 5),
          ]}
          tick={TICK}
          axisLine={AXIS_LINE}
          tickLine={false}
          label={axisLabel("Retention of earlier tasks (%)", true)}
        />
        <ZAxis range={[70, 70]} />
        <Tooltip
          cursor={{ strokeDasharray: "3 3", stroke: "var(--border)" }}
          content={
            <ChartTip
              title={(_, e) =>
                `${String(e?.payload?.["label"] ?? "")} · budget ${String(e?.payload?.["budget"] ?? "")}`
              }
            />
          }
        />
        <Legend wrapperStyle={{ fontSize: 11 }} verticalAlign="top" height={28} />
        {analysis.map((a) => (
          <Scatter
            key={a.method}
            name={METHOD_LABEL[a.method]}
            data={a.points.map((p) => ({
              x: p.newLearning.mean * 100,
              y: p.retention.mean * 100,
              budget: p.budget,
              label: METHOD_LABEL[a.method],
            }))}
            fill={METHOD_COLOR[a.method]}
            isAnimationActive={false}
          >
            <LabelList
              dataKey="budget"
              position="top"
              style={{ fill: "var(--muted-foreground)", fontSize: 10 }}
            />
          </Scatter>
        ))}
      </ScatterChart>
    </Frame>
  );
}
