import type { Metadata } from "next";
import { RankingScreen } from "@/components/screens/ranking";

export const metadata: Metadata = { title: "Ranking" };

export default function RankingPage() {
  return <RankingScreen />;
}
