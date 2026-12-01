import type { Metadata, Viewport } from "next";
import { Archivo, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";

const sans = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });
const mono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400", "500", "600"] });

const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "Portal Agent: browser automation demo by Kodevane", template: "%s · Kodevane Portal Agent" },
  description:
    "Watch an AI browser agent log in to a supplier portal with no API, copy every order to Google Sheets, adapt when the page is redesigned and ask before changing stock.",
  openGraph: { type: "website", siteName: "Kodevane" },
};

export const viewport: Viewport = { themeColor: "#1c1a17" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
