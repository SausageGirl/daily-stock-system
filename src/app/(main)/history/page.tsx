import type { Metadata } from "next";
import { HistoryScreen } from "@/components/history-screen";

export const metadata: Metadata = { title: "Stock History" };

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; supplier?: string; revisions?: string }>;
}) {
  const params = await searchParams;
  return (
    <HistoryScreen
      initialDate={params.date ?? ""}
      initialSupplier={params.supplier ?? ""}
      openRevisions={params.revisions === "1"}
    />
  );
}
