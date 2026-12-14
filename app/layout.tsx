import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

// Inter: chosen for legibility on a phone screen (Montserrat was too wide and light at small sizes)
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "Espace Pro — Lymar Dermo Esthetic", template: "%s — Espace Pro Lymar" },
  description: "Espace professionnel privé de Lymar Dermo Esthetic.",
  robots: { index: false, follow: false },
  appleWebApp: { title: "Lymar", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#FFFFFF",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full bg-white text-[#0A0A0A]">
        {children}
        <Toaster position="top-center" closeButton />
      </body>
    </html>
  );
}
