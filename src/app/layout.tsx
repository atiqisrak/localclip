import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import DevLog from "@/components/DevLog";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const jetbrains = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://clip.atiqisrak.space"),
  title: "localclip | Viral Reels, in minutes",
  description:
    "Free, open-source video to captioned 9:16 clip maker. Transcription, hook scoring, face-tracked crop and rendering run 100% locally.",
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "localclip",
  applicationCategory: "MultimediaApplication",
  operatingSystem: "Any (modern browser), macOS 14+ (Apple Silicon)",
  downloadUrl: "https://github.com/atiqisrak/localclip/releases/latest",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  isAccessibleForFree: true,
  license: "https://opensource.org/licenses/MIT",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${jakarta.variable} ${jetbrains.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <DevLog />
        {children}
      </body>
    </html>
  );
}
