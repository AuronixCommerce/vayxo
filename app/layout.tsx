import type { Metadata } from "next";
import "./globals.css";
import "./polish.css";
import { AppNavigation } from "@/components/ex/app-navigation";
import { AuthProvider } from "@/components/ex/auth-provider";
import { CookieBanner } from "@/components/ex/cookie-banner";
import { AuthGate } from "@/components/ex/auth-gate";
import { RouteShell } from "@/components/ex/route-shell";
import { ConnectionStatus } from "@/components/ex/connection-status";
import { PwaRegister } from "@/components/ex/pwa-register";
import { AccessibilitySync } from "@/components/ex/accessibility-sync";
const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.APP_URL ||
  "https://www.vayrox.online";
export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  applicationName: "VAYROX.online",
  manifest: "/manifest.webmanifest",
  title: {
    default: "VAYROX.online — what’s happening now",
    template: "%s · VAYROX.online",
  },
  description:
    "Post what matters, follow people you care about, and join live conversations on VAYROX.online.",
  icons: { icon: "/vayrox.png", apple: "/vayrox.png" },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "VAYROX",
  },
  openGraph: {
    type: "website",
    siteName: "VAYROX.online",
    title: "VAYROX.online — what’s happening now",
    description:
      "Post what matters, follow people you care about, and join live conversations.",
    images: [
      { url: "/vayrox.png", width: 1254, height: 1254, alt: "VAYROX.online" },
    ],
  },
  twitter: {
    card: "summary",
    title: "VAYROX.online",
    description: "Post, follow, reply, repost, and join the conversation.",
    images: ["/vayrox.png"],
  },
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{const t=localStorage.getItem('vayrox-theme')||localStorage.getItem('vayxo-theme')||'system';document.documentElement.classList.toggle('dark',t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme:dark)').matches))}catch{}`,
          }}
        />
      </head>
      <body>
        <PwaRegister />
        <AuthProvider>
          <AccessibilitySync />
          <AuthGate>
            <AppNavigation>
              <RouteShell>{children}</RouteShell>
            </AppNavigation>
            <ConnectionStatus />

            <CookieBanner />
          </AuthGate>
        </AuthProvider>
      </body>
    </html>
  );
}
