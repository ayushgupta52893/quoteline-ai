import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "QuoteLine AI — Agentic Proposal & RFQ Engineering Studio",
  description:
    "AI-enabled multi-format RFQ and engineering proposal platform with live Google Search Grounding, pixel-faithful previews, and native Word, Excel, PowerPoint, and PDF exports.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning
        className="bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 antialiased ...">
        {children}
      </body>
    </html>
  );
}
