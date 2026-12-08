import type { Metadata } from "next";
import { Prestations } from "@/components/views/prestations";

export const metadata: Metadata = { title: "Prestations" };

export default function Page() {
  return <Prestations />;
}
