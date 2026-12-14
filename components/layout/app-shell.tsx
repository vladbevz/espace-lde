"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, LayoutDashboard, LogOut, Menu, Plus, Users } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { NewVisitProvider, useNewVisit } from "@/components/visits/new-visit-dialog";
import { RepositoryInit } from "@/components/layout/data-gate";
import { NAV_ITEMS, isActive } from "@/components/layout/nav-items";
import { useRepoQuery, useToday } from "@/hooks/use-repository";
import { reminderGroup } from "@/lib/reminders";
import { cn } from "@/lib/utils";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { supabaseConfigured } from "@/lib/supabase/env";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <NewVisitProvider>
      <div className="min-h-dvh bg-white md:pl-60">
        <React.Suspense fallback={<Sidebar pathname="" />}>
          <WithPathname render={(pathname) => <Sidebar pathname={pathname} />} />
        </React.Suspense>
        <MobileHeader />
        <main className="mx-auto w-full max-w-6xl px-4 pt-6 pb-28 md:px-10 md:pt-10 md:pb-16">
          <RepositoryInit />
          {children}
        </main>
        <React.Suspense fallback={<BottomNav pathname="" />}>
          <WithPathname render={(pathname) => <BottomNav pathname={pathname} />} />
        </React.Suspense>
      </div>
    </NewVisitProvider>
  );
}

/** usePathname() is runtime data under Cache Components: read it inside a Suspense boundary. */
function WithPathname({ render }: { render: (pathname: string) => React.ReactNode }) {
  return <>{render(usePathname())}</>;
}

function useLogout() {
  const router = useRouter();
  return () => {
    const done = () => {
      router.replace("/login");
      router.refresh();
    };
    if (supabaseConfigured) void supabaseBrowser().auth.signOut().finally(done);
    else done();
  };
}

/** Number of open reminders overdue or due within 7 days (nav badge). */
function RemindersBadge({ className }: { className?: string }) {
  const today = useToday();
  const count = useRepoQuery((r) =>
    // Only what needs her: clients without e-mail to call (e-mails leave on their own)
    r.listReminders().then((rs) => rs.filter((x) => reminderGroup(x, today) === "a_contacter").length),
  );
  if (!count) return null;
  return (
    <span className={cn("inline-flex h-4 min-w-4 items-center justify-center bg-black px-1 text-[9px] font-semibold text-white", className)}>
      {count}
    </span>
  );
}

function Sidebar({ pathname }: { pathname: string }) {
  const { openNewVisit } = useNewVisit();
  const logout = useLogout();

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-zinc-100 bg-white md:flex">
      <Link href="/" className="flex justify-center px-6 pt-8 pb-6 transition-opacity hover:opacity-70">
        <Logo />
      </Link>
      <div className="px-5 pb-5">
        <Button className="w-full" onClick={() => openNewVisit()}>
          <Plus />
          Nouvelle visite
        </Button>
      </div>
      <nav className="flex-1 overflow-y-auto border-t border-zinc-100 px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 border-l-2 px-3 py-2.5 text-xs uppercase tracking-widest transition-colors",
                active ? "border-black bg-zinc-50 text-black" : "border-transparent text-zinc-500 hover:text-black",
              )}
            >
              <item.icon className="size-4" strokeWidth={1.5} />
              <span className="flex-1">{item.label}</span>
              {item.href === "/rappels" && <RemindersBadge />}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-zinc-100 px-6 py-4">
        <p className="font-glacial text-[10px] uppercase tracking-[0.3em] text-zinc-400">Anastasiia Lymar</p>
        <button onClick={logout} className="mt-2 flex items-center gap-2 text-xs uppercase tracking-widest text-zinc-500 hover:text-black">
          <LogOut className="size-3.5" strokeWidth={1.5} />
          Déconnexion
        </button>
      </div>
    </aside>
  );
}

function MobileHeader() {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-center border-b border-zinc-100 bg-white/95 backdrop-blur-sm md:hidden">
      <Link href="/" aria-label="Accueil">
        <Logo pro={false} />
      </Link>
      <span className="absolute right-4 border border-zinc-200 px-1.5 py-px font-glacial text-[8px] uppercase tracking-[0.3em] text-zinc-500">
        Pro
      </span>
    </header>
  );
}

function BottomNav({ pathname }: { pathname: string }) {
  const { openNewVisit } = useNewVisit();
  const [moreOpen, setMoreOpen] = React.useState(false);
  const logout = useLogout();
  const moreActive = NAV_ITEMS.slice(3).some((i) => isActive(pathname, i.href));

  const tab = (href: string, label: string, Icon: typeof Users, badge?: React.ReactNode) => {
    const active = isActive(pathname, href);
    return (
      <Link
        href={href}
        className={cn(
          "relative flex flex-1 flex-col items-center justify-center gap-1 text-[9px] uppercase tracking-widest",
          active ? "text-black" : "text-zinc-400",
        )}
      >
        <Icon className="size-5" strokeWidth={active ? 2 : 1.5} />
        {label}
        {badge}
      </Link>
    );
  };

  return (
    <>
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white md:hidden">
        <div className="flex h-16 items-stretch">
          {tab("/", "Accueil", LayoutDashboard)}
          {tab("/clients", "Clientes", Users)}
          <div className="flex flex-1 items-center justify-center">
            <button
              onClick={() => openNewVisit()}
              aria-label="Nouvelle visite"
              className="-mt-7 flex size-16 flex-col items-center justify-center border-4 border-white bg-black text-white shadow-sm active:bg-zinc-800"
            >
              <Plus className="size-6" />
              <span className="text-[8px] uppercase tracking-widest">Visite</span>
            </button>
          </div>
          {tab("/rappels", "Rappels", Bell, <RemindersBadge className="absolute top-2 right-[calc(50%-20px)]" />)}
          <button
            onClick={() => setMoreOpen(true)}
            className={cn(
              "flex flex-1 flex-col items-center justify-center gap-1 text-[9px] uppercase tracking-widest",
              moreActive ? "text-black" : "text-zinc-400",
            )}
          >
            <Menu className="size-5" strokeWidth={1.5} />
            Plus
          </button>
        </div>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="pb-safe gap-0 border-t border-zinc-200">
          <SheetTitle className="label-caps px-6 pt-5 pb-2 font-sans font-normal">Menu</SheetTitle>
          <nav className="grid grid-cols-1 gap-px bg-zinc-100 p-px">
            {NAV_ITEMS.slice(3).map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMoreOpen(false)}
                className={cn(
                  "flex items-center gap-3 bg-white px-5 py-4 text-xs uppercase tracking-widest",
                  isActive(pathname, item.href) ? "text-black" : "text-zinc-500",
                )}
              >
                <item.icon className="size-4" strokeWidth={1.5} />
                {item.label}
              </Link>
            ))}
          </nav>
          <button
            onClick={logout}
            className="flex w-full items-center justify-center gap-2 px-6 py-5 text-xs uppercase tracking-widest text-zinc-500"
          >
            <LogOut className="size-3.5" strokeWidth={1.5} />
            Déconnexion
          </button>
        </SheetContent>
      </Sheet>
    </>
  );
}
