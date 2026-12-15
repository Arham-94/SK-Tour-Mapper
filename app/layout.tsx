import type { Metadata } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/ui";
import { SessionProvider } from "@/components/providers/SessionProvider";
import { Navbar } from "@/components/layout/Navbar";
import { DevRoleSwitcher } from "@/components/layout/DevRoleSwitcher";
import { isMockMode } from "@/lib/data";

export const metadata: Metadata = {
  title: "SK Tour Mapper — Smash Karts Tour Mapper",
  description:
    "Smash Karts Tour Mapper: competitive Smash Karts tournaments with KDR-balanced teams, schedules, brackets, and live standings.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased dark">
      <body className="min-h-full flex flex-col bg-[#060913] text-slate-100">
        <ToastProvider>
          <SessionProvider>
            <Navbar />
            <main className="flex-1 pb-20">{children}</main>
            <footer className="border-t border-slate-800/80 bg-[#050811] py-6 text-center text-xs text-slate-500">
              <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2">
                <span>
                  SK Tour Mapper // Developed & Designed by Pak, discord:
                  paksmasher
                </span>
                {/* <span className="font-mono text-slate-600">
                  {isMockMode ? "Local Mock Data Layer" : "Powered by Supabase"}
                </span> */}
              </div>
            </footer>
            <DevRoleSwitcher />
          </SessionProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
