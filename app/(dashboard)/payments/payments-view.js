"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { ActionIconButton } from "@/components/action-icon-button";
import {
  FilterableTableHead,
  TableHeaderFilter,
  TableMobileColumnFilters,
  buildHeaderFilterProps,
} from "@/components/table-header-filter";
import {
  Calendar,
  Check,
  Copy,
  CreditCard,
  Hash,
  LoaderCircle,
  MessageCircleMore,
  Pencil,
  Send,
  Trash2,
  User,
} from "lucide-react";
import { useTableColumnFilters } from "@/hooks/use-table-column-filters";
import { useBreakpoint } from "@/hooks/use-breakpoint";
import {
  endOfDayEsSv,
  formatDateEsSv,
  formatDateTimeEsSv,
  getElSalvadorParts,
  parseDateInputEsSv,
  startOfDayEsSv,
  toDateInputValueEsSv,
} from "@/lib/datetime";
import { formatAmount } from "@/lib/money";
import {
  formatPaymentChannelLabel,
  normalizePaymentChannelRef,
} from "@/lib/payment-channel-label";
import {
  tableHeadClass,
  tableHeadCellClass,
  tableScrollBodyClass,
  tableViewRootClass,
  tableViewSectionClass,
  tableViewSectionTitleClass,
} from "@/lib/table-scroll-shell";
import { buildPaymentConfirmationUrl } from "@/lib/whatsapp/payment-confirmation-link";
import { PaymentEditView } from "../[serviceId]/[billId]/payment-edit-view";
import { deletePaymentAction, markPaymentWhatsAppSent } from "./actions";
import {
  PAYMENT_STATUS_REGISTERED,
  PAYMENT_STATUS_PAID,
  PAYMENT_STATUS_SENT,
  normalizePaymentStatus,
  getPaymentStatusLabel,
} from "./constants";
import { usePermissions } from "../permissions-provider";

function normalizeReceiptRef(receipt) {
  if (!receipt) return null;
  if (Array.isArray(receipt)) return receipt[0] ?? null;
  return receipt;
}

function normalizeClient(client) {
  if (!client) return null;
  if (Array.isArray(client)) return client[0] ?? null;
  return client;
}

function getClientDisplayName(client) {
  const c = normalizeClient(client);
  if (!c) return "—";
  const fullName = [c.name, c.last_name].filter(Boolean).join(" ").trim();
  return fullName || "—";
}

function getReceiptLabel(receipt) {
  const r = normalizeReceiptRef(receipt);
  if (!r) return "";
  const clientName = getClientDisplayName(r.clients ?? r.client);
  const service = r.services ?? r.service;
  const svc = Array.isArray(service) ? service[0] : service;
  const serviceName = svc?.name ?? "—";
  const account = r.account_receipt_number ?? "";
  return `${clientName} · ${serviceName}${account ? ` (${account})` : ""}`;
}

function getPaymentReceiptDisplay(payment) {
  return getReceiptLabel(payment.receipt ?? payment.receipts);
}

function getPaymentClientName(payment) {
  const receipt = normalizeReceiptRef(payment.receipt ?? payment.receipts);
  return getClientDisplayName(receipt?.clients ?? receipt?.client);
}

function getPaymentAccountNumber(payment) {
  const receipt = normalizeReceiptRef(payment.receipt ?? payment.receipts);
  return (receipt?.account_receipt_number ?? "").trim();
}

function getPaymentReceipt(payment) {
  return normalizeReceiptRef(payment?.receipt ?? payment?.receipts);
}

function getPaymentService(payment) {
  const receipt = getPaymentReceipt(payment);
  if (!receipt) return null;
  const service = receipt.services ?? receipt.service;
  return Array.isArray(service) ? service[0] ?? null : service;
}

function getPaymentServiceId(payment) {
  return getPaymentService(payment)?.id ?? null;
}

function getPaymentServiceName(payment) {
  const receipt = normalizeReceiptRef(payment.receipt ?? payment.receipts);
  if (!receipt) return "";
  const service = receipt.services ?? receipt.service;
  const svc = Array.isArray(service) ? service[0] : service;
  return (svc?.name ?? "").trim();
}

function getPaymentServiceLink(payment) {
  const receipt = normalizeReceiptRef(payment.receipt ?? payment.receipts);
  if (!receipt) return "";
  const service = receipt.services ?? receipt.service;
  const svc = Array.isArray(service) ? service[0] : service;
  return typeof svc?.link === "string" ? svc.link.trim() : "";
}

function getPaymentChannel(payment) {
  return normalizePaymentChannelRef(payment?.payment_channels);
}

function getPaymentChannelDisplay(payment) {
  return formatPaymentChannelLabel(getPaymentChannel(payment));
}

function paymentMatchesSearch(payment, query) {
  const q = query.trim().toLowerCase();
  if (!q) return true;

  const haystack = [
    getPaymentClientName(payment),
    getPaymentAccountNumber(payment),
    getPaymentServiceName(payment),
    getPaymentChannelDisplay(payment),
    getPaymentStatusLabel(payment?.status),
    formatAmount(payment.total_amount),
    formatAmount(payment.commission),
    formatDateTimeEsSv(payment.created_at),
  ]
    .join(" ")
    .toLowerCase();

  return haystack.includes(q);
}

function hasStoredProof(payment) {
  return Boolean(payment?.proof_bucket && payment?.proof_path);
}

function canShowWhatsAppConfirmation(payment) {
  if (!hasStoredProof(payment)) return false;
  const status = normalizePaymentStatus(payment?.status);
  return status === PAYMENT_STATUS_PAID || status === PAYMENT_STATUS_SENT;
}

function canSendWhatsAppConfirmation(payment) {
  if (!hasStoredProof(payment)) return false;
  const status = normalizePaymentStatus(payment?.status);
  return status === PAYMENT_STATUS_PAID || status === PAYMENT_STATUS_SENT;
}

function getPaymentServiceImageUrl(payment) {
  const receipt = normalizeReceiptRef(payment.receipt ?? payment.receipts);
  if (!receipt) return null;
  const service = receipt.services ?? receipt.service;
  const svc = Array.isArray(service) ? service[0] : service;
  if (!svc?.image_bucket || !svc?.image_path) return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return null;
  return `${base}/storage/v1/object/public/${svc.image_bucket}/${svc.image_path}`;
}

function ServiceImageThumb({
  url,
  size = "h-9 w-9",
  rounded = "rounded-lg",
  href,
  serviceName = "servicio",
}) {
  const link = typeof href === "string" ? href.trim() : "";

  const content = url ? (
    <img
      src={url}
      alt={link ? `Logo de ${serviceName}` : ""}
      className={`${size} shrink-0 ${rounded} border border-bruma object-contain bg-crema `}
    />
  ) : (
    <div
      className={`${size} flex shrink-0 items-center justify-center ${rounded} border border-dashed border-bruma text-marea `}
      aria-hidden={!link}
    >
      <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
      </svg>
    </div>
  );

  if (!link) return content;

  return (
    <a
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      tabIndex={0}
      className={`inline-flex shrink-0 cursor-pointer transition-opacity hover:opacity-80 focus:outline-none focus:ring-2 focus:ring-marea/50 focus:ring-offset-2 ${rounded}`}
      aria-label={`Abrir sitio de ${serviceName} en una nueva pestaña`}
      title={`Ir a ${serviceName} (nueva pestaña)`}
    >
      {content}
    </a>
  );
}

function getStatusBadgeClass(status) {
  switch (normalizePaymentStatus(status)) {
    case PAYMENT_STATUS_PAID:
      return "bg-ambar text-tinta";
    case PAYMENT_STATUS_SENT:
      return "bg-marea text-crema";
    case PAYMENT_STATUS_REGISTERED:
    default:
      return "bg-bruma text-tinta";
  }
}

const PERIOD_OPTIONS = [
  { value: "diario", label: "Diario" },
  { value: "semanal", label: "Semanal" },
  { value: "mensual", label: "Mensual" },
  { value: "anual", label: "Anual" },
  { value: "personalizado", label: "Personalizado" },
];

const filterControlClass =
  "w-full min-w-40 rounded-xl border border-marea/20 bg-crema px-3 py-2.5 text-base text-tinta transition-all duration-200 focus:border-marea focus:outline-none focus:ring-2 focus:ring-marea/20 lg:text-sm";

const PERIOD_QUERY_VALUES = new Set([
  "semanal",
  "mensual",
  "anual",
  "personalizado",
]);

/** Query format: DDMMYYYY (e.g. 01082026 → 1 Aug 2026), El Salvador calendar day */
function formatDateQueryParam(date) {
  const { year, month, day } = getElSalvadorParts(date);
  const dd = String(day).padStart(2, "0");
  const mm = String(month).padStart(2, "0");
  const yyyy = String(year);
  return `${dd}${mm}${yyyy}`;
}

function parseDateQueryParam(value) {
  if (!value || !/^\d{8}$/.test(value)) return null;
  const day = Number(value.slice(0, 2));
  const month = Number(value.slice(2, 4));
  const year = Number(value.slice(4, 8));
  if (!day || !month || !year) return null;
  return parseDateInputEsSv(
    `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
  );
}

function normalizePeriodParam(value) {
  if (!value || value === "diario") return "diario";
  if (PERIOD_QUERY_VALUES.has(value)) return value;
  return "diario";
}

function yyyyMmDdToQueryParam(yyyyMmDd) {
  const date = parseDateInputEsSv(yyyyMmDd);
  if (!date) return null;
  return formatDateQueryParam(date);
}

function periodFilterSignature(params) {
  return [
    params.get("period") ?? "",
    params.get("date") ?? "",
    params.get("from") ?? "",
    params.get("to") ?? "",
  ].join("|");
}

function arePeriodFilterParamsEqual(a, b) {
  return periodFilterSignature(a) === periodFilterSignature(b);
}

/**
 * Canonical filter state from the URL.
 * @param {{ get: (key: string) => string | null }} searchParams
 */
function resolveFilterStateFromSearchParams(searchParams) {
  const period = normalizePeriodParam(searchParams.get("period"));
  const todayValue = toDateInputValueEsSv(new Date());
  const dateFromUrl = parseDateQueryParam(searchParams.get("date"));
  const fallbackDateValue = dateFromUrl
    ? toDateInputValueEsSv(dateFromUrl)
    : todayValue;

  if (period === "personalizado") {
    let fromDate = parseDateQueryParam(searchParams.get("from"));
    let toDate = parseDateQueryParam(searchParams.get("to"));
    if (!fromDate) fromDate = parseDateInputEsSv(fallbackDateValue);
    if (!toDate) toDate = parseDateInputEsSv(fallbackDateValue);
    if (fromDate && toDate && fromDate.getTime() > toDate.getTime()) {
      const swapped = fromDate;
      fromDate = toDate;
      toDate = swapped;
    }
    return {
      period: "personalizado",
      selectedDate: fallbackDateValue,
      customFrom: toDateInputValueEsSv(fromDate),
      customTo: toDateInputValueEsSv(toDate),
    };
  }

  return {
    period,
    selectedDate: fallbackDateValue,
    customFrom: fallbackDateValue,
    customTo: fallbackDateValue,
  };
}

/**
 * Build query params for the given filter state. Preserves unrelated keys.
 * @param {{ toString: () => string }} currentSearchParams
 * @param {{ period: string; selectedDate: string; customFrom: string; customTo: string }} filterState
 */
function buildPeriodFilterSearchParams(currentSearchParams, filterState) {
  const params = new URLSearchParams(currentSearchParams.toString());
  params.delete("period");
  params.delete("from");
  params.delete("to");
  params.delete("date");
  params.delete("editPayment");

  const { period, selectedDate, customFrom, customTo } = filterState;

  if (period === "personalizado") {
    params.set("period", "personalizado");
    const todayParam = formatDateQueryParam(new Date());
    let fromParam = yyyyMmDdToQueryParam(customFrom) ?? todayParam;
    let toParam = yyyyMmDdToQueryParam(customTo) ?? fromParam;
    const fromDate = parseDateQueryParam(fromParam);
    const toDate = parseDateQueryParam(toParam);
    if (fromDate && toDate && fromDate.getTime() > toDate.getTime()) {
      const swapped = fromParam;
      fromParam = toParam;
      toParam = swapped;
    }
    params.set("from", fromParam);
    params.set("to", toParam);
    return params;
  }

  if (period !== "diario") {
    params.set("period", period);
  }
  params.set(
    "date",
    yyyyMmDdToQueryParam(selectedDate) ?? formatDateQueryParam(new Date())
  );
  return params;
}

function getPeriodRange(period, selectedDateValue, customFrom, customTo) {
  if (period === "personalizado") {
    const fromDate = parseDateInputEsSv(customFrom);
    const toDate = parseDateInputEsSv(customTo);
    if (!fromDate || !toDate) return null;

    return {
      from: startOfDayEsSv(fromDate),
      to: endOfDayEsSv(toDate),
    };
  }

  const selectedDate = parseDateInputEsSv(selectedDateValue) ?? new Date();
  const selectedParts = getElSalvadorParts(selectedDate);

  if (period === "diario") {
    return {
      from: startOfDayEsSv(selectedDate),
      to: endOfDayEsSv(selectedDate),
    };
  }

  if (period === "semanal") {
    const weekday = new Date(
      Date.UTC(selectedParts.year, selectedParts.month - 1, selectedParts.day)
    ).getUTCDay();
    const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
    const mondayDay = selectedParts.day + mondayOffset;
    const mondayUtc = new Date(
      Date.UTC(selectedParts.year, selectedParts.month - 1, mondayDay, 12)
    );
    const sundayUtc = new Date(
      Date.UTC(selectedParts.year, selectedParts.month - 1, mondayDay + 6, 12)
    );
    return { from: startOfDayEsSv(mondayUtc), to: endOfDayEsSv(sundayUtc) };
  }

  if (period === "mensual") {
    const start = parseDateInputEsSv(
      `${selectedParts.year}-${String(selectedParts.month).padStart(2, "0")}-01`
    );
    const lastDay = new Date(
      Date.UTC(selectedParts.year, selectedParts.month, 0)
    ).getUTCDate();
    const end = parseDateInputEsSv(
      `${selectedParts.year}-${String(selectedParts.month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`
    );
    if (!start || !end) return null;
    return { from: startOfDayEsSv(start), to: endOfDayEsSv(end) };
  }

  if (period === "anual") {
    const start = parseDateInputEsSv(`${selectedParts.year}-01-01`);
    const end = parseDateInputEsSv(`${selectedParts.year}-12-31`);
    if (!start || !end) return null;
    return { from: startOfDayEsSv(start), to: endOfDayEsSv(end) };
  }

  return null;
}

function isPaymentInRange(payment, range) {
  if (!range) return true;
  if (!payment?.created_at) return false;
  const createdAt = new Date(payment.created_at);
  if (Number.isNaN(createdAt.getTime())) return false;
  return createdAt >= range.from && createdAt <= range.to;
}

function StatusBadge({ status, showIcon = false }) {
  const label = getPaymentStatusLabel(status);
  const normalized = normalizePaymentStatus(status);
  const showCheck =
    showIcon &&
    (normalized === PAYMENT_STATUS_SENT || normalized === PAYMENT_STATUS_PAID);

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${getStatusBadgeClass(status)}`}
      aria-label={`Estado: ${label}`}
    >
      {showCheck ? <Check className="h-3.5 w-3.5 shrink-0" aria-hidden /> : null}
      {label}
    </span>
  );
}

function formatPaymentCardDateTime(isoString) {
  return formatDateTimeEsSv(isoString).replace(" - ", " • ");
}

function PaymentMobileInfoRow({
  icon,
  label,
  value,
  copyValue,
  copyLabel,
  onCopied,
  onCopyError,
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-bruma text-marea"
        aria-hidden
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-marea">{label}</p>
        <p className="wrap-anywhere text-sm font-semibold text-tinta">{value}</p>
      </div>
      <CopyIconButton
        value={copyValue}
        label={copyLabel}
        onCopied={onCopied}
        onError={onCopyError}
      />
    </div>
  );
}

function PaymentMobileActions({
  payment,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
  onSendWhatsAppConfirmation,
  sendingWhatsAppPaymentIds,
}) {
  const items = [];

  if (canEdit) {
    items.push({
      id: "edit",
      label: "Editar",
      ariaLabel: "Editar",
      toneClass: "text-marea hover:bg-bruma/60",
      onClick: () => onEdit(payment),
      disabled: false,
      icon: <Pencil className="h-4 w-4" aria-hidden />,
    });
  }

  if (canDelete) {
    items.push({
      id: "delete",
      label: "Eliminar",
      ariaLabel: "Eliminar",
      toneClass: "text-red-600 hover:bg-red-50",
      onClick: () => onDelete(payment),
      disabled: false,
      icon: <Trash2 className="h-4 w-4" aria-hidden />,
    });
  }

  if (canShowWhatsAppConfirmation(payment)) {
    const isSendingWhatsApp = sendingWhatsAppPaymentIds.has(payment.id);
    const isAlreadySent =
      normalizePaymentStatus(payment?.status) === PAYMENT_STATUS_SENT;
    items.push({
      id: "whatsapp-confirmation",
      label: "Enviar por WhatsApp",
      ariaLabel: isAlreadySent
        ? "Volver a abrir la confirmación en WhatsApp"
        : "Enviar por WhatsApp",
      toneClass: "text-marea hover:bg-bruma/60",
      onClick: () => onSendWhatsAppConfirmation(payment),
      disabled: isSendingWhatsApp,
      icon: isSendingWhatsApp ? (
        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
      ) : (
        <Send className="h-4 w-4" aria-hidden />
      ),
    });
  }

  if (items.length === 0) {
    return (
      <p className="px-4 py-3 text-center text-sm text-marea" role="status">
        Sin acciones disponibles
      </p>
    );
  }

  return (
    <div className="flex">
      {items.map((item, index) => (
        <button
          key={item.id}
          type="button"
          onClick={item.onClick}
          disabled={item.disabled}
          aria-label={item.ariaLabel}
          className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-1 px-2 py-3 text-center text-xs font-medium leading-tight transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-marea/50 disabled:cursor-not-allowed disabled:opacity-50 ${item.toneClass} ${index > 0 ? "border-l border-marea/15" : ""}`}
        >
          {item.icon}
          <span>{item.label}</span>
        </button>
      ))}
    </div>
  );
}

function PaymentMobileCard({
  payment,
  index,
  onCopied,
  onCopyError,
  ...actionHandlers
}) {
  const clientName = getPaymentClientName(payment);
  const accountNumber = getPaymentAccountNumber(payment) || "—";
  const serviceName = getPaymentServiceName(payment);
  const serviceLink = getPaymentServiceLink(payment);
  const imageUrl = getPaymentServiceImageUrl(payment);

  return (
    <article
      className="overflow-hidden rounded-2xl border border-marea/15 bg-crema shadow-sm"
      aria-label={`Pago ${index + 1}${serviceName ? `: ${serviceName}` : ""}`}
    >
      <div className="flex items-center gap-2.5 px-4 pb-3 pt-4">
        <span
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-bruma text-xs font-semibold tabular-nums text-tinta"
          aria-hidden
        >
          {index + 1}.
        </span>
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <ServiceImageThumb
            url={imageUrl}
            size="h-9 w-9"
            rounded="rounded-full"
            href={serviceLink}
            serviceName={serviceName || "servicio"}
          />
          {serviceName ? (
            <>
              <span className="h-5 w-px shrink-0 bg-marea/20" aria-hidden />
              <p className="min-w-0 wrap-anywhere text-sm font-semibold uppercase tracking-wide text-tinta">
                {serviceName}
              </p>
            </>
          ) : null}
        </div>
        <StatusBadge status={payment.status} showIcon />
      </div>

      <div className="border-t border-marea/15">
        <PaymentMobileInfoRow
          icon={<User className="h-4 w-4" />}
          label="Cliente"
          value={clientName}
          copyValue={clientName}
          copyLabel="Copiar nombre del cliente"
          onCopied={onCopied}
          onCopyError={onCopyError}
        />
      </div>

      <div className="border-t border-marea/15">
        <PaymentMobileInfoRow
          icon={<Hash className="h-4 w-4" />}
          label="Número de servicio"
          value={accountNumber}
          copyValue={accountNumber}
          copyLabel="Copiar número de servicio"
          onCopied={onCopied}
          onCopyError={onCopyError}
        />
      </div>

      <div className="border-t border-marea/15">
        <PaymentMobileInfoRow
          icon={<CreditCard className="h-4 w-4" />}
          label="Canal"
          value={getPaymentChannelDisplay(payment)}
          copyValue={getPaymentChannelDisplay(payment)}
          copyLabel="Copiar canal de pago"
          onCopied={onCopied}
          onCopyError={onCopyError}
        />
      </div>

      <div className="px-4 py-3">
        <div className="grid grid-cols-2 overflow-hidden rounded-xl bg-bruma/70">
          <div className="px-3 py-3">
            <p className="text-xs font-medium text-marea">Monto</p>
            <p className="mt-0.5 text-base font-semibold tabular-nums text-tinta">
              {formatAmount(payment.total_amount)}
            </p>
          </div>
          <div className="border-l border-marea/20 px-3 py-3">
            <p className="text-xs font-medium text-marea">Comisión</p>
            <p className="mt-0.5 text-base font-semibold tabular-nums text-marea">
              {formatAmount(payment.commission)}
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 px-4 pb-3 text-sm text-marea">
        <Calendar className="h-4 w-4 shrink-0 text-marea" aria-hidden />
        <time dateTime={payment.created_at || undefined}>
          {formatPaymentCardDateTime(payment.created_at)}
        </time>
      </div>

      <div className="border-t border-marea/15">
        <PaymentMobileActions payment={payment} {...actionHandlers} />
      </div>
    </article>
  );
}

function CopyIconButton({ value, label, onCopied, onError }) {
  const handleClick = async () => {
    const text = (value ?? "").trim();
    if (!text || text === "—") {
      onError?.("No hay texto para copiar.");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      onCopied?.(label);
    } catch {
      onError?.("No se pudo copiar.");
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-marea transition-colors hover:bg-bruma hover:text-tinta focus:outline-none focus-visible:ring-2 focus-visible:ring-marea/50 lg:h-7 lg:w-7"
      aria-label={label}
      title={label}
    >
      <Copy className="h-4 w-4 lg:h-3.5 lg:w-3.5" aria-hidden />
    </button>
  );
}

function PaymentActions({
  payment,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
  onSendWhatsAppConfirmation,
  sendingWhatsAppPaymentIds,
}) {
  const items = [];

  if (canEdit) {
    items.push({
      id: "edit",
      node: (
        <ActionIconButton
          label="Editar"
          tone="info"
          onClick={() => onEdit(payment)}
        >
          <Pencil className="h-4 w-4" aria-hidden />
        </ActionIconButton>
      ),
    });
  }

  if (canDelete) {
    items.push({
      id: "delete",
      node: (
        <ActionIconButton
          label="Eliminar"
          tone="danger"
          onClick={() => onDelete(payment)}
        >
          <Trash2 className="h-4 w-4" aria-hidden />
        </ActionIconButton>
      ),
    });
  }

  if (canShowWhatsAppConfirmation(payment)) {
    const isSendingWhatsApp = sendingWhatsAppPaymentIds.has(payment.id);
    const isAlreadySent =
      normalizePaymentStatus(payment?.status) === PAYMENT_STATUS_SENT;
    items.push({
      id: "whatsapp-confirmation",
      node: (
        <ActionIconButton
          label={
            isAlreadySent
              ? "Volver a abrir la confirmación en WhatsApp"
              : "Abrir confirmación de pago en WhatsApp"
          }
          tone="primary"
          disabled={isSendingWhatsApp}
          onClick={() => onSendWhatsAppConfirmation(payment)}
        >
          {isSendingWhatsApp ? (
            <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <MessageCircleMore className="h-4 w-4" aria-hidden />
          )}
        </ActionIconButton>
      ),
    });
  }

  if (items.length === 0) {
    return <span className="text-sm text-tinta lg:text-marea">—</span>;
  }

  return (
    <div className="flex flex-wrap items-center justify-start gap-2 lg:flex-nowrap lg:justify-center lg:gap-0.5">
      {items.map((item) => (
        <span key={item.id} className="inline-flex">
          {item.node}
        </span>
      ))}
    </div>
  );
}

function ServicioCell({ payment, onCopied, onCopyError }) {
  const clientName = getPaymentClientName(payment);
  const accountNumber = getPaymentAccountNumber(payment) || "—";
  const serviceName = getPaymentServiceName(payment);
  const serviceLink = getPaymentServiceLink(payment);
  const imageUrl = getPaymentServiceImageUrl(payment);

  return (
    <div className="flex items-start gap-3 text-left">
      <ServiceImageThumb
        url={imageUrl}
        size="h-11 w-11 lg:h-10 lg:w-10"
        rounded="rounded-full"
        href={serviceLink}
        serviceName={serviceName || "servicio"}
      />
      <div className="space-y-1.5 leading-relaxed">
        {serviceName ? (
          <p className="text-sm font-medium text-tinta">
            {serviceName}
          </p>
        ) : null}
        <div className="flex items-center gap-1">
          <p className="text-sm text-tinta lg:text-marea">
            <span className="font-medium text-marea">
              Cliente:{" "}
            </span>
            {clientName}
          </p>
          <CopyIconButton
            value={clientName}
            label="Copiar nombre del cliente"
            onCopied={onCopied}
            onError={onCopyError}
          />
        </div>
        <div className="flex items-center gap-1">
          <p className="text-sm text-tinta lg:text-marea">
            <span className="font-medium text-marea">
              Número de servicio:{" "}
            </span>
            {accountNumber}
          </p>
          <CopyIconButton
            value={accountNumber}
            label="Copiar número de servicio"
            onCopied={onCopied}
            onError={onCopyError}
          />
        </div>
      </div>
    </div>
  );
}

export function PaymentsView({
  initialPayments,
  initialPaymentMethods,
  initialPaymentChannels,
  fetchError,
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const breakpoint = useBreakpoint();
  const isMobile = breakpoint === "mobile";

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [copyFeedback, setCopyFeedback] = useState(null);
  const [whatsAppFeedback, setWhatsAppFeedback] = useState(null);
  const [sendingWhatsAppPaymentIds, setSendingWhatsAppPaymentIds] = useState(
    () => new Set()
  );
  const [period, setPeriod] = useState(
    () => resolveFilterStateFromSearchParams(searchParams).period
  );
  const [selectedDate, setSelectedDate] = useState(
    () => resolveFilterStateFromSearchParams(searchParams).selectedDate
  );
  const [customFrom, setCustomFrom] = useState(
    () => resolveFilterStateFromSearchParams(searchParams).customFrom
  );
  const [customTo, setCustomTo] = useState(
    () => resolveFilterStateFromSearchParams(searchParams).customTo
  );
  const [searchQuery, setSearchQuery] = useState("");
  const sendingWhatsAppPaymentIdsRef = useRef(new Set());

  const { can } = usePermissions();
  const canEditPaymentPerm = can("payments", "edit");
  const canDeletePayment = can("payments", "delete");

  const allPayments = initialPayments ?? [];
  const periodRange = getPeriodRange(
    period,
    selectedDate,
    customFrom,
    customTo
  );
  const payments =
    !periodRange
      ? []
      : allPayments.filter((payment) => isPaymentInRange(payment, periodRange));
  const searchedPayments = payments.filter((payment) =>
    paymentMatchesSearch(payment, searchQuery)
  );
  const paymentFilterColumns = useMemo(
    () => [
      {
        id: "service",
        label: "Servicio",
        getValue: (payment) => getPaymentServiceName(payment),
      },
      {
        id: "client",
        label: "Cliente",
        getValue: (payment) => getPaymentClientName(payment),
      },
      {
        id: "channel",
        label: "Canal",
        getValue: (payment) => getPaymentChannelDisplay(payment),
      },
      {
        id: "amount",
        label: "Monto",
        getValue: (payment) => formatAmount(payment.total_amount),
      },
      {
        id: "commission",
        label: "Comisión",
        getValue: (payment) => formatAmount(payment.commission),
      },
      {
        id: "status",
        label: "Estado",
        getValue: (payment) => getPaymentStatusLabel(payment?.status),
      },
      {
        id: "date",
        label: "Fecha",
        getValue: (payment) => formatDateEsSv(payment.created_at),
      },
    ],
    []
  );
  const columnFilters = useTableColumnFilters({
    rows: searchedPayments,
    columns: paymentFilterColumns,
  });
  const filteredPayments = columnFilters.filteredRows;
  const periodSpentTotal = filteredPayments.reduce((sum, payment) => {
    const amount = Number(payment.total_amount);
    if (Number.isNaN(amount)) return sum;
    return sum + amount;
  }, 0);
  const periodEarningsTotal = filteredPayments.reduce((sum, payment) => {
    const commission = Number(payment.commission);
    if (Number.isNaN(commission)) return sum;
    return sum + commission;
  }, 0);
  const filteredPaymentsCount = filteredPayments.length;
  const filteredPaymentsCountLabel = `${filteredPaymentsCount} ${
    filteredPaymentsCount === 1 ? "pago" : "pagos"
  }`;
  const periodLabel =
    PERIOD_OPTIONS.find((option) => option.value === period)?.label ?? "Período";

  const writeFiltersToUrl = useCallback(
    (nextFilterState) => {
      const nextParams = buildPeriodFilterSearchParams(
        searchParams,
        nextFilterState
      );
      if (arePeriodFilterParamsEqual(searchParams, nextParams)) return;
      router.replace(`${pathname}?${nextParams.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  useEffect(() => {
    const resolved = resolveFilterStateFromSearchParams(searchParams);
    setPeriod((current) =>
      current === resolved.period ? current : resolved.period
    );
    if (resolved.period !== "personalizado") {
      setSelectedDate((current) =>
        current === resolved.selectedDate ? current : resolved.selectedDate
      );
    }
    setCustomFrom((current) =>
      current === resolved.customFrom ? current : resolved.customFrom
    );
    setCustomTo((current) =>
      current === resolved.customTo ? current : resolved.customTo
    );

    const nextParams = buildPeriodFilterSearchParams(searchParams, resolved);
    if (arePeriodFilterParamsEqual(searchParams, nextParams)) return;
    router.replace(`${pathname}?${nextParams.toString()}`, { scroll: false });
  }, [pathname, router, searchParams]);

  const handlePeriodChange = useCallback(
    (event) => {
      const nextPeriod = event.target.value;
      if (nextPeriod === "personalizado") {
        const next = {
          period: "personalizado",
          selectedDate,
          customFrom: selectedDate,
          customTo: selectedDate,
        };
        setPeriod(next.period);
        setCustomFrom(next.customFrom);
        setCustomTo(next.customTo);
        writeFiltersToUrl(next);
        return;
      }

      const next = {
        period: nextPeriod,
        selectedDate,
        customFrom,
        customTo,
      };
      setPeriod(nextPeriod);
      writeFiltersToUrl(next);
    },
    [customFrom, customTo, selectedDate, writeFiltersToUrl]
  );

  const handleSelectedDateChange = useCallback(
    (event) => {
      const value = event.target.value;
      setSelectedDate(value);
      writeFiltersToUrl({
        period,
        selectedDate: value,
        customFrom,
        customTo,
      });
    },
    [customFrom, customTo, period, writeFiltersToUrl]
  );

  const handleCustomFromChange = useCallback(
    (event) => {
      const value = event.target.value;
      setCustomFrom(value);
      writeFiltersToUrl({
        period,
        selectedDate,
        customFrom: value,
        customTo,
      });
    },
    [customTo, period, selectedDate, writeFiltersToUrl]
  );

  const handleCustomToChange = useCallback(
    (event) => {
      const value = event.target.value;
      setCustomTo(value);
      writeFiltersToUrl({
        period,
        selectedDate,
        customFrom,
        customTo: value,
      });
    },
    [customFrom, period, selectedDate, writeFiltersToUrl]
  );

  const handleSearchChange = useCallback((event) => {
    setSearchQuery(event.target.value);
  }, []);

  useEffect(() => {
    if (!copyFeedback && !whatsAppFeedback) return;
    const timer = setTimeout(() => {
      setCopyFeedback(null);
      setWhatsAppFeedback(null);
    }, 2500);
    return () => clearTimeout(timer);
  }, [copyFeedback, whatsAppFeedback]);

  const handleEditPayment = useCallback((payment) => {
    if (!payment?.id) return;
    const receipt = getPaymentReceipt(payment);
    const service = getPaymentService(payment);
    if (!receipt?.id || !service?.id) return;
    setEditTarget(payment);
  }, []);

  const handleCloseEditPayment = useCallback(() => {
    setEditTarget(null);
  }, []);

  const handleSavedEditPayment = useCallback(() => {
    setEditTarget(null);
    router.refresh();
  }, [router]);

  useEffect(() => {
    const editPaymentId = (searchParams.get("editPayment") ?? "").trim();
    if (!editPaymentId) return;

    const payment = allPayments.find((item) => item?.id === editPaymentId);
    if (payment) {
      const receipt = getPaymentReceipt(payment);
      const service = getPaymentService(payment);
      if (receipt?.id && service?.id) setEditTarget(payment);
    }

    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.delete("editPayment");
    const query = nextParams.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [allPayments, pathname, router, searchParams]);

  const handleDeleteClick = useCallback((payment) => {
    setDeleteTarget(payment);
    setDeleteError(null);
  }, []);

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setDeleteError(null);
    const result = await deletePaymentAction(deleteTarget.id);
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

  const handleSendWhatsAppConfirmation = useCallback(
    async (payment) => {
      const paymentId = payment?.id;
      if (!paymentId || sendingWhatsAppPaymentIdsRef.current.has(paymentId)) return;

      if (!canSendWhatsAppConfirmation(payment)) {
        setWhatsAppFeedback({
          type: "error",
          message:
            "Solo los pagos con estado Pagado o Enviado y voucher pueden abrirse en WhatsApp.",
        });
        return;
      }

      const linkResult = buildPaymentConfirmationUrl(payment);
      if (linkResult.error || !linkResult.url) {
        setWhatsAppFeedback({
          type: "error",
          message: linkResult.error ?? "No se pudo preparar el enlace de WhatsApp.",
        });
        return;
      }

      sendingWhatsAppPaymentIdsRef.current.add(paymentId);
      setSendingWhatsAppPaymentIds((current) => new Set(current).add(paymentId));
      setWhatsAppFeedback(null);

      try {
        const popup = window.open(linkResult.url, "_blank");
        if (!popup) {
          setWhatsAppFeedback({
            type: "error",
            message:
              "El navegador bloqueó la ventana de WhatsApp. Permite ventanas emergentes e inténtalo de nuevo.",
          });
          return;
        }

        const status = normalizePaymentStatus(payment?.status);
        if (status === PAYMENT_STATUS_SENT) {
          setWhatsAppFeedback({
            type: "success",
            message: "Se volvió a abrir WhatsApp con la confirmación.",
          });
          return;
        }

        const result = await markPaymentWhatsAppSent(paymentId);
        if (result.error) {
          setWhatsAppFeedback({
            type: "error",
            message:
              "WhatsApp se abrió, pero no se pudo marcar el pago como Enviado.",
          });
          return;
        }

        setWhatsAppFeedback({
          type: "success",
          message:
            "Se abrió WhatsApp con la confirmación. El pago quedó como Enviado.",
        });
        router.refresh();
      } finally {
        sendingWhatsAppPaymentIdsRef.current.delete(paymentId);
        setSendingWhatsAppPaymentIds((current) => {
          const next = new Set(current);
          next.delete(paymentId);
          return next;
        });
      }
    },
    [router]
  );

  const handleCopied = useCallback((label) => {
    setCopyFeedback(
      label.includes("cliente") ? "Nombre copiado" : "ID de servicio copiado"
    );
  }, []);

  const handleCopyError = useCallback((message) => {
    setCopyFeedback(message);
  }, []);

  const actionHandlers = {
    canEdit: canEditPaymentPerm,
    canDelete: canDeletePayment,
    onEdit: handleEditPayment,
    onDelete: handleDeleteClick,
    onSendWhatsAppConfirmation: handleSendWhatsAppConfirmation,
    sendingWhatsAppPaymentIds,
  };

  const editReceipt = editTarget ? getPaymentReceipt(editTarget) : null;
  const editService = editTarget ? getPaymentService(editTarget) : null;
  const canShowEditModal = Boolean(
    editTarget?.id && editReceipt?.id && editService?.id
  );
  const changeClientReturnTo = (() => {
    if (!canShowEditModal) return null;
    const returnParams = new URLSearchParams(searchParams.toString());
    returnParams.set("editPayment", editTarget.id);
    return `/payments?${returnParams.toString()}`;
  })();

  return (
    <div className={tableViewRootClass}>
      <header className="flex shrink-0 flex-col gap-4 tablet:flex-row tablet:items-center tablet:justify-between">
        <div className="flex items-center gap-3">
          <span
            className="h-10 w-1 shrink-0 rounded-full bg-ambar"
            aria-hidden
          />
          <h1 className="text-2xl font-bold tracking-tight text-tinta tablet:text-3xl">
            Pagos
          </h1>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <div className="min-w-40">
            <label
              htmlFor="payments-period"
              className="mb-1.5 block text-sm font-medium text-tinta"
            >
              Período
            </label>
            <select
              id="payments-period"
              value={period}
              onChange={handlePeriodChange}
              className={filterControlClass}
              aria-label="Filtrar pagos por período"
            >
              {PERIOD_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {period === "personalizado" ? (
            <>
              <div className="min-w-40">
                <label
                  htmlFor="payments-period-from"
                  className="mb-1.5 block text-sm font-medium text-tinta"
                >
                  Desde
                </label>
                <input
                  id="payments-period-from"
                  type="date"
                  value={customFrom}
                  onChange={handleCustomFromChange}
                  max={customTo || undefined}
                  className={filterControlClass}
                  aria-label="Fecha inicial del período personalizado"
                />
              </div>
              <div className="min-w-40">
                <label
                  htmlFor="payments-period-to"
                  className="mb-1.5 block text-sm font-medium text-tinta"
                >
                  Hasta
                </label>
                <input
                  id="payments-period-to"
                  type="date"
                  value={customTo}
                  onChange={handleCustomToChange}
                  min={customFrom || undefined}
                  className={filterControlClass}
                  aria-label="Fecha final del período personalizado"
                />
              </div>
            </>
          ) : (
            <div className="min-w-40">
              <label
                htmlFor="payments-selected-date"
                className="mb-1.5 block text-sm font-medium text-tinta"
              >
                Fecha
              </label>
              <input
                id="payments-selected-date"
                type="date"
                value={selectedDate}
                onChange={handleSelectedDateChange}
                className={filterControlClass}
                aria-label="Seleccionar fecha específica del período"
              />
            </div>
          )}

          <div className="min-w-40">
            <p className="mb-1.5 block text-sm font-medium text-tinta">
              Total pagado
            </p>
            <div
              className={`${filterControlClass} flex items-center font-semibold tabular-nums`}
              role="status"
              aria-live="polite"
              aria-label={`Total pagado por clientes en ${periodLabel}: ${formatAmount(periodSpentTotal)}, ${filteredPaymentsCountLabel}`}
              title={`${filteredPaymentsCountLabel} · ${periodLabel}`}
            >
              {formatAmount(periodSpentTotal)}
            </div>
          </div>

          <div className="min-w-40">
            <p className="mb-1.5 block text-sm font-medium text-tinta">
              Total ganancias
            </p>
            <div
              className={`${filterControlClass} flex items-center font-semibold tabular-nums`}
              role="status"
              aria-live="polite"
              aria-label={`Total ganancias por comisiones en ${periodLabel}: ${formatAmount(periodEarningsTotal)}, ${filteredPaymentsCountLabel}`}
              title={`${filteredPaymentsCountLabel} · ${periodLabel}`}
            >
              {formatAmount(periodEarningsTotal)}
            </div>
          </div>
        </div>
      </header>

      {fetchError && (
        <div
          role="alert"
          className="shrink-0 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {fetchError}
        </div>
      )}

      {payments.length > 0 && (
        <div className="flex shrink-0 flex-col gap-2 tablet:flex-row tablet:items-center">
          <div className="relative min-w-0 flex-1">
            <label htmlFor="payment-search" className="sr-only">
              Buscar pagos por cliente, ID de servicio, canal, estado o monto
            </label>
            <input
              id="payment-search"
              type="search"
              value={searchQuery}
              onChange={handleSearchChange}
              placeholder="Buscar por cliente, ID de servicio, canal, estado o monto..."
              className="w-full rounded-full border border-marea/30 bg-crema pl-10 pr-4 py-2.5 text-tinta placeholder-marea/60 transition-all duration-200 focus:border-marea focus:outline-none focus:ring-2 focus:ring-marea/20"
              aria-label="Buscar pagos por cliente, ID de servicio, canal, estado o monto"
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
              columns={paymentFilterColumns}
              filters={columnFilters}
            />
          ) : null}
        </div>
      )}

      <section
        className={tableViewSectionClass}
        aria-label="Lista de pagos"
      >
        <div className={tableViewSectionTitleClass}>
          <h2 className="text-sm font-semibold text-crema">
            Lista de pagos
          </h2>
        </div>

        {payments.length === 0 ? (
          <div
            className="flex flex-col items-center justify-center gap-4 px-4 py-16 text-center"
            role="status"
          >
            <div
              className="flex h-14 w-14 items-center justify-center rounded-2xl bg-bruma text-tinta"
              aria-hidden
            >
              <svg
                className="h-7 w-7"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.75}
                  d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
            </div>
            <p className="text-sm text-tinta lg:text-marea">
              {allPayments.length === 0
                ? "No hay pagos para mostrar."
                : "No hay pagos en el período seleccionado."}
            </p>
          </div>
        ) : searchedPayments.length === 0 ? (
          <div
            className="flex flex-col items-center justify-center gap-4 px-4 py-16 text-center"
            role="status"
          >
            <p className="text-sm text-tinta lg:text-marea">
              No se encontraron pagos que coincidan con la búsqueda.
            </p>
          </div>
        ) : filteredPayments.length === 0 ? (
          <div
            className="flex flex-col items-center justify-center gap-4 px-4 py-16 text-center"
            role="status"
          >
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
          <ul className="flex flex-col gap-4 bg-bruma/40 p-4">
            {filteredPayments.map((payment, index) => (
              <li key={payment.id}>
                <PaymentMobileCard
                  payment={payment}
                  index={index}
                  onCopied={handleCopied}
                  onCopyError={handleCopyError}
                  {...actionHandlers}
                />
              </li>
            ))}
          </ul>
        ) : (
          <div className={tableScrollBodyClass}>
            <table className="w-full whitespace-nowrap text-sm" role="grid">
              <thead className={tableHeadClass}>
                <tr className="border-b border-bruma">
                  <th
                    className={`${tableHeadCellClass} w-12 px-2 py-4 text-center font-semibold text-tinta tablet:px-4 tablet:py-4.5`}
                    scope="col"
                  >
                    #
                  </th>
                  <th
                    className={`${tableHeadCellClass} px-3 py-4 text-left font-semibold text-tinta desktop:px-5 tablet:py-4.5`}
                    scope="col"
                  >
                    <span className="flex items-center gap-4">
                      <span className="inline-flex items-center gap-1">
                        <span>Servicio</span>
                        <TableHeaderFilter
                          {...buildHeaderFilterProps(columnFilters, "service", "Servicio")}
                        />
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span>Cliente</span>
                        <TableHeaderFilter
                          {...buildHeaderFilterProps(columnFilters, "client", "Cliente")}
                        />
                      </span>
                    </span>
                  </th>
                  <FilterableTableHead
                    label="Canal"
                    className={`${tableHeadCellClass} px-3 py-4 text-left font-semibold text-tinta desktop:px-5 tablet:py-4.5`}
                    filter={buildHeaderFilterProps(columnFilters, "channel", "Canal")}
                  />
                  <FilterableTableHead
                    label="Monto"
                    align="center"
                    className={`${tableHeadCellClass} px-3 py-4 text-center font-semibold text-tinta desktop:px-5 tablet:py-4.5`}
                    filter={buildHeaderFilterProps(columnFilters, "amount", "Monto")}
                  />
                  <FilterableTableHead
                    label="Comisión"
                    align="center"
                    className={`${tableHeadCellClass} px-3 py-4 text-center font-semibold text-tinta desktop:px-5 tablet:py-4.5`}
                    filter={buildHeaderFilterProps(columnFilters, "commission", "Comisión")}
                  />
                  <FilterableTableHead
                    label="Estado"
                    align="center"
                    className={`${tableHeadCellClass} px-3 py-4 text-center font-semibold text-tinta desktop:px-5 tablet:py-4.5`}
                    filter={buildHeaderFilterProps(columnFilters, "status", "Estado")}
                  />
                  <FilterableTableHead
                    label="Fecha / Hora"
                    align="center"
                    className={`${tableHeadCellClass} px-3 py-4 text-center font-semibold text-tinta desktop:px-5 tablet:py-4.5`}
                    filter={buildHeaderFilterProps(columnFilters, "date", "Fecha")}
                  />
                  <th
                    className={`${tableHeadCellClass} px-3 py-4 text-center font-semibold text-tinta desktop:px-5 tablet:py-4.5`}
                    scope="col"
                  >
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredPayments.map((payment, index) => (
                  <tr
                    key={payment.id}
                    className="border-b border-bruma last:border-0 transition-colors hover:bg-bruma/40"
                  >
                    <td
                      className="w-12 px-2 py-4 text-center tabular-nums text-marea tablet:px-4 tablet:py-4.5"
                      aria-label={`Fila ${index + 1}`}
                    >
                      {index + 1}
                    </td>
                    <td className="min-w-0 px-3 py-4 text-left desktop:px-5 tablet:py-4.5">
                      <ServicioCell
                        payment={payment}
                        onCopied={handleCopied}
                        onCopyError={handleCopyError}
                      />
                    </td>
                    <td className="min-w-0 px-3 py-4 text-left text-tinta desktop:px-5 tablet:py-4.5">
                      {getPaymentChannelDisplay(payment)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-4 text-center font-medium tabular-nums text-tinta desktop:px-5 tablet:py-4.5">
                      {formatAmount(payment.total_amount)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-4 text-center tabular-nums text-marea desktop:px-5 tablet:py-4.5">
                      {formatAmount(payment.commission)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-4 text-center desktop:px-5 tablet:py-4.5">
                      <StatusBadge status={payment.status} />
                    </td>
                    <td className="whitespace-nowrap px-3 py-4 text-center text-marea desktop:px-5 tablet:py-4.5">
                      {formatDateTimeEsSv(payment.created_at)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-4 text-center desktop:px-5 tablet:py-4.5">
                      <div className="flex w-full justify-center">
                        <PaymentActions
                          payment={payment}
                          {...actionHandlers}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {copyFeedback && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 right-4 z-40 rounded-xl border border-bruma bg-bruma px-4 py-3 text-sm text-tinta shadow-lg tablet:left-auto tablet:right-4 tablet:max-w-sm"
        >
          {copyFeedback}
        </div>
      )}

      {whatsAppFeedback && (
        <div
          role={whatsAppFeedback.type === "error" ? "alert" : "status"}
          aria-live="polite"
          className={`fixed bottom-4 left-4 right-4 z-40 rounded-xl px-4 py-3 text-sm shadow-lg tablet:left-auto tablet:right-4 tablet:max-w-sm ${
 whatsAppFeedback.type === "error"
 ? "bg-red-50 text-red-700 "
 : "border border-bruma bg-bruma text-tinta "
 }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span>{whatsAppFeedback.message}</span>
            <button
              type="button"
              onClick={() => setWhatsAppFeedback(null)}
              className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded p-1 hover:bg-black/5 lg:min-h-0 lg:min-w-0"
              aria-label="Cerrar"
            >
              <span aria-hidden>×</span>
            </button>
          </div>
        </div>
      )}

      {canShowEditModal ? (
        <PaymentEditView
          key={editTarget.id}
          payment={editTarget}
          receipt={editReceipt}
          service={editService}
          paymentMethods={initialPaymentMethods ?? []}
          paymentChannels={initialPaymentChannels ?? []}
          layout="modal"
          onClose={handleCloseEditPayment}
          onSaved={handleSavedEditPayment}
          changeClientReturnTo={changeClientReturnTo}
        />
      ) : null}

      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-dialog-title"
          aria-describedby="delete-dialog-desc"
        >
          <div className="max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-2xl border border-marea/20 bg-crema p-6 shadow-xl">
            <h2 id="delete-dialog-title" className="text-xl font-bold text-tinta">
              Eliminar pago
            </h2>
            <p id="delete-dialog-desc" className="mt-2 text-sm text-tinta lg:text-marea">
              ¿Eliminar el pago de{" "}
              <strong>{formatAmount(deleteTarget.total_amount)}</strong>? Esta acción no se
              puede deshacer.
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
                className="flex-1 rounded-xl border border-marea/20 bg-crema px-4 py-3 text-sm font-medium text-tinta hover:bg-crema disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                disabled={isDeleting}
                className="flex-1 rounded-xl bg-red-600 px-4 py-3 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
                aria-busy={isDeleting}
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
