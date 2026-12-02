import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { THEME_INIT_SCRIPT } from "@/lib/style/themePreference";
// the handwriting font (latin letters, regular weight), served with the app so it works offline
import "@fontsource/kalam/latin-400.css";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Make IT - whiteboard for developers",
  description: "A hand-drawn whiteboard for developers. Inspired by Excalidraw.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // the head script adds the "dark" class before React loads, so the class differs from the server's
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
