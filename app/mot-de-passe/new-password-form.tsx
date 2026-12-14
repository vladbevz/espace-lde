"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/common";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { supabaseConfigured } from "@/lib/supabase/env";

// Opened from the "Mot de passe oublié" e-mail: checks the one-time token, then lets her choose a new password.

const MIN_LENGTH = 8;

export function NewPasswordForm() {
  const router = useRouter();
  const token = useSearchParams().get("token_hash");
  const [state, setState] = React.useState<"checking" | "ready" | "invalid">("checking");
  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [error, setError] = React.useState("");
  const [pending, setPending] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    async function check() {
      if (!supabaseConfigured || !token) return setState("invalid");
      const { error: otpError } = await supabaseBrowser().auth.verifyOtp({ token_hash: token, type: "recovery" });
      // A reload after the token was used: the session it opened is still valid
      const ok = !otpError || !!(await supabaseBrowser().auth.getUser()).data.user;
      if (!cancelled) setState(ok ? "ready" : "invalid");
    }
    void check();
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < MIN_LENGTH) return setError(`Au moins ${MIN_LENGTH} caractères.`);
    if (password !== confirm) return setError("Les deux mots de passe ne sont pas identiques.");
    setPending(true);
    const { error: updateError } = await supabaseBrowser().auth.updateUser({ password });
    setPending(false);
    if (updateError) return setError("Le mot de passe n'a pas pu être changé. Demandez un nouveau lien.");
    toast.success("Mot de passe changé");
    router.replace("/");
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 py-12">
      <Logo size="lg" />
      <div className="mt-12 w-full max-w-sm border border-zinc-200 p-6 sm:p-8">
        <h1 className="mb-8 text-center font-heading text-3xl text-black">Nouveau mot de passe</h1>
        {state === "checking" && <p className="text-center text-sm text-zinc-600">Vérification du lien…</p>}
        {state === "invalid" && (
          <div className="grid gap-5 text-center">
            <p className="text-sm text-zinc-700">Ce lien n&apos;est plus valable (il sert une seule fois, pendant une heure).</p>
            <Link href="/login" className="text-sm text-black underline">
              Demander un nouveau lien
            </Link>
          </div>
        )}
        {state === "ready" && (
          <form onSubmit={submit} className="flex flex-col gap-5">
            <Field label="Nouveau mot de passe" htmlFor="new-password" hint={`Au moins ${MIN_LENGTH} caractères.`}>
              <Input id="new-password" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Field label="Encore une fois" htmlFor="confirm-password">
              <Input id="confirm-password" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </Field>
            {error && (
              <p role="alert" className="text-sm text-red-700">
                {error}
              </p>
            )}
            <Button type="submit" size="lg" className="mt-2 w-full" disabled={pending}>
              {pending ? "Enregistrement…" : "Enregistrer"}
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}
