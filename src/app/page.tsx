import { AlsoCards } from "@/components/landing/AlsoCards";
import { ConnectorSection } from "@/components/landing/ConnectorSection";
import { FEATURES } from "@/components/landing/content";
import { FeatureCard } from "@/components/landing/FeatureCard";
import { Hero } from "@/components/landing/Hero";
import { CallToAction, LandingFooter } from "@/components/landing/LandingEnd";
import { LandingNav } from "@/components/landing/LandingNav";

/**
 * The landing page: a top bar, a big headline, the three standout features as cards, the AI connector, the small
 * features, and a last call to action.
 */
export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <LandingNav />
      <main className="flex flex-1 flex-col">
        <Hero />
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 sm:px-6">
          {FEATURES.map((feature, index) => (
            <FeatureCard key={feature.id} feature={feature} index={index} />
          ))}
          <ConnectorSection />
        </div>
        <AlsoCards />
        <CallToAction />
      </main>
      <LandingFooter />
    </div>
  );
}
