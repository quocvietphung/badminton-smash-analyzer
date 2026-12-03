import type { Metadata } from "next";
import Almanac from "@/components/redesign/v-2026-11-30/almanac";

export const metadata: Metadata = {
  title: "SmashLab Almanac · design study 2026-11-30",
  robots: { index: false },
};

export default function Page() {
  return <Almanac />;
}
