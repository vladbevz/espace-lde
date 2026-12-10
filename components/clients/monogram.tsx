import type { Client } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Square initials badge: makes each client read as a card at a glance. */
export function Monogram({ client, size = "md" }: { client: Pick<Client, "firstName" | "lastName">; size?: "md" | "lg" }) {
  const initials = `${client.firstName.trim().charAt(0)}${client.lastName.trim().charAt(0)}`.toUpperCase() || "?";
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center bg-warm font-heading text-black",
        size === "lg" ? "size-16 text-2xl" : "size-11 text-lg",
      )}
    >
      {initials}
    </span>
  );
}
