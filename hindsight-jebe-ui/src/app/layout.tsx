import type { Metadata } from "next";
import { Suspense } from "react";
import { Sidebar, TopBar } from "@/components/client";
import { api } from "@/lib/hindsight";
import "./globals.css";

export const metadata: Metadata = { title: "Hindsight · память" };
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const banks = await api.listBanks().catch(() => null);
  return (
    <html lang="ru">
      <body className="font-sans">
        <div className="flex min-h-screen">
          <Suspense>
            <Sidebar banks={banks} />
          </Suspense>
          <div className="min-w-0 flex-1">
            <Suspense>
              <TopBar banks={banks?.map((b) => b.bank_id) ?? []} />
            </Suspense>
            <main className="mx-auto max-w-5xl px-6 py-8">{children}</main>
          </div>
        </div>
      </body>
    </html>
  );
}
