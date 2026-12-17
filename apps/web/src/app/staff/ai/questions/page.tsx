import Link from "next/link";
import AiStatusBanner from "@/components/AiStatusBanner";
import QuestionDrafter from "@/components/QuestionDrafter";

export default function AiQuestionsPage() {
  return (
    <div className="space-y-6">
      <div>
        <Link href="/staff/questions" className="text-sm text-ink-500 hover:underline">
          ← Question bank
        </Link>
        <h1 className="mt-1 font-display text-3xl text-ink-950 font-semibold">AI question drafts</h1>
        <p className="mt-1 max-w-2xl text-sm text-ink-600">
          Describe a topic and the AI writes multiple-choice drafts. Nothing reaches the question bank until you have read, edited and saved it.
        </p>
      </div>
      <AiStatusBanner need="questions" />
      <QuestionDrafter />
    </div>
  );
}
