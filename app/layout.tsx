import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RoadReady — AI Mock Driving Test",
  description: "Your AI-powered UK mock driving test examiner.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
