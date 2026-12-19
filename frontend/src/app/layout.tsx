import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { SplashScreen } from "@/components/splash-screen";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "DesignPulse — Product Reviews & Solutions",
  description: "Product review feed connecting users and product designers.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem('designpulse_theme');if(t==='dark'||t==='light'){document.documentElement.setAttribute('data-theme',t);}}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-screen bg-[#F5F3EE] font-sans text-[#4A4843] antialiased">
        <SplashScreen />
        {children}
      </body>
    </html>
  );
}
