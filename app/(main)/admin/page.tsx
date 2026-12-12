import type { Metadata } from "next";
import { AdminScreen } from "@/components/screens/admin";

export const metadata: Metadata = { title: "Panel admin" };

export default function AdminPage() {
  return <AdminScreen />;
}
