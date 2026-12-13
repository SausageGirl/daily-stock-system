import type { Metadata } from "next";
import { ManageScreen } from "@/components/manage-screen";

export const metadata: Metadata = { title: "Supplier & Part Management" };

export default async function ManagePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const params = await searchParams;
  return <ManageScreen initialTab={params.tab ?? "suppliers"} />;
}
