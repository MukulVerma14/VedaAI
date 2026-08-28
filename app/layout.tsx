import "../lib/polyfill";
import type { Metadata } from "next";
import "./globals.css";
import { StageProvider } from "@/components/StageContext";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "AI Assessment Extraction & Answer Mapping",
  description: "Upload a question paper and an answer sheet to extract, map, and highlight answers.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col m-0 p-0">
        <StageProvider>
          <AppShell>{children}</AppShell>
        </StageProvider>
      </body>
    </html>
  );
}

