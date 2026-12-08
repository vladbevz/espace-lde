import Link from "next/link";
import { SETTINGS_SECTIONS } from "@/components/layout/nav-items";
import { cn } from "@/lib/utils";

/** Tabs linking the Paramètres sub-pages (current page passed explicitly: no runtime hook needed). */
export function SettingsTabs({ current }: { current: string }) {
  return (
    <nav className="-mx-4 mb-6 overflow-x-auto px-4 md:mx-0 md:px-0" aria-label="Paramètres">
      <div className="flex min-w-max border-b border-zinc-200">
        {SETTINGS_SECTIONS.map((s) => (
          <Link
            key={s.href}
            href={s.href}
            aria-current={s.href === current ? "page" : undefined}
            className={cn(
              "-mb-px flex items-center gap-2 border-b-2 px-3 py-3 text-xs uppercase tracking-widest whitespace-nowrap md:px-4",
              s.href === current ? "border-black text-black" : "border-transparent text-zinc-500 hover:text-black",
            )}
          >
            <s.icon className="size-3.5" strokeWidth={1.5} />
            {s.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
