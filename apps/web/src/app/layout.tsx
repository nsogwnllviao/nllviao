import type { Metadata } from "next";
import type { ReactNode } from "react";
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

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body className="min-h-screen font-sans antialiased">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
