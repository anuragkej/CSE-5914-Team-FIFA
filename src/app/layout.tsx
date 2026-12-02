import type { Metadata } from "next";
import type { CSSProperties, ReactNode } from "react";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

// Fonts load in the browser rather than through next/font/google. next/font downloads them at compile time,
// and when fonts.gstatic.com is unreachable (offline, VPN, filtered network) the whole app fails to build.
// This way a blocked download only means system fonts.
const FONTS_HREF =
  "https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=Newsreader:opsz,wght@6..72,200..800&family=Source+Sans+3:wght@200..900&display=swap";

const fontVariables = {
  "--font-sans": '"Source Sans 3", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
  "--font-serif": 'Newsreader, ui-serif, Georgia, Cambria, "Times New Roman", serif',
  "--font-mono": '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
} as CSSProperties;

export const metadata: Metadata = {
  title: "LeaseLens",
  description: "Know what you are signing before you sign it.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="font-sans" style={fontVariables}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href={FONTS_HREF} />
      </head>
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
