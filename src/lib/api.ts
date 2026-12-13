import { createClient } from "@/lib/supabase/client";
import { DataError, translateDbError } from "@/lib/errors";
import { recentSupplierIds } from "@/lib/stock";
import type { SaveLine } from "@/lib/stock";
import type {
  EntryRecord,
  InspectorRecord,
  MasterPart,
  SupplierRecord,
} from "@/lib/types";

const ENTRY_SELECT = `
  id,
  supplier_id,
  inspector_name,
  count_time,
  remark,
  saved_at,
  saved_by,
  updated_at,
  profiles!saved_by ( username ),
  stock_lines (
    part_id,
    part_no,
    part_name,
    section_label,
    sort_order,
    qty
  )
`;

type UsernameEmbed = { username: string } | { username: string }[] | null;

type LineRow = {
  part_id: string | null;
  part_no: string;
  part_name: string;
  section_label: string | null;
  sort_order: number;
  qty: number | null;
};

type EntryRow = {
  id: string;
  supplier_id: string;
  inspector_name: string | null;
  count_time: string | null;
  remark: string | null;
  saved_at: string | null;
  saved_by: string | null;
  updated_at: string | null;
  profiles: UsernameEmbed;
  stock_lines: LineRow[] | null;
};

function usernameOf(value: UsernameEmbed): string | null {
  if (!value) return null;
  if (Array.isArray(value)) return value[0]?.username ?? null;
  return value.username ?? null;
}

function throwIf(error: { message: string; code?: string } | null): void {
  if (!error) return;
  console.error(error);
  throw new DataError(translateDbError(error));
}

function mapEntry(row: EntryRow): EntryRecord {
  return {
    id: row.id,
    supplierId: row.supplier_id,
    inspectorName: row.inspector_name,
    countTime: row.count_time,
    remark: row.remark,
    savedAt: row.saved_at,
    savedByUsername: usernameOf(row.profiles),
    updatedAt: row.updated_at,
    lines: (row.stock_lines ?? []).map((line) => ({
      partId: line.part_id,
      partNo: line.part_no,
      partName: line.part_name,
      sectionLabel: line.section_label,
      sortOrder: line.sort_order,
      qty: line.qty,
    })),
  };
}

function mapSupplier(row: {
  id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
}): SupplierRecord {
  return { id: row.id, name: row.name, sortOrder: row.sort_order, isActive: row.is_active };
}

function mapPart(row: {
  id: string;
  supplier_id: string;
  part_no: string;
  part_name: string;
  section_label: string | null;
  sort_order: number;
  is_active: boolean;
}): MasterPart {
  return {
    id: row.id,
    supplierId: row.supplier_id,
    partNo: row.part_no,
    partName: row.part_name,
    sectionLabel: row.section_label,
    sortOrder: row.sort_order,
    isActive: row.is_active,
  };
}

export async function fetchBoardInputs(date: string): Promise<{
  suppliers: SupplierRecord[];
  parts: MasterPart[];
  entries: EntryRecord[];
}> {
  const supabase = createClient();
  const [suppliersRes, partsRes, entriesRes] = await Promise.all([
    supabase.from("suppliers").select("id, name, sort_order, is_active").order("sort_order"),
    supabase
      .from("parts")
      .select("id, supplier_id, part_no, part_name, section_label, sort_order, is_active")
      .order("sort_order"),
    supabase.from("stock_entries").select(ENTRY_SELECT).eq("stock_date", date),
  ]);
  throwIf(suppliersRes.error);
  throwIf(partsRes.error);
  throwIf(entriesRes.error);
  return {
    suppliers: (suppliersRes.data ?? []).map(mapSupplier),
    parts: (partsRes.data ?? []).map(mapPart),
    entries: ((entriesRes.data ?? []) as unknown as EntryRow[]).map(mapEntry),
  };
}

export async function fetchSupplierInputs(supplierId: string, date: string) {
  const supabase = createClient();
  const [supplierRes, partsRes, entryRes] = await Promise.all([
    supabase.from("suppliers").select("id, name, sort_order, is_active").eq("id", supplierId).maybeSingle(),
    supabase
      .from("parts")
      .select("id, supplier_id, part_no, part_name, section_label, sort_order, is_active")
      .eq("supplier_id", supplierId)
      .order("sort_order"),
    supabase.from("stock_entries").select(ENTRY_SELECT).eq("supplier_id", supplierId).eq("stock_date", date).maybeSingle(),
  ]);
  throwIf(supplierRes.error);
  throwIf(partsRes.error);
  throwIf(entryRes.error);
  if (!supplierRes.data) throw new DataError("That supplier is no longer available.");
  return {
    suppliers: [mapSupplier(supplierRes.data)],
    parts: (partsRes.data ?? []).map(mapPart),
    entries: entryRes.data ? [mapEntry(entryRes.data as unknown as EntryRow)] : [],
  };
}

export async function fetchRecentSupplierIds(userId: string): Promise<string[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("stock_entries")
    .select("supplier_id, saved_at")
    .eq("saved_by", userId)
    .order("saved_at", { ascending: false })
    .limit(100);
  throwIf(error);
  return recentSupplierIds(
    (data ?? []).map((row) => ({ supplierId: row.supplier_id, savedAt: row.saved_at })),
  );
}

export async function fetchInspectors(activeOnly: boolean): Promise<InspectorRecord[]> {
  const supabase = createClient();
  let query = supabase.from("inspectors").select("id, name, sort_order, is_active").order("sort_order");
  if (activeOnly) query = query.eq("is_active", true);
  const { data, error } = await query;
  throwIf(error);
  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    sortOrder: row.sort_order,
    isActive: row.is_active,
  }));
}

export async function saveStock(input: {
  supplierId: string;
  date: string;
  expectedUpdatedAt: string | null;
  inspectorName: string;
  countTime: string;
  remark: string;
  lines: SaveLine[];
}): Promise<{ conflict: boolean }> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("save_stock", {
    p_supplier_id: input.supplierId,
    p_stock_date: input.date,
    p_expected_updated_at: input.expectedUpdatedAt,
    p_inspector_name: input.inspectorName.trim() || null,
    p_count_time: input.countTime.trim() || null,
    p_remark: input.remark.trim() || null,
    p_lines: input.lines,
  });
  throwIf(error);
  const payload = data as { conflict?: boolean } | null;
  return { conflict: Boolean(payload?.conflict) };
}

async function nextSort(table: "suppliers" | "parts" | "inspectors", column?: { name: string; value: string }) {
  const supabase = createClient();
  let query = supabase.from(table).select("sort_order").order("sort_order", { ascending: false }).limit(1);
  if (column) query = query.eq(column.name, column.value);
  const { data, error } = await query;
  throwIf(error);
  const current = data?.[0]?.sort_order ?? 0;
  return current + 10;
}

export async function createSupplier(name: string) {
  const supabase = createClient();
  const sortOrder = await nextSort("suppliers");
  const { error } = await supabase.from("suppliers").insert({ name: name.trim(), sort_order: sortOrder });
  throwIf(error);
}

export async function renameSupplier(id: string, name: string) {
  const supabase = createClient();
  const { error } = await supabase.from("suppliers").update({ name: name.trim() }).eq("id", id);
  throwIf(error);
}

export async function setSupplierActive(id: string, isActive: boolean) {
  const supabase = createClient();
  const { error } = await supabase.from("suppliers").update({ is_active: isActive }).eq("id", id);
  throwIf(error);
}

export async function createPart(input: {
  supplierId: string;
  partNo: string;
  partName: string;
  sectionLabel: string;
}) {
  const supabase = createClient();
  const sortOrder = await nextSort("parts", { name: "supplier_id", value: input.supplierId });
  const { error } = await supabase.from("parts").insert({
    supplier_id: input.supplierId,
    part_no: input.partNo.trim(),
    part_name: input.partName.trim(),
    section_label: input.sectionLabel.trim() || null,
    sort_order: sortOrder,
  });
  throwIf(error);
}

export async function updatePart(input: {
  id: string;
  partNo: string;
  partName: string;
  sectionLabel: string;
}) {
  const supabase = createClient();
  const { error } = await supabase
    .from("parts")
    .update({
      part_no: input.partNo.trim(),
      part_name: input.partName.trim(),
      section_label: input.sectionLabel.trim() || null,
    })
    .eq("id", input.id);
  throwIf(error);
}

export async function setPartActive(id: string, isActive: boolean) {
  const supabase = createClient();
  const { error } = await supabase.from("parts").update({ is_active: isActive }).eq("id", id);
  throwIf(error);
}

export async function createInspector(name: string): Promise<InspectorRecord> {
  const supabase = createClient();
  const sortOrder = await nextSort("inspectors");
  const { data, error } = await supabase
    .from("inspectors")
    .insert({ name: name.trim(), sort_order: sortOrder })
    .select("id, name, sort_order, is_active")
    .single();
  throwIf(error);
  if (!data) throw new DataError("The inspector could not be added.");
  return { id: data.id, name: data.name, sortOrder: data.sort_order, isActive: data.is_active };
}

export async function renameInspector(id: string, name: string) {
  const supabase = createClient();
  const { error } = await supabase.from("inspectors").update({ name: name.trim() }).eq("id", id);
  throwIf(error);
}

export async function setInspectorActive(id: string, isActive: boolean) {
  const supabase = createClient();
  const { error } = await supabase.from("inspectors").update({ is_active: isActive }).eq("id", id);
  throwIf(error);
}

export async function saveSort(
  table: "suppliers" | "parts" | "inspectors",
  rows: { id: string; sortOrder: number }[],
) {
  const supabase = createClient();
  const results = await Promise.all(
    rows.map((row) => supabase.from(table).update({ sort_order: row.sortOrder }).eq("id", row.id)),
  );
  for (const result of results) throwIf(result.error);
}

export type RevisionRecord = {
  id: string;
  savedAt: string;
  inspectorName: string | null;
  countTime: string | null;
  remark: string | null;
  actorUsername: string | null;
  lines: {
    partId: string | null;
    partNo: string;
    partName: string;
    sectionLabel: string | null;
    sortOrder: number;
    qty: number | null;
  }[];
};

export async function fetchRevisions(entryId: string): Promise<RevisionRecord[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("stock_revisions")
    .select(
      `
      id,
      saved_at,
      inspector_name,
      count_time,
      remark,
      actor_id,
      profiles!actor_id ( username ),
      stock_revision_lines (
        part_id,
        part_no,
        part_name,
        section_label,
        sort_order,
        qty
      )
    `,
    )
    .eq("entry_id", entryId)
    .order("saved_at", { ascending: false });
  throwIf(error);
  return ((data ?? []) as unknown as {
    id: string;
    saved_at: string;
    inspector_name: string | null;
    count_time: string | null;
    remark: string | null;
    profiles: UsernameEmbed;
    stock_revision_lines: LineRow[] | null;
  }[]).map((row) => ({
    id: row.id,
    savedAt: row.saved_at,
    inspectorName: row.inspector_name,
    countTime: row.count_time,
    remark: row.remark,
    actorUsername: usernameOf(row.profiles),
    lines: (row.stock_revision_lines ?? [])
      .slice()
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((line) => ({
        partId: line.part_id,
        partNo: line.part_no,
        partName: line.part_name,
        sectionLabel: line.section_label,
        sortOrder: line.sort_order,
        qty: line.qty,
      })),
  }));
}

export type AccountRecord = {
  id: string;
  username: string;
  role: "admin" | "staff";
  isActive: boolean;
};

export async function fetchAccounts(): Promise<AccountRecord[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, role, is_active")
    .order("username");
  throwIf(error);
  return (data ?? []).map((row) => ({
    id: row.id,
    username: row.username,
    role: row.role === "admin" ? "admin" : "staff",
    isActive: row.is_active,
  }));
}
