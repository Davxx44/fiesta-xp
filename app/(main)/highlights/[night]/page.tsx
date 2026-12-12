import type { Metadata } from "next";
import { HighlightNightScreen } from "@/components/screens/highlight-night";

export const metadata: Metadata = { title: "Noche" };

export default async function HighlightNightPage({ params }: { params: Promise<{ night: string }> }) {
  const { night } = await params;
  return <HighlightNightScreen night={night} />;
}
