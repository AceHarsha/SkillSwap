import type { Metadata } from "next";
import "./globals.css";
import { SkillSwapProvider } from "@/components/SkillSwapProvider";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "SkillSwap — Peer Skill Exchange & Time-Credit Platform",
  description:
    "Teach what you know. Learn what you need. Exchange peer mentoring sessions using time credits.",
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
