import LoginForm from "@/components/LoginForm";
import Mark from "@/components/Mark";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ expired?: string; reset?: string }>;
}) {
  const { expired, reset } = await searchParams;
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden p-6">
      <div
        aria-hidden="true"
        className="grid-paper pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]"
      />
      <div className="glass contour relative w-full max-w-md rounded-3xl p-9">
        <div className="flex items-center gap-2.5">
          <Mark className="h-9 w-9" />
          <span className="font-display text-3xl font-semibold tracking-tight text-ink-950">
            Shiksha<span className="text-aqua-700">OS</span>
          </span>
        </div>
        <p className="mt-2 text-sm text-ink-500">Sign in to your institute</p>
        {expired && (
          <p className="mt-4 rounded-xl bg-marigold-300/25 px-3 py-2 text-sm text-marigold-700">Your session expired. Please sign in again.</p>
        )}
        {reset && (
          <p className="mt-4 rounded-xl bg-aqua-100/60 px-3 py-2 text-sm text-aqua-700">Password updated. Sign in with your new password.</p>
        )}
        <LoginForm />
      </div>
    </main>
  );
}
