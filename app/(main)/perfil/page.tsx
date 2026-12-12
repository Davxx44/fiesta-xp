import type { Metadata } from "next";
import { PerfilScreen } from "@/components/screens/perfil";

export const metadata: Metadata = { title: "Perfil" };

export default function PerfilPage() {
  return <PerfilScreen />;
}
