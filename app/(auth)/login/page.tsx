import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginScreen } from "@/components/screens/login";

export const metadata: Metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="page" />}>
      <LoginScreen />
    </Suspense>
  );
}
