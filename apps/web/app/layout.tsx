import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import type { ReactNode } from "react";
import { MaintenanceGate } from "@/components/maintenance";
import "./globals.css";

const font = Be_Vietnam_Pro({ subsets: ["latin", "vietnamese"], weight: ["400", "500", "600", "700"], variable: "--font-app" });

export const metadata: Metadata = { title: "AI Marketing Office" };
export const viewport: Viewport = { themeColor: "#0d1324", viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi" className={font.variable}>
      <body>
        <MaintenanceGate>{children}</MaintenanceGate>
      </body>
    </html>
  );
}
