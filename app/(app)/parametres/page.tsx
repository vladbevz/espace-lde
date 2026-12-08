import type { Metadata } from "next";
import { Settings } from "@/components/views/settings";

export const metadata: Metadata = { title: "Paramètres" };

export default function Page() {
  return <Settings />;
}
