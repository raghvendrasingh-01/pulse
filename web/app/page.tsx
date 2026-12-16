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
      sparkColor={["#FF5A1F", "#C6F26B", "#E5B454"]}
      sparkSize={10}
      sparkRadius={30}
      sparkCount={8}
      sparkWidth={1.5}
      duration={600}
      easing="ease-out"
      shape="line"
      randomness={0.3}
      gravity={0.12}
      layer="front"
    >
      <div id="top" className="relative min-h-screen overflow-x-clip bg-ink">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-xl focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-ink"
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
