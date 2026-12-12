import type { Metadata } from "next";
import { PersonScreen } from "@/components/screens/person";

export const metadata: Metadata = { title: "Ficha" };

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PersonScreen id={id} />;
}
