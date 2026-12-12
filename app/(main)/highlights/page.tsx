import type { Metadata } from "next";
import { HighlightsScreen } from "@/components/screens/highlights";

export const metadata: Metadata = { title: "Highlights" };

export default function HighlightsPage() {
  return <HighlightsScreen />;
}
