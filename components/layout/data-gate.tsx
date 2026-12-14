"use client";

import * as React from "react";
import { toast } from "sonner";
import { repository } from "@/lib/data";

// Loads the repository once in the browser (Supabase, or localStorage without configuration).
// Children always render: views show <Loading /> until their queries resolve, which keeps every
// segment prerenderable. A failed load or save surfaces as a toast instead of a silent spinner.
export function RepositoryInit() {
  React.useEffect(() => {
    const start = () =>
      repository.init().catch((e: unknown) =>
        toast.error("Impossible de charger les données", {
          description: e instanceof Error ? e.message : String(e),
          action: { label: "Réessayer", onClick: start },
          duration: Infinity,
        }),
      );
    void start();

    // Saves throw when Supabase refuses them; components do not all catch, so report here.
    const onRejection = (event: PromiseRejectionEvent) => {
      const message = event.reason instanceof Error ? event.reason.message : String(event.reason);
      toast.error("L'enregistrement a échoué", { description: message });
    };
    window.addEventListener("unhandledrejection", onRejection);
    return () => window.removeEventListener("unhandledrejection", onRejection);
  }, []);
  return null;
}
