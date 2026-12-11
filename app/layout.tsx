import type { Metadata } from "next";
import "./globals.css";
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const metadata: Metadata = {
  title: "ScopeMint · Clear estimates, ready to share",
  description:
    "Create polished estimates, keep final versions and download PDFs. Private by design: your workspace stays in this browser.",
  manifest: base + "/manifest.webmanifest",
  icons: { icon: base + "/icon.svg" },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
