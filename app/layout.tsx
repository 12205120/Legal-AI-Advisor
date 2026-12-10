import type { Metadata } from "next";
import { Playfair_Display, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const cormorant = Playfair_Display({
  variable: "--font-serif",
  subsets: ["latin"],
  display: "swap",
});

const jakarta = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://legal-ai-advisor-phi.vercel.app"),
  title: "Nyaya AI | Judicial Intelligence System for Indian Law",
  description:
    "Nyaya AI is an Indian judicial intelligence and legal training platform supporting BNS, BNSS, and BSA 2023 mapping, bail drafting, statutory research, and simulated courtroom advocacy.",
  keywords: [
    "Nyaya AI",
    "Judicial Intelligence System",
    "Indian Legal AI",
    "BNS BNSS BSA 2023",
    "Virtual Courtroom Simulation",
    "Legal Education India",
  ],
  openGraph: {
    title: "Nyaya AI | Reimagining the Future of Justice Through Artificial Intelligence",
    description:
      "Statutory mapping, case-grounded legal reasoning, bail application drafting, and virtual courtroom advocacy for Indian law.",
    url: "https://legal-ai-advisor-phi.vercel.app",
    siteName: "Nyaya AI",
    images: [{ url: "/supreme%20court.jpg", width: 1200, height: 630 }],
    type: "website",
  },
  verification: {
    google: "1ghBRsAv5Utmo_Op3ZEbwiyjGjihEEIk-dYIdeP34TA",
  },
  robots: "index, follow",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${cormorant.variable} ${jakarta.variable} ${jetbrainsMono.variable} scroll-smooth`}
    >
      <body className="font-sans antialiased bg-[#08111F] text-[#F7F4EC] selection:bg-[#C6A463]/30 selection:text-[#FAF8F3]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[200] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#C6A463] focus:text-[#08111F] focus:font-semibold focus:shadow-lg"
        >
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
