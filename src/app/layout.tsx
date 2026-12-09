import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { CartProvider } from "@/components/cart";
import { Header } from "@/components/header";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "QuickCart Hub", template: "%s · QuickCart Hub" },
  description: "Compare grocery prices across quick-commerce apps, and shop from local vendors.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <CartProvider>
          <Header />
          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8">{children}</main>
          <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
            QuickCart Hub · demo project by Jay Bhadani ·{" "}
            <a className="underline" href="https://github.com/JayBhadani/quickcart-hub">
              source on GitHub
            </a>{" "}
            ·{" "}
            <a className="underline" href="https://github.com/JayBhadani/quickcart-hub/blob/main/PHOTO-CREDITS.md">
              photo credits
            </a>
          </footer>
        </CartProvider>
      </body>
    </html>
  );
}
