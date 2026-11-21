import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/vazirmatn";
import { AuthProvider } from "@/providers/auth-provider";
import { messages } from "@/lib/messages";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: messages.appTitle,
    template: `%s | ${messages.appTitle}`,
  },
  description: messages.appDescription,
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f4f3ed",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl" data-scroll-behavior="smooth">
      <body className="min-h-screen font-sans text-ink antialiased">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
