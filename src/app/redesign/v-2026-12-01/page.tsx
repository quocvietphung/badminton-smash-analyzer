import type { Metadata } from "next";
import CuttingRoom from "@/components/redesign/v-2026-12-01/cutting-room";

export const metadata: Metadata = {
  title: "SmashLab Cutting Room · design study 2026-12-01",
  robots: { index: false },
};

export default function Page() {
  return <CuttingRoom />;
}
