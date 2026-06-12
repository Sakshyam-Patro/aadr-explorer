import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AADR Explorer — ancient DNA across space & time",
  description:
    "Interactive map and timeline browser over the Allen Ancient DNA Resource (AADR v62), backed by an observable, validated data-engineering pipeline.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ background: "var(--bg-grad)" }}>{children}</body>
    </html>
  );
}
