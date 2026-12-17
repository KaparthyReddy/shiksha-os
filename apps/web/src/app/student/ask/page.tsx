import AiStatusBanner from "@/components/AiStatusBanner";
import DoubtSolver from "@/components/DoubtSolver";

export default function AskPage() {
  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="font-display text-3xl text-ink-950 font-semibold">Ask AI</h1>
      <p className="text-sm text-ink-600">Stuck on something? Ask a question and get a step-by-step explanation.</p>
      <AiStatusBanner need="general" />
      <DoubtSolver />
    </div>
  );
}
