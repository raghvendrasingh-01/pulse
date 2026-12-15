import type { Metadata, Viewport } from "next";
import { Instrument_Serif, Manrope, JetBrains_Mono } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import { clerkAppearance } from "@/lib/clerk-appearance";
import { MotionProvider } from "@/components/providers/motion-provider";
import "./globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  display: "swap",
});

const instrument = Instrument_Serif({
  variable: "--font-instrument",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  variable: "--font-mono-code",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Pulse — AI Chief of Staff",
  description:
    "Pulse proactively plans your day, prioritizes your work, and predicts missed deadlines before they happen. Not another to-do list.",
  metadataBase: new URL("https://pulse.app"),
  openGraph: {
    title: "Pulse — AI Chief of Staff",
    description:
      "Proactive AI that plans, prioritizes, and saves you from missed deadlines.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#F2EDE2",
  colorScheme: "light",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const isClerk = !!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;

  const content = (
    <html
      lang="en"
      className={`${manrope.variable} ${instrument.variable} ${jetbrains.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full" suppressHydrationWarning>
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );

  if (isClerk) {
    return <ClerkProvider appearance={clerkAppearance}>{content}</ClerkProvider>;
  }
  return content;
}
