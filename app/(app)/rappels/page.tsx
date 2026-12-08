import { Suspense } from "react";
import type { Metadata } from "next";
import { Reminders } from "@/components/views/reminders";
import { Loading } from "@/components/common";

export const metadata: Metadata = { title: "Rappels" };

export default function Page() {
  // useSearchParams() (active tab) is runtime data: keep it behind Suspense.
  return (
    <Suspense fallback={<Loading />}>
      <Reminders />
    </Suspense>
  );
}
