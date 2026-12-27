export const pct = (v: number, digits = 1): string => `${(v * 100).toFixed(digits)}%`;

export const pp = (v: number, digits = 1): string =>
  `${v >= 0 ? "+" : "−"}${Math.abs(v * 100).toFixed(digits)} pp`;

export const pctPm = (mean: number, sd: number, n: number): string =>
  n >= 2 ? `${pct(mean)} ± ${(sd * 100).toFixed(1)}` : pct(mean);

export function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const seconds = (ms: number): string => `${(ms / 1000).toFixed(1)} s`;
