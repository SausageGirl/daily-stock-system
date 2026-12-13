import type { Metadata } from "next";
import { ReportScreen } from "@/components/report-screen";

export const metadata: Metadata = { title: "Report & Export" };

export default async function ReportPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const params = await searchParams;
  return <ReportScreen initialDate={params.date ?? ""} />;
}
