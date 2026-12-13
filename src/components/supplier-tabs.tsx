import React from "react";

export function SupplierTabs({
  suppliers,
  activeId,
  onSelect,
}: {
  suppliers: { id: string; name: string }[];
  activeId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="field max-w-sm">
        <span>Supplier</span>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Suppliers">
        <button type="button" className="tab" role="tab" aria-selected={activeId === "all"} onClick={() => onSelect("all")}>
          All Suppliers
        </button>
        {suppliers.map((supplier) => (
          <button
            key={supplier.id}
            type="button"
            className="tab"
            role="tab"
            aria-selected={activeId === supplier.id}
            onClick={() => onSelect(supplier.id)}
          >
            {supplier.name}
          </button>
        ))}
      </div>
    </div>
  );
}
