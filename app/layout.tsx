import type { Metadata } from "next";
import { cookies } from "next/headers";
import { LOCALE_COOKIE, dirFor, parseLocale } from "@/lib/locale";
import "./globals.css";

export const metadata: Metadata = {
  title: "Compliance Tracker",
  description: "License and certificate compliance tracking for UAE healthcare SMEs",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = parseLocale((await cookies()).get(LOCALE_COOKIE)?.value);
  return (
    <html lang={locale} dir={dirFor(locale)} className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
