import {
  BarChart3,
  Bell,
  FileUp,
  History,
  LayoutDashboard,
  Mail,
  Settings,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  short?: string;
  icon: LucideIcon;
}

/** Main menu, kept short on purpose. E-mails, history and import live under Paramètres. */
export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Tableau de bord", short: "Accueil", icon: LayoutDashboard },
  { href: "/clients", label: "Clientes", icon: Users },
  { href: "/rappels", label: "Rappels", icon: Bell },
  { href: "/prestations", label: "Prestations", icon: Sparkles },
  { href: "/statistiques", label: "Statistiques", icon: BarChart3 },
  { href: "/parametres", label: "Paramètres", icon: Settings },
];

/** Sub-sections shown as tabs on the Paramètres pages. */
export const SETTINGS_SECTIONS: NavItem[] = [
  { href: "/parametres", label: "Général", icon: Settings },
  { href: "/emails", label: "Modèles d'e-mails", icon: Mail },
  { href: "/historique", label: "Historique des envois", icon: History },
  { href: "/import", label: "Import Planity", icon: FileUp },
];

export function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  if (href === "/parametres") return SETTINGS_SECTIONS.some((s) => pathname === s.href || pathname.startsWith(`${s.href}/`));
  return pathname === href || pathname.startsWith(`${href}/`);
}
