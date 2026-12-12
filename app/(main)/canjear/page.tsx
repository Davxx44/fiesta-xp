import type { Metadata } from "next";
import { Suspense } from "react";
import { CanjearScreen } from "@/components/screens/canjear";
import { Skeleton } from "@/components/feed";

export const metadata: Metadata = { title: "Canjear" };

export default function CanjearPage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <CanjearScreen />
    </Suspense>
  );
}
