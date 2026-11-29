import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { Sidebar, TopBar } from "@/components/client";
import { api } from "@/lib/hindsight";
import "./globals.css";

const geist = Geist({ subsets: ["latin", "cyrillic"], variable: "--font-geist" });
const geistMono = Geist_Mono({ subsets: ["latin", "cyrillic"], variable: "--font-geist-mono" });

export const metadata: Metadata = { title: "Hindsight · память" };
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const banks = await api.listBanks().catch(() => null);
  return (
    <html lang="ru" className={`${geist.variable} ${geistMono.variable}`}>
      <body className="font-sans">
        <div className="flex min-h-screen">
          <Suspense>
            <Sidebar banks={banks} />
          </Suspense>
          <div className="min-w-0 flex-1">
            <Suspense>
              <TopBar banks={banks?.map((b) => b.bank_id) ?? []} />
            </Suspense>
            <main className="mx-auto min-h-[calc(100vh-57px)] max-w-6xl border-x border-line bg-canvas/80 px-5 py-10 md:px-10">{children}</main>
          </div>
        </div>
      </body>
    </html>
  );
}
