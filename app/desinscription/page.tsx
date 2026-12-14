import { Suspense } from "react";
import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";

export const metadata: Metadata = { title: "Désinscription" };

// Public page reached from the "Se désinscrire" link of a reminder e-mail.
// The link only opens this page; the actual change needs the button (POST), so mail scanners
// that open links cannot unsubscribe anyone.

type Search = Promise<{ c?: string; t?: string; ok?: string; invalide?: string }>;

export default function Page({ searchParams }: { searchParams: Search }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 py-12 text-center">
      <Logo size="lg" pro={false} />
      <div className="mt-12 w-full max-w-md border border-zinc-200 p-6 sm:p-8">
        <Suspense fallback={<p className="text-sm text-zinc-500">…</p>}>
          <Content searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function Content({ searchParams }: { searchParams: Search }) {
  const { c, t, ok, invalide } = await searchParams;
  if (ok) {
    return (
      <>
        <h1 className="font-heading text-3xl text-black">C&apos;est noté</h1>
        <p className="mt-4 text-sm text-zinc-600">
          Vous ne recevrez plus d&apos;e-mails de rappel de Lymar Dermo Esthetic. Vous pouvez toujours prendre rendez-vous
          quand vous le souhaitez.
        </p>
      </>
    );
  }
  if (invalide || !c || !t) {
    return (
      <>
        <h1 className="font-heading text-3xl text-black">Lien incomplet</h1>
        <p className="mt-4 text-sm text-zinc-600">
          Ce lien de désinscription n&apos;est pas valide. Répondez simplement à l&apos;e-mail reçu et nous vous retirerons de la
          liste.
        </p>
      </>
    );
  }
  return (
    <>
      <h1 className="font-heading text-3xl text-black">Se désinscrire</h1>
      <p className="mt-4 text-sm text-zinc-600">
        Vous ne recevrez plus les e-mails de rappel (retouche, entretien, anniversaire) de Lymar Dermo Esthetic.
      </p>
      <form method="post" action="/api/unsubscribe" className="mt-8">
        <input type="hidden" name="c" value={c} />
        <input type="hidden" name="t" value={t} />
        <input type="hidden" name="from" value="page" />
        <button
          type="submit"
          className="h-12 w-full bg-black px-6 text-xs font-medium tracking-widest text-white uppercase hover:bg-zinc-800"
        >
          Confirmer la désinscription
        </button>
      </form>
    </>
  );
}
