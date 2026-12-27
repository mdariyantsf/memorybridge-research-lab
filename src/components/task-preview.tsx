import { useMemo } from "react";
import { generateTask, INPUT_DIM } from "@/engine/benchmark";

/** Scatter plot of the actual generated training points of one task. */
export function TaskPreview({ seed, taskIndex }: { seed: number; taskIndex: number }) {
  const task = useMemo(() => generateTask(seed, taskIndex), [seed, taskIndex]);
  const pts: { cx: number; cy: number; cls: number }[] = [];
  for (let k = 0; k < task.train.n; k++) {
    pts.push({
      cx: 50 + (task.train.x[k * INPUT_DIM] ?? 0) * 46,
      cy: 50 - (task.train.x[k * INPUT_DIM + 1] ?? 0) * 46,
      cls: task.train.y[k] ?? 0,
    });
  }
  return (
    <figure className="rounded-lg border border-border bg-panel p-3">
      <svg
        viewBox="0 0 100 100"
        className="aspect-square w-full"
        role="img"
        aria-label={`Training points of task ${taskIndex + 1}: ${task.def.name}`}
      >
        <rect x="4" y="4" width="92" height="92" fill="none" stroke="var(--border)" />
        {pts.map((p, i) => (
          <circle
            key={i}
            cx={p.cx.toFixed(2)}
            cy={p.cy.toFixed(2)}
            r="1.5"
            fill={p.cls === 1 ? "var(--primary)" : "var(--method-naive)"}
            opacity="0.85"
          />
        ))}
      </svg>
      <figcaption className="mt-2">
        <p className="text-xs font-medium">
          Task {taskIndex + 1} · {task.def.name}
        </p>
        <p className="num text-[11px] text-muted-foreground">{task.def.rule}</p>
      </figcaption>
    </figure>
  );
}
