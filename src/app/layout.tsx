import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AgentBreakr — AI Agent Pre-Production Stress Testing",
  description:
    "Stress-test AI agents before production across reliability, robustness, accuracy, and performance.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased">
        {children}
      </body>
    </html>
  );
}
