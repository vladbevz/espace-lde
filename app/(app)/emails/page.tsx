import type { Metadata } from "next";
import { Emails } from "@/components/views/emails";

export const metadata: Metadata = { title: "Modèles d'\''e-mails" };

export default function Page() {
  return <Emails />;
}
