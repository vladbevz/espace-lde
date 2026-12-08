import type { Metadata } from "next";
import { ClientNew } from "@/components/views/client-new";

export const metadata: Metadata = { title: "Nouvelle cliente" };

export default function Page() {
  return <ClientNew />;
}
