import type { Metadata } from "next";
import { Campaigns } from "@/components/views/campaigns";

export const metadata: Metadata = { title: "Campagnes" };

export default function Page() {
  return <Campaigns />;
}
