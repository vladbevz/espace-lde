import type { Metadata } from "next";
import { History } from "@/components/views/history";

export const metadata: Metadata = { title: "Historique" };

export default function Page() {
  return <History />;
}
