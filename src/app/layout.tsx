import type { Metadata, Viewport } from "next";
import { BASE_PATH } from "@/lib/asset";
import { VIEW_SCRIPT } from "@/lib/view";
import { Offline } from "@/components/app/Offline";
import "./fonts.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ayet Hafızası",
  description: "Kur'an Arapçası: harflerden başlayıp namaz surelerini anlayarak okumaya götüren Türkçe dersler.",
  applicationName: "Ayet Hafızası",
  manifest: `${BASE_PATH}/manifest.webmanifest`,
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Ayet Hafızası" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#F6EFE0",
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // Yazı boyu ve tema, sayfa çizilmeden önce betikle yazılır; sunucudaki HTML'de bulunmaz
    <html lang="tr" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: VIEW_SCRIPT }} /></head>
      <body>{children}<Offline /></body>
    </html>
  );
}
