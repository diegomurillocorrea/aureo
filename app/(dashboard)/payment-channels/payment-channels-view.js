"use client";

import { useRouter } from "next/navigation";
import { useState, useCallback, useMemo } from "react";
import { TableEditDeleteActions } from "@/components/table-edit-delete-actions";
import {
  FilterableTableHead,
  TableMobileColumnFilters,
  buildHeaderFilterProps,
} from "@/components/table-header-filter";
import { useTableColumnFilters } from "@/hooks/use-table-column-filters";
import { useBreakpoint } from "@/hooks/use-breakpoint";
import { formatDateEsSv } from "@/lib/datetime";
import {
  PAYMENT_CHANNEL_TYPE_CARD,
  PAYMENT_CHANNEL_TYPE_MOBILE_BANKING,
  formatPaymentChannelLabel,
  getPaymentChannelDetail,
  getPaymentChannelTypeLabel,
} from "@/lib/payment-channel-label";
import {
  tableHeadClass,
  tableMobileListAltClass,
  tableScrollBodyClass,
  tableViewRootClass,
  tableViewSectionClass,
  tableViewSectionTitleClass,
} from "@/lib/table-scroll-shell";
import { usePermissions } from "../permissions-provider";
import {
  createPaymentChannelAction,
  updatePaymentChannelAction,
  deletePaymentChannelAction,
} from "./actions";

const EMPTY_FORM = {
  type: PAYMENT_CHANNEL_TYPE_CARD,
  last_four: "",
  bank_name: "",
};

export function PaymentChannelsView({ initialPaymentChannels, fetchError }) {
  const router = useRouter();
  const breakpoint = useBreakpoint();
  const isMobile = breakpoint === "mobile";
  const { can } = usePermissions();
  const canCreate = can("payment_channels", "create");
  const canEdit = can("payment_channels", "edit");
  const canDelete = can("payment_channels", "delete");
  const paymentChannels = initialPaymentChannels;
  const [formOpen, setFormOpen] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");

  const isEditing = formOpen && formOpen !== "create";

  const searchedPaymentChannels = useMemo(() => {
    if (!searchQuery.trim()) return paymentChannels;
    const q = searchQuery.trim().toLowerCase();
    return paymentChannels.filter((channel) => {
      const typeLabel = getPaymentChannelTypeLabel(channel).toLowerCase();
      const detail = getPaymentChannelDetail(channel).toLowerCase();
      const label = formatPaymentChannelLabel(channel).toLowerCase();
      return typeLabel.includes(q) || detail.includes(q) || label.includes(q);
    });
  }, [paymentChannels, searchQuery]);

  const filterColumns = useMemo(
    () => [
      {
        id: "type",
        label: "Tipo",
        getValue: (channel) => getPaymentChannelTypeLabel(channel),
      },
      {
        id: "detail",
        label: "Detalle",
        getValue: (channel) => getPaymentChannelDetail(channel),
      },
      {
        id: "created",
        label: "Creado",
        getValue: (channel) => formatDateEsSv(channel.created_at),
      },
    ],
    []
  );

  const columnFilters = useTableColumnFilters({
    rows: searchedPaymentChannels,
    columns: filterColumns,
  });
  const filteredPaymentChannels = columnFilters.filteredRows;

  const openCreate = useCallback(() => {
    setFormOpen("create");
    setFormData(EMPTY_FORM);
    setFormError(null);
  }, []);

  const openEdit = useCallback((channel) => {
    setFormOpen(channel);
    setFormData({
      type: channel.type ?? PAYMENT_CHANNEL_TYPE_CARD,
      last_four: channel.last_four ?? "",
      bank_name: channel.bank_name ?? "",
    });
    setFormError(null);
  }, []);

  const closeForm = useCallback(() => {
    setFormOpen(null);
    setFormData(EMPTY_FORM);
    setFormError(null);
  }, []);

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setFormError(null);

    if (formData.type === PAYMENT_CHANNEL_TYPE_CARD) {
      const lastFour = (formData.last_four ?? "").trim();
      if (!/^[0-9]{4}$/.test(lastFour)) {
        setFormError("Los últimos 4 dígitos de la tarjeta son requeridos.");
        return;
      }
    } else if (formData.type === PAYMENT_CHANNEL_TYPE_MOBILE_BANKING) {
      const bankName = (formData.bank_name ?? "").trim();
      if (!bankName) {
        setFormError("El nombre de la banca es requerido.");
        return;
      }
      if (bankName.length > 25) {
        setFormError("El nombre de la banca no puede superar 25 caracteres.");
        return;
      }
    } else {
      setFormError("El tipo de canal de pago es requerido.");
      return;
    }

    setIsSubmitting(true);

    if (isEditing) {
      const result = await updatePaymentChannelAction(formOpen.id, formData);
      setIsSubmitting(false);
      if (result.error) {
        setFormError(result.error);
        return;
      }
      closeForm();
      router.refresh();
      return;
    }

    const result = await createPaymentChannelAction(formData);
    setIsSubmitting(false);
    if (result.error) {
      setFormError(result.error);
      return;
    }
    closeForm();
    router.refresh();
  };

  const handleDeleteClick = useCallback((channel) => {
    setDeleteTarget(channel);
    setDeleteError(null);
  }, []);

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setDeleteError(null);
    const result = await deletePaymentChannelAction(deleteTarget.id);
    setIsDeleting(false);
    if (result.error) {
      setDeleteError(result.error);
      return;
    }
    setDeleteTarget(null);
    router.refresh();
  };

  const handleDeleteCancel = useCallback(() => {
    setDeleteTarget(null);
    setDeleteError(null);
  }, []);

  const inputClass =
    "w-full rounded-xl border border-marea/20 bg-crema px-3 py-2.5 text-tinta placeholder-marea/60 transition-all duration-200 focus:border-marea focus:outline-none focus:ring-2 focus:ring-marea/20 disabled:opacity-50";

  const isCardType = formData.type === PAYMENT_CHANNEL_TYPE_CARD;

  return (
    <div className={tableViewRootClass}>
      <header className="shrink-0 space-y-1.5">
        <div className="flex flex-col items-stretch gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="h-10 w-1 shrink-0 rounded-full bg-ambar"
              aria-hidden
            />
            <h1 className="text-2xl font-bold tracking-tight text-tinta tablet:text-3xl">
              Canales de Pago
            </h1>
          </div>
          {canCreate && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex h-11 w-fit shrink-0 items-center justify-center rounded-xl bg-ambar px-5 text-sm font-medium text-tinta transition-all duration-200 hover:bg-ambar/90 focus:outline-none focus:ring-2 focus:ring-marea focus:ring-offset-2"
              aria-label="Agregar canal de pago"
            >
              Agregar canal
            </button>
          )}
        </div>
        <p className="pl-4 text-sm text-tinta lg:text-marea tablet:text-base">
          Guarda tarjetas (últimos 4 dígitos) o bancas móviles usadas en los pagos.
          {paymentChannels.length > 0 ? (
            <>
              {" "}
              <span className="font-medium text-tinta">
                {paymentChannels.length}{" "}
                {paymentChannels.length === 1 ? "canal" : "canales"}
              </span>
            </>
          ) : null}
        </p>
      </header>

      {fetchError && (
        <div
          role="alert"
          className="shrink-0 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {fetchError}
        </div>
      )}

      {paymentChannels.length > 0 && (
        <div className="flex shrink-0 flex-col gap-2 tablet:flex-row tablet:items-center">
          <div className="relative min-w-0 flex-1">
            <label htmlFor="payment-channel-search" className="sr-only">
              Buscar canales por tipo o detalle
            </label>
            <input
              id="payment-channel-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por tipo o detalle..."
              className="w-full rounded-full border border-marea/30 bg-crema pl-10 pr-4 py-2.5 text-tinta placeholder-marea/60 transition-all duration-200 focus:border-marea focus:outline-none focus:ring-2 focus:ring-marea/20"
              aria-label="Buscar canales de pago por tipo o detalle"
            />
            <svg
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-marea"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </div>
          {isMobile ? (
            <TableMobileColumnFilters
              columns={filterColumns}
              filters={columnFilters}
            />
          ) : null}
        </div>
      )}

      <div className={tableViewSectionClass}>
        <div className={tableViewSectionTitleClass}>
          <h2 className="text-sm font-semibold text-crema">
            Lista de canales de pago
          </h2>
        </div>

        {paymentChannels.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-5 px-4 py-20 text-center">
            <p className="text-sm text-tinta lg:text-marea">
              Aún no hay canales de pago. Agrega tu primer canal para comenzar.
            </p>
            {canCreate && (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex h-11 items-center justify-center rounded-xl bg-ambar px-5 text-sm font-medium text-tinta transition-all hover:bg-ambar/90"
                aria-label="Agregar canal de pago"
              >
                Agregar canal
              </button>
            )}
          </div>
        ) : searchedPaymentChannels.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-5 px-4 py-20 text-center">
            <p className="text-sm text-tinta lg:text-marea">
              No se encontraron canales con ese criterio de búsqueda.
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="inline-flex h-11 items-center justify-center rounded-xl border border-marea/20 bg-crema px-5 text-sm font-medium text-tinta transition-all hover:bg-crema"
              aria-label="Limpiar búsqueda"
            >
              Limpiar búsqueda
            </button>
          </div>
        ) : filteredPaymentChannels.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-5 px-4 py-20 text-center">
            <p className="text-sm text-tinta lg:text-marea">
              No se encontraron resultados con los filtros de columna.
            </p>
            <button
              type="button"
              onClick={() => columnFilters.clearAllFilters()}
              className="inline-flex h-11 items-center justify-center rounded-xl border border-marea/20 bg-crema px-5 text-sm font-medium text-tinta transition-all hover:bg-crema"
              aria-label="Limpiar filtros de columna"
            >
              Limpiar filtros
            </button>
          </div>
        ) : isMobile ? (
          <ul className={tableMobileListAltClass} role="list">
            {filteredPaymentChannels.map((channel, index) => (
              <li
                key={channel.id}
                className="flex flex-col gap-2 px-4 py-4 first:pt-4 last:pb-4 transition-colors hover:bg-bruma/40 tablet:px-6"
              >
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-medium text-tinta lg:text-marea" aria-hidden>
                    {index + 1}.
                  </span>
                  <span className="font-semibold text-tinta">
                    {formatPaymentChannelLabel(channel)}
                  </span>
                  <span className="text-xs text-tinta lg:text-marea">
                    {formatDateEsSv(channel.created_at)}
                  </span>
                </div>
                <TableEditDeleteActions
                  canEdit={canEdit}
                  canDelete={canDelete}
                  editLabel={`Editar ${formatPaymentChannelLabel(channel)}`}
                  deleteLabel={`Eliminar ${formatPaymentChannelLabel(channel)}`}
                  onEdit={() => openEdit(channel)}
                  onDelete={() => handleDeleteClick(channel)}
                  className="flex items-center gap-2 pt-2 lg:gap-1"
                />
              </li>
            ))}
          </ul>
        ) : (
          <div className={tableScrollBodyClass}>
            <table className="w-full text-left text-sm" role="grid">
              <thead className={tableHeadClass}>
                <tr className="border-b border-bruma">
                  <th className="w-12 px-2 py-3.5 font-semibold text-tinta tablet:px-4" scope="col">
                    #
                  </th>
                  <FilterableTableHead
                    label="Tipo"
                    className="px-4 py-3.5 font-semibold text-tinta tablet:px-6"
                    filter={buildHeaderFilterProps(columnFilters, "type", "Tipo")}
                  />
                  <FilterableTableHead
                    label="Detalle"
                    className="px-4 py-3.5 font-semibold text-tinta tablet:px-6"
                    filter={buildHeaderFilterProps(columnFilters, "detail", "Detalle")}
                  />
                  <FilterableTableHead
                    label="Creado"
                    className="px-4 py-3.5 font-semibold text-tinta tablet:px-6"
                    filter={buildHeaderFilterProps(columnFilters, "created", "Creado")}
                  />
                  {(canEdit || canDelete) && (
                    <th className="px-4 py-3.5 font-semibold text-tinta tablet:px-6">
                      Acciones
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {filteredPaymentChannels.map((channel, index) => (
                  <tr
                    key={channel.id}
                    className="border-b border-bruma last:border-0 transition-colors hover:bg-bruma/40"
                  >
                    <td className="w-12 px-2 py-3.5 text-marea tablet:px-4" aria-label={`Fila ${index + 1}`}>
                      {index + 1}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-tinta tablet:px-6">
                      {getPaymentChannelTypeLabel(channel)}
                    </td>
                    <td className="px-4 py-3.5 text-tinta tablet:px-6">
                      {getPaymentChannelDetail(channel)}
                    </td>
                    <td className="px-4 py-3.5 text-marea tablet:px-6">
                      {formatDateEsSv(channel.created_at)}
                    </td>
                    {(canEdit || canDelete) && (
                      <td className="px-4 py-3.5 tablet:px-6">
                        <TableEditDeleteActions
                          canEdit={canEdit}
                          canDelete={canDelete}
                          editLabel={`Editar ${formatPaymentChannelLabel(channel)}`}
                          deleteLabel={`Eliminar ${formatPaymentChannelLabel(channel)}`}
                          onEdit={() => openEdit(channel)}
                          onDelete={() => handleDeleteClick(channel)}
                        />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm tablet:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="payment-channel-form-title"
        >
          <div
            className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-marea/20 bg-crema p-6 shadow-xl tablet:p-8"
            onKeyDown={(e) => e.key === "Escape" && closeForm()}
          >
            <h2 id="payment-channel-form-title" className="text-xl font-bold text-tinta">
              {isEditing ? "Editar canal de pago" : "Agregar canal de pago"}
            </h2>
            <form
              onSubmit={handleFormSubmit}
              className="mt-6 flex flex-col gap-5"
            >
              <div>
                <label
                  htmlFor="payment-channel-type"
                  className="mb-1.5 block text-sm font-medium text-tinta"
                >
                  Tipo <span className="text-red-500">*</span>
                </label>
                <select
                  id="payment-channel-type"
                  required
                  value={formData.type}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      type: e.target.value,
                      last_four: "",
                      bank_name: "",
                    }))
                  }
                  disabled={isSubmitting}
                  className={inputClass}
                >
                  <option value={PAYMENT_CHANNEL_TYPE_CARD}>Tarjeta</option>
                  <option value={PAYMENT_CHANNEL_TYPE_MOBILE_BANKING}>
                    Banca Móvil
                  </option>
                </select>
              </div>

              {isCardType ? (
                <div>
                  <label
                    htmlFor="payment-channel-last-four"
                    className="mb-1.5 block text-sm font-medium text-tinta"
                  >
                    Últimos 4 dígitos <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="payment-channel-last-four"
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    required
                    value={formData.last_four}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        last_four: e.target.value.replace(/\D/g, "").slice(0, 4),
                      }))
                    }
                    disabled={isSubmitting}
                    placeholder="1234"
                    className={inputClass}
                    aria-invalid={!!formError}
                  />
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="payment-channel-bank-name"
                    className="mb-1.5 block text-sm font-medium text-tinta"
                  >
                    Banca en línea <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="payment-channel-bank-name"
                    type="text"
                    maxLength={25}
                    required
                    value={formData.bank_name}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        bank_name: e.target.value.slice(0, 25),
                      }))
                    }
                    disabled={isSubmitting}
                    placeholder="Ej: Banco Agrícola"
                    className={inputClass}
                    aria-invalid={!!formError}
                  />
                </div>
              )}

              {formError && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-700"
                >
                  {formError}
                </div>
              )}

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={isSubmitting}
                  className="flex-1 rounded-xl border border-marea/20 bg-crema px-4 py-3 text-sm font-medium text-tinta transition-all hover:bg-crema disabled:opacity-50"
                  aria-label="Cancelar"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 rounded-xl bg-ambar px-4 py-3 text-sm font-medium text-tinta transition-all hover:bg-ambar/90 focus:outline-none focus:ring-2 focus:ring-marea focus:ring-offset-2 disabled:opacity-50"
                  aria-busy={isSubmitting}
                  aria-label={isEditing ? "Guardar cambios" : "Crear canal de pago"}
                >
                  {isSubmitting
                    ? "Guardando…"
                    : isEditing
                      ? "Guardar"
                      : "Crear"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-dialog-title"
          aria-describedby="delete-dialog-desc"
        >
          <div className="w-full max-w-sm rounded-2xl border border-marea/20 bg-crema p-6 shadow-xl">
            <h2 id="delete-dialog-title" className="text-xl font-bold text-tinta">
              Eliminar canal de pago
            </h2>
            <p id="delete-dialog-desc" className="mt-2 text-sm text-tinta lg:text-marea">
              ¿Estás seguro de que deseas eliminar{" "}
              <strong>{formatPaymentChannelLabel(deleteTarget)}</strong>
              ? Esta acción no se puede deshacer.
            </p>
            {deleteError && (
              <div
                role="alert"
                className="mt-3 rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-700"
              >
                {deleteError}
              </div>
            )}
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={handleDeleteCancel}
                disabled={isDeleting}
                className="flex-1 rounded-xl border border-marea/20 bg-crema px-4 py-3 text-sm font-medium text-tinta transition-all hover:bg-crema disabled:opacity-50"
                aria-label="Cancelar"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                disabled={isDeleting}
                className="flex-1 rounded-xl bg-red-600 px-4 py-3 text-sm font-medium text-white transition-all hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 disabled:opacity-50"
                aria-busy={isDeleting}
                aria-label="Eliminar canal de pago"
              >
                {isDeleting ? "Eliminando…" : "Eliminar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
