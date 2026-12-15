import type { Metadata } from "next";
import "./globals.css";
import { SkillSwapProvider } from "@/components/SkillSwapProvider";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:3000",
  ),
  title: "SkillSwap — Exchange Knowledge. Learn Together.",
  description:
    "A peer-to-peer skill exchange platform where students teach, learn and exchange time credits instead of money.",
  icons: {
    icon: [
      { url: "/brand/favicon.ico", sizes: "any" },
      { url: "/brand/skillswap-symbol.webp", type: "image/webp" },
    ],
    shortcut: "/brand/favicon.ico",
    apple: [{ url: "/brand/apple-touch-icon.png", sizes: "180x180" }],
  },
  openGraph: {
    title: "SkillSwap — Exchange Knowledge. Learn Together.",
    description:
      "A peer-to-peer skill exchange platform where students teach, learn and exchange time credits instead of money.",
    images: [
      {
        url: "/brand/skillswap-social-preview.png",
        width: 1200,
        height: 630,
        alt: "SkillSwap — Exchange Knowledge. Learn Together.",
      },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <SkillSwapProvider>
          <AppShell>{children}</AppShell>
        </SkillSwapProvider>
      </body>
    </html>
  );
}
