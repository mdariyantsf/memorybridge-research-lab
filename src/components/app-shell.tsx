import { Link } from "@tanstack/react-router";
import {
  Activity,
  BookOpen,
  FileText,
  FlaskConical,
  History,
  LayoutDashboard,
  Mountain,
} from "lucide-react";
import type { ReactNode } from "react";
import { useRunner } from "@/state/runner";

const NAV = [
  { to: "/", label: "Overview", icon: LayoutDashboard },
  { to: "/lab", label: "Experiment Lab", icon: FlaskConical },
  { to: "/cliff", label: "Memory Cliff Detector", icon: Mountain },
  { to: "/results", label: "Results & Analysis", icon: Activity },
  { to: "/report", label: "Research Report", icon: FileText },
  { to: "/history", label: "Experiment History", icon: History },
  { to: "/methodology", label: "Methodology", icon: BookOpen },
] as const;

function Brand() {
  return (
    <Link to="/" className="flex items-center gap-2.5">
      <img src="/favicon.svg" alt="" className="h-8 w-8 rounded-md" />
      <span className="leading-tight">
        <span className="block text-sm font-semibold tracking-wide">MEMORYBRIDGE AI</span>
        <span className="block text-[11px] text-muted-foreground">Continual Learning Lab</span>
      </span>
    </Link>
  );
}

function RunPill() {
  const { state } = useRunner();
  if (state.status !== "running") return null;
  const { completedEpochs, totalEpochs } = state.progress;
  const p = totalEpochs > 0 ? Math.floor((completedEpochs / totalEpochs) * 100) : 0;
  return (
    <span
      className="num inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-[11px] text-primary"
      role="status"
    >
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
      Training {p}%
    </span>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-border bg-panel lg:flex">
        <div className="border-b border-border px-5 py-5">
          <Brand />
        </div>
        <nav className="flex-1 space-y-0.5 p-3" aria-label="Main">
          {NAV.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              activeOptions={{ exact: to === "/", includeSearch: false }}
              className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              activeProps={{ className: "bg-secondary !text-foreground [&_svg]:text-primary" }}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {label}
            </Link>
          ))}
        </nav>
        <div className="space-y-3 border-t border-border p-4">
          <RunPill />
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Synthetic research data. All training runs in your browser; nothing is uploaded.
          </p>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 border-b border-border bg-panel lg:hidden">
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <Brand />
            <RunPill />
          </div>
          <nav className="flex gap-1 overflow-x-auto px-3 pb-2" aria-label="Main">
            {NAV.map(({ to, label }) => (
              <Link
                key={to}
                to={to}
                activeOptions={{ exact: to === "/", includeSearch: false }}
                className="shrink-0 rounded-md px-3 py-1.5 text-xs whitespace-nowrap text-muted-foreground"
                activeProps={{ className: "bg-secondary !text-foreground" }}
              >
                {label}
              </Link>
            ))}
          </nav>
        </header>
        <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-9">{children}</main>
      </div>
    </div>
  );
}
