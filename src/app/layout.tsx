import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "HomestayPro — Your Homestay Business, Simplified.", template: "%s · HomestayPro" },
  description:
    "All-in-one homestay management for Malaysian hosts: bookings, calendar, guests, payments, expenses, housekeeping, maintenance and reports in one place.",
  applicationName: "HomestayPro",
};

export const viewport: Viewport = {
  themeColor: "#172B4D",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
