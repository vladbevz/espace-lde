import { cn } from "@/lib/utils";

/** Same lockup as the header of lymardermoesthetic.fr, plus the "Espace Pro" label. */
export function Logo({ className, pro = true, size = "md" }: { className?: string; pro?: boolean; size?: "md" | "lg" }) {
  return (
    <span className={cn("inline-flex flex-col items-center leading-tight", className)}>
      <span
        className={cn(
          "font-logo font-light uppercase tracking-[0.25em] text-black",
          size === "lg" ? "text-3xl" : "text-xl",
        )}
      >
        Lymar
      </span>
      <span className={cn("font-glacial uppercase tracking-[0.3em] text-zinc-500", size === "lg" ? "text-[11px]" : "text-[9px]")}>
        Dermo Esthetic
      </span>
      {pro && (
        <span className="mt-1.5 border border-zinc-200 px-1.5 py-px font-glacial text-[8px] uppercase tracking-[0.3em] text-zinc-500">
          Espace Pro
        </span>
      )}
    </span>
  );
}
