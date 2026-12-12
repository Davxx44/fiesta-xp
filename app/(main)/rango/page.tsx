import type { Metadata } from "next";
import { RangoScreen } from "@/components/screens/rango";

export const metadata: Metadata = { title: "Rango" };

export default function RangoPage() {
  return <RangoScreen />;
}
