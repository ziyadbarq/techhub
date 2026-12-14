import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "next-themes";
import { ConfirmHost } from "@/components/ui/confirm-dialog";
import { Toaster } from "@/components/ui/sonner";
import { BRANDING, getPageTitle, getPageDescription } from "@/config/branding";

// DI container is initialized lazily via getContainer() on first request
// This allows the app to build without environment variables

export const metadata: Metadata = {
  title: getPageTitle("home"),
  description: getPageDescription("default"),
  icons: {
    icon: [
      { url: BRANDING.logos.icon.favicon, type: "image/svg+xml" },
      {
        url: BRANDING.logos.icon.faviconPng,
        type: "image/png",
        sizes: "192x192",
      },
    ],
    // iOS home-screen icons must be opaque, so keep the white-background one
    apple: BRANDING.logos.icon.whiteBG,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head />
      <body className="font-sans antialiased">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
          <ConfirmHost />
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
