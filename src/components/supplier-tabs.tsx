export function SupplierTabs({
  suppliers,
  activeId,
  query,
  onQuery,
  onSelect,
}: {
  suppliers: { id: string; name: string }[];
  activeId: string;
  query: string;
  onQuery: (value: string) => void;
  onSelect: (id: string) => void;
}) {
  const needle = query.trim().toLowerCase();
  const visible = suppliers.filter((supplier) => supplier.name.toLowerCase().includes(needle));

  return (
    <div className="flex flex-col gap-3">
      <label className="field max-w-sm">
        <span>Supplier</span>
        <input
          className="input"
          value={query}
          placeholder="Search suppliers"
          onChange={(event) => onQuery(event.target.value)}
          aria-label="Filter suppliers"
        />
      </label>
      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Suppliers">
        <button type="button" className="tab" role="tab" aria-selected={activeId === "all"} onClick={() => onSelect("all")}>
          All Suppliers
        </button>
        <button
          type="button"
          className="tab"
          role="tab"
          aria-selected={activeId === "recent"}
          onClick={() => onSelect("recent")}
        >
          Recent
        </button>
        {visible.map((supplier) => (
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
