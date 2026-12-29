"use client";

import { useCallback, useMemo, useState } from "react";

export const TABLE_FILTER_EMPTY_VALUE = "(Vacío)";

/**
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeTableFilterValue(value) {
  if (value == null) return TABLE_FILTER_EMPTY_VALUE;
  const text = String(value).trim();
  return text === "" ? TABLE_FILTER_EMPTY_VALUE : text;
}

/**
 * @param {{ rows: any[]; columns: { id: string; getValue: (row: any) => unknown }[] }} params
 */
export function useTableColumnFilters({ rows, columns }) {
  const [selectedByColumn, setSelectedByColumn] = useState({});

  const getColumnValue = useCallback(
    (column, row) => normalizeTableFilterValue(column.getValue(row)),
    []
  );

  const rowMatchesFilters = useCallback(
    (row, exceptColumnId = null) => {
      for (const column of columns) {
        if (exceptColumnId && column.id === exceptColumnId) continue;
        const allowed = selectedByColumn[column.id];
        if (!allowed) continue;
        if (!allowed.has(getColumnValue(column, row))) return false;
      }
      return true;
    },
    [columns, getColumnValue, selectedByColumn]
  );

  const filteredRows = useMemo(
    () => (rows ?? []).filter((row) => rowMatchesFilters(row)),
    [rowMatchesFilters, rows]
  );

  const getUniqueValues = useCallback(
    (columnId) => {
      const column = columns.find((item) => item.id === columnId);
      if (!column) return [];
      const values = new Set();
      for (const row of rows ?? []) {
        if (!rowMatchesFilters(row, columnId)) continue;
        values.add(getColumnValue(column, row));
      }
      return Array.from(values).sort((a, b) =>
        a.localeCompare(b, "es", { sensitivity: "base", numeric: true })
      );
    },
    [columns, getColumnValue, rowMatchesFilters, rows]
  );

  const isColumnFiltered = useCallback(
    (columnId) => selectedByColumn[columnId] instanceof Set,
    [selectedByColumn]
  );

  const hasActiveFilters = useMemo(
    () => columns.some((column) => selectedByColumn[column.id] instanceof Set),
    [columns, selectedByColumn]
  );

  const setColumnSelectedValues = useCallback((columnId, values) => {
    setSelectedByColumn((current) => {
      const next = { ...current };
      if (values == null) {
        delete next[columnId];
        return next;
      }
      next[columnId] = values instanceof Set ? values : new Set(values);
      return next;
    });
  }, []);

  const clearColumnFilter = useCallback((columnId) => {
    setSelectedByColumn((current) => {
      if (!(columnId in current)) return current;
      const next = { ...current };
      delete next[columnId];
      return next;
    });
  }, []);

  const clearAllFilters = useCallback(() => {
    setSelectedByColumn({});
  }, []);

  const getSelectedValues = useCallback(
    (columnId) => selectedByColumn[columnId] ?? null,
    [selectedByColumn]
  );

  return {
    filteredRows,
    getUniqueValues,
    isColumnFiltered,
    hasActiveFilters,
    getSelectedValues,
    setColumnSelectedValues,
    clearColumnFilter,
    clearAllFilters,
  };
}
