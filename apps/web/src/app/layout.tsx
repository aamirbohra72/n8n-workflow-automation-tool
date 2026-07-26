import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "n8n Clone",
  description: "Workflow automation engine MVP",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
