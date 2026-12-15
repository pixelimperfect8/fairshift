import HeroA from "@/components/v2/HeroA";
import Statement from "@/components/v2/Statement";
import Scenes from "@/components/v2/Scenes";
import { BigStat, ClosingV2, FaqV2, Gets, GovA, Languages, Limits, Loop, Trades, WhoV2 } from "@/components/v2/Sections";

export default function HomePage() {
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
