import type { Metadata, Viewport } from "next";
import { Geist, Newsreader } from "next/font/google";
import SmoothScroll from "@/components/SmoothScroll";
import HeaderV2 from "@/components/v2/HeaderV2";
import ProviderA from "@/components/v2/ProviderA";
import { FooterV2 } from "@/components/v2/Sections";
import "./globals.css";

// Geist for everything you read, Newsreader for the headlines.
const sans = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const serif = Newsreader({ subsets: ["latin"], style: ["normal", "italic"], variable: "--font-newsreader", display: "swap" });

export const metadata: Metadata = {
  title: "FairShift · A simple payday check-in for your team",
  description:
    "FairShift texts every hourly worker three quick questions on payday, gives employers a short list of what needs attention, and keeps a dated record of how it was addressed.",
};

export const viewport: Viewport = { themeColor: "#2340ff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable}`}>
      <body>
        <SmoothScroll>
          <ProviderA>
            <div className="v2 v2a">
              <HeaderV2 />
              {children}
              <FooterV2 />
            </div>
          </ProviderA>
        </SmoothScroll>
      </body>
    </html>
  );
}
