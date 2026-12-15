import { MarketingNav } from "@/components/marketing/marketing-nav";
import { Hero } from "@/components/marketing/hero";
import { Stats } from "@/components/marketing/stats";
import { Features } from "@/components/marketing/features";
import { HowItWorks } from "@/components/marketing/how-it-works";
import { Testimonials } from "@/components/marketing/testimonials";
import { FAQ } from "@/components/marketing/faq";
import { CTA } from "@/components/marketing/cta";
import { Footer } from "@/components/marketing/footer";
import ClickSpark from "@/components/reactbits/ClickSpark";

import { authMode } from "@/lib/auth";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";

/** Marketing landing page — the first impression for judges & users. */
export default async function LandingPage() {
  const mode = authMode();
  if (mode === "clerk") {
    const { userId } = await auth();
    if (userId) redirect("/dashboard");
  }

  return (
    <ClickSpark
      sparkColor={["#C43A14", "#0F6B5E", "#A15800"]}
      sparkSize={11}
      sparkRadius={32}
      sparkCount={9}
      sparkWidth={1.75}
      duration={620}
      easing="ease-out"
      shape="line"
      randomness={0.28}
      gravity={0.15}
      layer="front"
    >
      <div id="top" className="relative min-h-screen overflow-x-clip">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-xl focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
        >
          Skip to main content
        </a>
        <MarketingNav />
        <main id="main-content">
          <Hero />
          <Stats />
          <Features />
          <HowItWorks />
          <Testimonials />
          <FAQ />
          <CTA />
        </main>
        <Footer />
      </div>
    </ClickSpark>
  );
}
