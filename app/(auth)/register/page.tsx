import type { Metadata } from "next";
import { RegisterScreen } from "@/components/screens/register";

export const metadata: Metadata = { title: "Registro" };

export default function RegisterPage() {
  return <RegisterScreen />;
}
