import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AgentBreakr — Break your AI agent before your users do",
  description:
    "Stress-test reliability, robustness, accuracy and performance of AI agents. Find failures before they reach production.",
  openGraph: {
    title: "AgentBreakr",
    description: "Break your AI agent before your users do.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
