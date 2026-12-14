"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/common";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { supabaseConfigured } from "@/lib/supabase/env";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState("");
  const [pending, setPending] = React.useState(false);
  // "Mot de passe oublié": same card, e-mail only, then a confirmation
  const [mode, setMode] = React.useState<"login" | "forgot" | "sent">("login");

  async function requestReset(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError("");
    try {
      if (supabaseConfigured) {
        const res = await fetch("/api/password/forgot", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim() }),
        });
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok)
          return setError(
            json.error ?? "Envoi impossible. Réessayez dans un instant.",
          );
      }
      setMode("sent");
    } catch {
      setError("Envoi impossible. Vérifiez votre réseau.");
    } finally {
      setPending(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError("");
    try {
      // Local checkout without Supabase settings: the in-browser mock needs no account
      if (supabaseConfigured) {
        const supabase = supabaseBrowser();
        const { data, error: authError } =
          await supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
          });
        if (authError || !data.user) {
          setError(
            authError?.message.includes("Email not confirmed")
              ? "Adresse e-mail non confirmée."
              : "E-mail ou mot de passe incorrect.",
          );
          return;
        }
        // A valid account that is not in app_users would only see empty screens (RLS): say so instead.
        const { data: staff } = await supabase
          .from("app_users")
          .select("user_id")
          .eq("user_id", data.user.id)
          .maybeSingle();
        if (!staff) {
          await supabase.auth.signOut();
          setError("Ce compte n'a pas accès à l'espace pro.");
          return;
        }
      }
      router.replace("/");
      router.refresh();
    } catch {
      setError("Connexion impossible. Vérifiez votre réseau.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 py-12">
      <Logo size="lg" />
      <div className="mt-12 w-full max-w-sm border border-zinc-200 p-6 sm:p-8">
        <p className="label-caps mb-2 text-center">Accès réservé</p>
        <h1 className="mb-8 text-center font-heading text-3xl text-black">
          {mode === "login" ? "Connexion" : "Mot de passe oublié"}
        </h1>
        {mode === "sent" && (
          <div className="grid gap-5">
            <p className="text-sm text-zinc-700">
              Si <span className="text-black">{email.trim()}</span> a accès à
              l&apos;espace, un e-mail vient de partir avec un lien pour choisir
              un nouveau mot de passe. Il est valable une heure. Pensez à
              regarder dans les spams.
            </p>
            <Button
              variant="outline"
              size="lg"
              className="w-full"
              onClick={() => setMode("login")}
            >
              Retour à la connexion
            </Button>
          </div>
        )}
        {mode === "forgot" && (
          <form onSubmit={requestReset} className="flex flex-col gap-5">
            <p className="text-sm text-zinc-700">
              Indiquez votre e-mail : vous recevrez un lien pour choisir un
              nouveau mot de passe.
            </p>
            <Field label="E-mail" htmlFor="reset-email">
              <Input
                id="reset-email"
                type="email"
                autoComplete="email"
                required
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            {error && (
              <p role="alert" className="text-sm text-red-700">
                {error}
              </p>
            )}
            <Button
              type="submit"
              size="lg"
              className="mt-2 w-full"
              disabled={pending}
            >
              {pending ? "Envoi…" : "Recevoir le lien"}
            </Button>
            <button
              type="button"
              onClick={() => {
                setError("");
                setMode("login");
              }}
              className="text-sm text-zinc-600 underline hover:text-black"
            >
              Retour à la connexion
            </button>
          </form>
        )}
        {mode === "login" && (
          <form onSubmit={submit} className="flex flex-col gap-5">
            <Field label="E-mail" htmlFor="email">
              <Input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Field label="Mot de passe" htmlFor="password">
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            {error && (
              <p role="alert" className="text-sm text-red-700">
                {error}
              </p>
            )}
            <Button
              type="submit"
              size="lg"
              className="mt-2 w-full"
              disabled={pending}
            >
              {pending ? "Connexion…" : "Se connecter"}
            </Button>
            <button
              type="button"
              onClick={() => {
                setError("");
                setMode("forgot");
              }}
              className="text-sm text-zinc-600 underline hover:text-black"
            >
              Mot de passe oublié ?
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
