"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/common";
import { DEMO_COOKIE } from "@/lib/auth";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    // Mock: any credentials open the demo. Stage 2: Supabase Auth.
    document.cookie = `${DEMO_COOKIE}=1; path=/; max-age=${60 * 60 * 24 * 30}; SameSite=Lax`;
    router.replace("/");
    router.refresh();
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 py-12">
      <Logo size="lg" />
      <div className="mt-12 w-full max-w-sm border border-zinc-200 p-6 sm:p-8">
        <p className="label-caps mb-2 text-center">Accès réservé</p>
        <h1 className="mb-8 text-center font-heading text-3xl text-black">Connexion</h1>
        <form onSubmit={submit} className="flex flex-col gap-5">
          <Field label="E-mail" htmlFor="email">
            <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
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
          <Button type="submit" size="lg" className="mt-2 w-full">
            Se connecter
          </Button>
        </form>
      </div>
      <p className="mt-6 max-w-sm text-center text-xs text-zinc-400">
        Version de test : n&apos;importe quels identifiants ouvrent l&apos;espace. Les données restent dans ce navigateur.
      </p>
    </main>
  );
}
