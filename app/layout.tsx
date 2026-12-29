import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./overrides.css";
import "./space-ui.css";
import DeviceLighting from "./device-lighting";
import LoginGuard from "./login-guard";

export const metadata: Metadata = {
  title: "TripShare · Trip & Money",
  description: "Plan your journey in Trip. Track expenses and payments in Money.",
  manifest: "/manifest.webmanifest",
  applicationName: "TripShare",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "TripShare",
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
    apple: "/app-icon-180.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F2F2F5" },
    { media: "(prefers-color-scheme: dark)", color: "#0B0918" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Listens before the app starts, so no notice from the service worker is missed. */}
        <script dangerouslySetInnerHTML={{__html:`try{var s=navigator.serviceWorker;s.addEventListener('message',function(e){var d=e.data||{};if(d.type==='offline-copy')window.__tripshareOffline=d.at||true;else if(d.type==='online')window.__tripshareOffline=0;else return;dispatchEvent(new Event('tripshare-offline'))});s.startMessages()}catch{}`}}/>
        <script dangerouslySetInnerHTML={{__html:`try{var m=localStorage.getItem('tripshare-theme');document.documentElement.dataset.theme=localStorage.getItem('tripshare-lighting-explicit')==='1'&&(m==='light'||m==='night'||m==='system')?(m==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'night':'light'):m):'light'}catch{document.documentElement.dataset.theme='light'}`}}/>
        {/* Prepare the next page while the pointer is on its link, so opening it feels immediate. */}
        <script type="speculationrules" dangerouslySetInnerHTML={{__html:JSON.stringify({prerender:[{where:{and:[{href_matches:'/*'},{not:{href_matches:'/api/*'}},{not:{href_matches:'/cdn-cgi/*'}},{not:{href_matches:'/signout*'}}]},eagerness:'moderate'}]})}}/>
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="apple-touch-icon" href="/app-icon-180.png" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
      </head>
      <body className="antialiased"><DeviceLighting/>{children}<LoginGuard/></body>
    </html>
  );
}
