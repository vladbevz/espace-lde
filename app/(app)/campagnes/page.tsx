import { Suspense } from "react";
import type { Metadata } from "next";
import { Campaigns } from "@/components/views/campaigns";

export const metadata: Metadata = { title: "Campagnes" };

export default function Page({ searchParams }: PageProps<"/campagnes">) {
  return (
    <Suspense fallback={null}>
      <CampaignsPage searchParams={searchParams} />
    </Suspense>
  );
}

/** `?vue=auto` opens the "E-mails automatiques" tab (old /emails links). */
async function CampaignsPage({ searchParams }: Pick<PageProps<"/campagnes">, "searchParams">) {
  const { vue } = await searchParams;
  return <Campaigns initialTab={vue === "auto" ? "auto" : "campagnes"} />;
}
