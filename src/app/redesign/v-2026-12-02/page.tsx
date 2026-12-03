import type { Metadata } from "next";
import Courtside from "@/components/redesign/v-2026-12-02/courtside";

export const metadata: Metadata = {
  title: "SmashLab Courtside · design study 2026-12-02",
  robots: { index: false },
};

export default function Page() {
  return <Courtside />;
}
