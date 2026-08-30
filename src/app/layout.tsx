import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FallGuard | Privacy-preserving fall detection",
  description: "A realtime fall-detection dashboard built for privacy-first monitoring.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
