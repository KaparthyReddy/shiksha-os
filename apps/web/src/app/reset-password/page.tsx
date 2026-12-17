import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import { Label, inputClass } from "@/components/ui";
import { resetPasswordAction } from "./actions";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-2xl glass p-8 shadow-sm">
        <h1 className="font-display text-3xl text-ink-950 font-semibold tracking-tight">Choose a new password</h1>
        {!token ? (
          <>
            <p className="mt-4 text-sm text-ink-600">This link is missing its token. Request a fresh reset link.</p>
            <Link href="/forgot-password" className="mt-4 inline-block text-sm text-aqua-700 hover:underline">
              Request a new link
            </Link>
          </>
        ) : (
          <div className="mt-6">
            <ActionForm action={resetPasswordAction} submitLabel="Set new password">
              <input type="hidden" name="token" value={token} />
              <Label text="New password">
                <input name="newPassword" type="password" required minLength={8} autoComplete="new-password" className={inputClass} />
              </Label>
              <Label text="Confirm new password">
                <input name="confirmPassword" type="password" required minLength={8} autoComplete="new-password" className={inputClass} />
              </Label>
              <p className="text-xs text-ink-500">At least 8 characters. Links work once and expire after an hour.</p>
            </ActionForm>
          </div>
        )}
      </div>
    </main>
  );
}
