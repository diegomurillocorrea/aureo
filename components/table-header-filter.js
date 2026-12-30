"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Filter } from "lucide-react";

function FilterChecklist({
  columnLabel,
  uniqueValues,
  selectedValues,
  onApply,
  onClear,
}) {
  const searchId = useId();
  const [query, setQuery] = useState("");
  const allSelected = selectedValues == null;
  const selectedSet = allSelected ? new Set(uniqueValues) : selectedValues;

  const visibleValues = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return uniqueValues;
    return uniqueValues.filter((value) => value.toLowerCase().includes(q));
  }, [query, uniqueValues]);

  const handleValueToggle = (value) => {
    const next = new Set(selectedSet);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    if (next.size === uniqueValues.length) {
      onApply(null);
      return;
    }
    onApply(next);
  };

  const handleSelectOnly = (value) => {
    onApply(uniqueValues.length === 1 ? null : new Set([value]));
  };

  const handleSelectAll = () => {
    onApply(null);
  };

  return (
    <div className="flex w-64 flex-col gap-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-marea">
        {columnLabel}
      </p>
      <label htmlFor={searchId} className="sr-only">
        Buscar valores de {columnLabel}
      </label>
      <input
        id={searchId}
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Buscar..."
        className="w-full rounded-lg border border-marea/30 bg-crema px-3 py-2 text-sm text-tinta placeholder-marea/60 focus:border-marea focus:outline-none focus:ring-2 focus:ring-marea/20"
      />
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleSelectAll}
          className="text-xs font-medium text-marea hover:underline"
        >
          Seleccionar todo
        </button>
        <button
          type="button"
          onClick={onClear}
          className="text-xs font-medium text-marea hover:underline"
        >
          Limpiar
        </button>
      </div>
      <ul className="max-h-52 overflow-auto rounded-lg border border-marea/15 bg-crema py-1" role="listbox" aria-multiselectable="true">
        {visibleValues.length === 0 ? (
          <li className="px-3 py-2 text-sm text-marea">Sin valores</li>
        ) : (
          visibleValues.map((value) => {
            const checked = selectedSet.has(value);
            return (
              <li key={value} className="flex items-center hover:bg-bruma/60">
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-1.5 pl-3 text-sm text-tinta">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => handleValueToggle(value)}
                    className="h-4 w-4 shrink-0 rounded border-marea/40 text-marea focus:ring-marea/40"
                  />
                  <span className="min-w-0 wrap-anywhere">{value}</span>
                </label>
                <button
                  type="button"
                  onClick={() => handleSelectOnly(value)}
                  className="shrink-0 rounded px-3 py-1.5 text-xs font-medium text-marea hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-marea/50"
                  aria-label={`Mostrar solo ${value}`}
                >
                  Solo
                </button>
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
}

export function TableHeaderFilter({
  columnId,
  columnLabel,
  uniqueValues,
  selectedValues,
  isActive,
  onChange,
  onClear,
}) {
  const buttonRef = useRef(null);
  const panelRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const dialogId = useId();

  const updatePosition = useCallback(() => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = 272;
    const left = Math.min(
      Math.max(8, rect.left),
      window.innerWidth - width - 8
    );
    setCoords({ top: rect.bottom + 6, left });
  }, []);

  const handleToggleOpen = () => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) {
      const width = 272;
      const left = Math.min(
        Math.max(8, rect.left),
        window.innerWidth - width - 8
      );
      setCoords({ top: rect.bottom + 6, left });
    }
    setIsOpen(true);
  };

  useEffect(() => {
    if (!isOpen) return undefined;
    const handlePointerDown = (event) => {
      if (buttonRef.current?.contains(event.target)) return;
      if (panelRef.current?.contains(event.target)) return;
      setIsOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, updatePosition]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={handleToggleOpen}
        className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-marea/50 ${
          isActive
            ? "bg-marea text-crema"
            : "text-marea hover:bg-bruma"
        }`}
        aria-label={`Filtrar ${columnLabel}`}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-controls={isOpen ? dialogId : undefined}
      >
        <Filter className="h-3.5 w-3.5" aria-hidden />
      </button>
      {isOpen && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={panelRef}
              id={dialogId}
              role="dialog"
              aria-label={`Filtro de ${columnLabel}`}
              className="fixed z-[80] rounded-xl border border-marea/20 bg-crema p-3 shadow-xl"
              style={{ top: coords.top, left: coords.left }}
            >
              <FilterChecklist
                columnLabel={columnLabel}
                uniqueValues={uniqueValues}
                selectedValues={selectedValues}
                onApply={(values) => onChange(columnId, values)}
                onClear={() => {
                  onClear(columnId);
                  setIsOpen(false);
                }}
              />
            </div>,
            document.body
          )
        : null}
    </>
  );
}

export function FilterableTableHead({
  label,
  className,
  align = "left",
  filter,
}) {
  const alignmentClass =
    align === "center" ? "justify-center" : "justify-start";

  return (
    <th className={className} scope="col">
      <span className={`inline-flex w-full items-center gap-1 ${alignmentClass}`}>
        <span>{label}</span>
        {filter ? <TableHeaderFilter {...filter} /> : null}
      </span>
    </th>
  );
}

export function TableMobileColumnFilters({ columns, filters }) {
  const [isOpen, setIsOpen] = useState(false);
  const titleId = useId();

  if (!columns.length) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full border border-marea/30 bg-crema px-4 text-sm font-medium text-tinta transition-colors hover:bg-bruma focus:outline-none focus:ring-2 focus:ring-marea/20"
        aria-label="Filtros de columna"
      >
        <Filter className="h-4 w-4 text-marea" aria-hidden />
        Filtros
        {filters.hasActiveFilters ? (
          <span className="rounded-full bg-marea px-2 py-0.5 text-xs text-crema">
            Activos
          </span>
        ) : null}
      </button>
      {isOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 backdrop-blur-sm tablet:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-marea/20 bg-crema p-5 shadow-xl">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 id={titleId} className="text-lg font-bold text-tinta">
                Filtros
              </h2>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-tinta hover:bg-bruma"
                aria-label="Cerrar filtros"
              >
                ×
              </button>
            </div>
            <div className="flex flex-col gap-5">
              {columns.map((column) => (
                <FilterChecklist
                  key={column.id}
                  columnLabel={column.label}
                  uniqueValues={filters.getUniqueValues(column.id)}
                  selectedValues={filters.getSelectedValues(column.id)}
                  onApply={(values) =>
                    filters.setColumnSelectedValues(column.id, values)
                  }
                  onClear={() => filters.clearColumnFilter(column.id)}
                />
              ))}
            </div>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => filters.clearAllFilters()}
                className="flex-1 rounded-xl border border-marea/20 bg-crema px-4 py-3 text-sm font-medium text-tinta"
              >
                Limpiar todo
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="flex-1 rounded-xl bg-ambar px-4 py-3 text-sm font-medium text-tinta"
              >
                Listo
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

export function buildHeaderFilterProps(filters, columnId, columnLabel) {
  return {
    columnId,
    columnLabel,
    uniqueValues: filters.getUniqueValues(columnId),
    selectedValues: filters.getSelectedValues(columnId),
    isActive: filters.isColumnFiltered(columnId),
    onChange: filters.setColumnSelectedValues,
    onClear: filters.clearColumnFilter,
  };
}
