import AiStatusBanner from "@/components/AiStatusBanner";
import DoubtSolver from "@/components/DoubtSolver";

export default function AskPage() {
  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-xl font-semibold">Ask AI</h1>
      <p className="text-sm text-slate-600">Stuck on something? Ask a question and get a step-by-step explanation.</p>
      <AiStatusBanner need="general" />
      <DoubtSolver />
    </div>
  );
}
