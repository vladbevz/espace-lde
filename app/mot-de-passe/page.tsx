import { Suspense } from "react";
import type { Metadata } from "next";
import { NewPasswordForm } from "./new-password-form";

export const metadata: Metadata = { title: "Nouveau mot de passe", robots: { index: false, follow: false } };

export default function Page() {
  // The one-time token is in the query string (runtime data): keep it behind Suspense.
  return (
    <Suspense>
      <NewPasswordForm />
    </Suspense>
  );
}
