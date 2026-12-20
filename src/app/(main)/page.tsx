import type { Metadata } from "next";
import { DashboardScreen } from "@/components/dashboard-screen";

export const metadata: Metadata = { title: "STOCK CHECK" };

export default function DashboardPage() {
  return <DashboardScreen />;
}
