export type Role = "admin" | "staff";

export type Profile = {
  id: string;
  username: string;
  role: Role;
};

export type SupplierRecord = {
  id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
};

export type MasterPart = {
  id: string;
  supplierId: string;
  partNo: string;
  partName: string;
  sectionLabel: string | null;
  sortOrder: number;
  isActive: boolean;
};

export type SnapshotLine = {
  partId: string | null;
  partNo: string;
  partName: string;
  sectionLabel: string | null;
  sortOrder: number;
  qty: number | null;
};

export type EntryRecord = {
  id: string;
  supplierId: string;
  inspectorName: string | null;
  countTime: string | null;
  remark: string | null;
  savedAt: string | null;
  savedByUsername: string | null;
  updatedAt: string | null;
  lines: SnapshotLine[];
};

export type InspectorRecord = {
  id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
};
