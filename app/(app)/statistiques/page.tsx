import type { Metadata } from "next";
import { Statistics } from "@/components/views/statistics";

export const metadata: Metadata = { title: "Statistiques" };

export default function Page() {
  return <Statistics />;
}
