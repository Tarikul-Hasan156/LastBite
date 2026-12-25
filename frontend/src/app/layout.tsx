import type { Metadata } from "next";
import Script from "next/script";
import { RouteTransition } from "@/components/route-transition";
import "./globals.css";
export const metadata: Metadata = {
  title: "LastBite — Good food. Another chance.",
  description:
    "Discover surplus food from your neighborhood. Reserve something delicious for less, or find it for free.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <Script
          id="lastbite-theme"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html:
              "try{var s=JSON.parse(localStorage.getItem('lastbite-demo-v1')||'{}');var t=s.theme||'system';document.documentElement.dataset.theme=t==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):t}catch(e){}",
          }}
        />
      </head>
      <body>{children}<RouteTransition/></body>
    </html>
  );
}
