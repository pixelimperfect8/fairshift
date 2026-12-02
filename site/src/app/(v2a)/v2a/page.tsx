import HeroA from "@/components/v2/HeroA";
import Statement from "@/components/v2/Statement";
import Scenes from "@/components/v2/Scenes";
import { BigStat, ClosingV2, FaqV2, Gets, GovA, Languages, Limits, Loop, Trades, WhoV2 } from "@/components/v2/Sections";

export const metadata = { title: "FairShift · A simple payday check-in for your team" };

// Version two, variant A. Its words follow the messaging guide (lib/content-v2a.ts).
// The penalty calculator from version two is left out: the guide asks for a calm
// voice and no talk of legal outcomes. Pricing is hidden while the numbers are
// still a proposal: to bring it back, add <PricingV2 /> after <Limits /> and a
// Pricing link to `nav` in lib/content-v2a.ts and lib/content-v2a-es.ts.
// The EN / ES toggle switches the whole page (lib/content-v2a-es.ts).
export default function HomeV2A() {
  return (
    <main id="main">
      <HeroA />
      <Statement />
      <Scenes />
      <Loop />
      <Gets />
      <BigStat />
      <Languages />
      <WhoV2 />
      <GovA />
      <Trades />
      <Limits />
      <FaqV2 />
      <ClosingV2 />
    </main>
  );
}
