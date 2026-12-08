import type { Metadata } from "next";
import { ImportPlanity } from "@/components/views/import";

export const metadata: Metadata = { title: "Import Planity" };

export default function Page() {
  return <ImportPlanity />;
}
