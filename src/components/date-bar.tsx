import React from "react";

export function DateBar({
  label,
  value,
  onChange,
  onToday,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onToday?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="field">
        <span>{label}</span>
        <input
          className="date-input"
          type="date"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
      {onToday ? (
        <button type="button" className="btn" onClick={onToday}>
          Today
        </button>
      ) : null}
    </div>
  );
}
