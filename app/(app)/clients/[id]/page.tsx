import { Suspense } from "react";
import type { Metadata } from "next";
import { ClientDetail } from "@/components/views/client-detail";
import { Loading } from "@/components/common";

export const metadata: Metadata = { title: "Fiche cliente" };

export default function Page() {
  // useParams() is runtime data with Cache Components: keep it behind Suspense.
  return (
    <Suspense fallback={<Loading />}>
      <ClientDetail />
    </Suspense>
  );
}
