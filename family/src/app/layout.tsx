import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import { FamilyProvider } from "@/lib/family";
import { Gate } from "@/components/Gate";
import { I18nProvider } from "@/lib/i18n";
import "./globals.css";

const nunito = Nunito({ variable: "--font-nunito", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Nestly",
  description: "Our family, organised: calendar, lists and chores in one place.",
  applicationName: "Nestly",
  appleWebApp: { capable: true, title: "Nestly", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FBF6EF" },
    { media: "(prefers-color-scheme: dark)", color: "#1F1B18" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${nunito.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <I18nProvider>
          <FamilyProvider>
            <Gate>{children}</Gate>
          </FamilyProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
