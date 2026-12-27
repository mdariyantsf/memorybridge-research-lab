import { createFileRoute } from "@tanstack/react-router";
import { ExperimentForm } from "@/components/experiment-form";
import { PageHeader } from "@/components/lab-ui";
import { RunStatus } from "@/components/run-status";

export const Route = createFileRoute("/lab")({
  head: () => ({
    meta: [
      { title: "Experiment Lab — MemoryBridge AI" },
      { name: "description", content: "Configure and run a real continual learning experiment in your browser." },
      { property: "og:title", content: "Experiment Lab — MemoryBridge AI" },
      { property: "og:description", content: "Configure and run a real continual learning experiment in your browser." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Lab,
});

function Lab() {
  return (
    <>
      <PageHeader
        eyebrow="Experiment lab"
        title="Experiment Lab"
        description="Configure one experiment and train the network. Results are saved only when every training run finishes."
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <ExperimentForm kind="single" />
        <RunStatus />
      </div>
    </>
  );
}
