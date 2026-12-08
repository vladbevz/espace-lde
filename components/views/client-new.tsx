"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PageHeader, Section } from "@/components/common";
import { ClientForm } from "@/components/clients/client-form";
import { repository } from "@/lib/data";
import { fullName } from "@/lib/format";

export function ClientNew() {
  const router = useRouter();
  return (
    <>
      <PageHeader eyebrow="Clientes" title="Nouvelle cliente" />
      <Section className="max-w-2xl">
        <ClientForm
          submitLabel="Créer la fiche"
          onCancel={() => router.back()}
          onSubmit={async (input) => {
            const c = await repository.createClient(input);
            toast.success(`Fiche créée : ${fullName(c)}`);
            router.replace(`/clients/${c.id}`);
          }}
        />
      </Section>
    </>
  );
}
