"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, Copy, Eye, FileX, Pencil, Upload, X } from "lucide-react";
import { AureoIsotipo } from "@/components/aureo-isotipo";
import { ServiceLogoLink } from "@/components/service-logo-link";
import {
  dateInputToIsoWithCurrentTimeEsSv,
  toDateInputValueEsSv,
} from "@/lib/datetime";
import { resolveSafePaymentsReturnTo } from "@/lib/safe-payments-return-to";
import {
  updatePaymentAction,
  uploadPaymentProofAction,
  removePaymentProofAction,
  getPaymentProofUrlAction,
} from "../../payments/actions";
import {
  PAYMENT_STATUSES,
  STATUS_LABELS,
  normalizePaymentStatus,
} from "../../payments/constants";
import { usePermissions } from "../../permissions-provider";
import { useIsMobile } from "@/hooks/use-breakpoint";
import { formatPaymentChannelLabel } from "@/lib/payment-channel-label";

const inputClassName =
  "w-full rounded-xl border border-marea/20 bg-crema px-4 py-3 text-tinta placeholder-marea/60 transition-all duration-200 focus:border-marea focus:outline-none focus:ring-2 focus:ring-marea/20 disabled:opacity-50      ";

const ALLOWED_PROOF_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
];
const MAX_PROOF_BYTES = 5 * 1024 * 1024;

/**
 * Commission by total_amount (mirrors server computeCommission).
 * @param {number} totalAmount
 * @returns {number}
 */
function computeCommission(totalAmount) {
  const n = Number(totalAmount);
  if (Number.isNaN(n) || n < 0) return 0;
  if (n === 0) return 0;
  if (n === 0.5) return 0.25;
  if (n === 1) return 0.5;
  if (n < 50) return 1;
  return Math.floor(n / 50) + 1;
}

/**
 * @param {string} value
 * @returns {number}
 */
function parseCommissionValue(value) {
  if (value.trim() === "") return 0;
  const n = Number(value);
  return Number.isNaN(n) ? 0 : n;
}

/**
 * Always show commission with two decimal places.
 * @param {number | string} value
 * @returns {string}
 */
function formatCommissionDecimals(value) {
  const n = typeof value === "number" ? value : parseCommissionValue(String(value ?? ""));
  if (Number.isNaN(n) || n < 0) return "0.00";
  return n.toFixed(2);
}

function getServiceImageUrl(service) {
  if (!service?.image_bucket || !service?.image_path) return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return null;
  return `${base}/storage/v1/object/public/${service.image_bucket}/${service.image_path}`;
}

function getClientDisplayName(clients) {
  const client = Array.isArray(clients) ? clients[0] : clients;
  if (!client) return "Sin cliente";
  const fullName = [client.name, client.last_name]
    .filter(Boolean)
    .join(" ")
    .trim();
  return fullName || "Sin cliente";
}

function hasStoredProof(payment) {
  return Boolean(payment?.proof_bucket && payment?.proof_path);
}

function ServicePlaceholder({ className = "h-full w-full" }) {
  return (
    <div
      className={`flex items-center justify-center bg-bruma text-marea ${className}`}
      aria-hidden
    >
      <svg
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
        />
      </svg>
    </div>
  );
}

function CopyServiceNumberButton({ value }) {
  const [isCopied, setIsCopied] = useState(false);
  const label = isCopied ? "Número de servicio copiado" : "Copiar número de servicio";

  const handleClick = async () => {
    const text = (value ?? "").trim();
    if (!text) return;

    try {
      await navigator.clipboard.writeText(text);
      setIsCopied(true);
      window.setTimeout(() => setIsCopied(false), 1500);
    } catch {
      setIsCopied(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-marea transition-colors hover:bg-bruma hover:text-tinta focus:outline-none focus-visible:ring-2 focus-visible:ring-marea/50"
      aria-label={label}
      title={label}
    >
      {isCopied ? (
        <Check className="h-4 w-4 text-marea" aria-hidden />
      ) : (
        <Copy className="h-4 w-4" aria-hidden />
      )}
    </button>
  );
}

export function PaymentEditView({
  payment,
  receipt,
  service,
  paymentMethods,
  paymentChannels = [],
  layout = "page",
  onClose = null,
  onSaved = null,
  changeClientReturnTo = null,
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { can, isLoading: isPermissionsLoading } = usePermissions();
  const isMobile = useIsMobile();
  const isModal = layout === "modal";
  const amountId = useId();
  const commissionId = useId();
  const commissionSwitchId = useId();
  const methodId = useId();
  const channelId = useId();
  const proofId = useId();
  const dateId = useId();
  const statusId = useId();
  const titleId = useId();
  const proofInputRef = useRef(null);

  const canEdit = isPermissionsLoading || can("payments", "edit");
  const canManageProof =
    isPermissionsLoading || can("payments", "manage_proof");

  const initialCommission = Number(payment?.commission);
  const hasInitialCommission =
    payment?.commission != null &&
    !Number.isNaN(initialCommission) &&
    initialCommission > 0;

  const [amount, setAmount] = useState(() =>
    payment?.total_amount != null ? String(payment.total_amount) : ""
  );
  const [commission, setCommission] = useState(() =>
    formatCommissionDecimals(hasInitialCommission ? initialCommission : 0)
  );
  const [isCommissionEnabled, setIsCommissionEnabled] = useState(
    () => hasInitialCommission
  );
  const [isCommissionManual, setIsCommissionManual] = useState(
    () => hasInitialCommission
  );
  const [paymentMethodId, setPaymentMethodId] = useState(
    () => payment?.payment_method_id ?? ""
  );
  const [paymentChannelId, setPaymentChannelId] = useState(
    () => payment?.payment_channel_id ?? ""
  );
  const [createdAt, setCreatedAt] = useState(() =>
    toDateInputValueEsSv(payment?.created_at)
  );
  const [status, setStatus] = useState(() =>
    normalizePaymentStatus(payment?.status)
  );
  const [hasProof, setHasProof] = useState(() => hasStoredProof(payment));
  const [proofFile, setProofFile] = useState(null);
  const [formError, setFormError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isProofBusy, setIsProofBusy] = useState(false);
  const [proofPreviewUrl, setProofPreviewUrl] = useState(null);
  const [isProofPreviewOpen, setIsProofPreviewOpen] = useState(false);
  const [proofPreviewLoading, setProofPreviewLoading] = useState(false);

  const serviceName = service?.name?.trim() || "Servicio";
  const serviceLink =
    typeof service?.link === "string" ? service.link.trim() : "";
  const serviceId = service?.id ?? null;
  const serviceImageUrl = getServiceImageUrl(service);
  const clientLabel = getClientDisplayName(receipt?.clients);
  const accountNumber = (receipt?.account_receipt_number ?? "").trim();
  const changeClientHref = (() => {
    if (!serviceId || !payment?.id) return null;
    const base = `/${serviceId}?paymentId=${encodeURIComponent(payment.id)}`;
    if (!changeClientReturnTo) return base;
    return `${base}&returnTo=${encodeURIComponent(changeClientReturnTo)}`;
  })();

  const isBusy = isSubmitting || isSuccess || isProofBusy;
  const canInteract = canEdit && !isBusy;
  const canEditCommission = isCommissionEnabled && canInteract;
  const canDismissModal =
    isModal &&
    typeof onClose === "function" &&
    !isSubmitting &&
    !isProofBusy;

  useEffect(() => {
    if (!isModal || typeof onClose !== "function") return;

    const handleKeyDown = (event) => {
      if (event.key !== "Escape") return;
      if (isProofPreviewOpen) {
        setIsProofPreviewOpen(false);
        setProofPreviewUrl(null);
        setProofPreviewLoading(false);
        return;
      }
      if (isSubmitting || isProofBusy) return;
      onClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () =>
      window.removeEventListener("keydown", handleKeyDown);
  }, [isModal, isProofBusy, isProofPreviewOpen, isSubmitting, onClose]);

  const handleAmountChange = (event) => {
    const nextAmount = event.target.value;
    setAmount(nextAmount);
    setFormError(null);

    if (!isCommissionEnabled) {
      setCommission(formatCommissionDecimals(0));
      return;
    }

    if (nextAmount.trim() === "") {
      setCommission(formatCommissionDecimals(0));
      setIsCommissionManual(false);
      return;
    }

    const computed = computeCommission(Number(nextAmount));

    if (!isCommissionManual) {
      setCommission(formatCommissionDecimals(computed));
      return;
    }

    const current = parseCommissionValue(commission);
    if (computed > current) setCommission(formatCommissionDecimals(computed));
  };

  const handleCommissionChange = (event) => {
    setCommission(event.target.value);
    setIsCommissionManual(true);
    setFormError(null);
  };

  const handleCommissionBlur = () => {
    if (!isCommissionEnabled) {
      setCommission(formatCommissionDecimals(0));
      return;
    }
    setCommission(formatCommissionDecimals(commission));
  };

  const handleCommissionSwitchToggle = () => {
    if (!canInteract) return;

    const nextEnabled = !isCommissionEnabled;
    setIsCommissionEnabled(nextEnabled);
    setFormError(null);

    if (!nextEnabled) {
      setCommission(formatCommissionDecimals(0));
      setIsCommissionManual(false);
      return;
    }

    if (amount.trim() === "") {
      setCommission(formatCommissionDecimals(0));
      setIsCommissionManual(false);
      return;
    }

    setCommission(formatCommissionDecimals(computeCommission(Number(amount))));
    setIsCommissionManual(false);
  };

  const handleMethodChange = (event) => {
    setPaymentMethodId(event.target.value);
    setFormError(null);
  };

  const handleChannelChange = (event) => {
    setPaymentChannelId(event.target.value);
    setFormError(null);
  };

  const handleDateChange = (event) => {
    setCreatedAt(event.target.value);
    setFormError(null);
  };

  const handleStatusChange = (event) => {
    setStatus(normalizePaymentStatus(event.target.value));
    setFormError(null);
  };

  const handleProofChange = (event) => {
    const file = event.target.files?.[0] ?? null;
    setFormError(null);

    if (!file) {
      setProofFile(null);
      return;
    }

    if (!ALLOWED_PROOF_TYPES.includes(file.type)) {
      setProofFile(null);
      if (proofInputRef.current) proofInputRef.current.value = "";
      setFormError("Formato no válido. Usa JPG, PNG, GIF o WebP.");
      return;
    }

    if (file.size > MAX_PROOF_BYTES) {
      setProofFile(null);
      if (proofInputRef.current) proofInputRef.current.value = "";
      setFormError("La imagen no debe superar 5 MB.");
      return;
    }

    setProofFile(file);
  };

  const handleClearPendingProof = () => {
    setProofFile(null);
    if (proofInputRef.current) proofInputRef.current.value = "";
  };

  const handleViewProof = async () => {
    if (!payment?.id || !hasProof) return;
    setFormError(null);
    setIsProofPreviewOpen(true);
    setProofPreviewUrl(null);
    setProofPreviewLoading(true);

    const result = await getPaymentProofUrlAction(payment.id);
    setProofPreviewLoading(false);
    if (result.error) {
      setFormError(result.error);
      setIsProofPreviewOpen(false);
      return;
    }
    setProofPreviewUrl(result.url ?? null);
  };

  const handleCloseProofPreview = () => {
    setIsProofPreviewOpen(false);
    setProofPreviewUrl(null);
    setProofPreviewLoading(false);
  };

  const handleRemoveProof = async () => {
    if (!payment?.id || !hasProof || !canManageProof) return;
    setIsProofBusy(true);
    setFormError(null);
    const result = await removePaymentProofAction(payment.id);
    setIsProofBusy(false);
    if (result.error) {
      setFormError(result.error);
      return;
    }
    setHasProof(false);
    setProofFile(null);
    if (proofInputRef.current) proofInputRef.current.value = "";
    router.refresh();
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isBusy) return;

    if (!canEdit) {
      setFormError("No tienes permiso para editar pagos.");
      return;
    }

    const totalAmount = Number(amount);
    if (amount.trim() === "" || Number.isNaN(totalAmount) || totalAmount < 0) {
      setFormError("El monto debe ser cero o mayor.");
      return;
    }

    const parsedCommission =
      commission.trim() === "" ? NaN : Number(commission);
    if (
      isCommissionEnabled &&
      (Number.isNaN(parsedCommission) || parsedCommission < 0)
    ) {
      setFormError("La comisión debe ser cero o mayor.");
      return;
    }

    if (!paymentMethodId) {
      setFormError("El método de pago es requerido.");
      return;
    }

    if (proofFile && !canManageProof) {
      setFormError("No tienes permiso para subir comprobantes.");
      return;
    }

    setIsSubmitting(true);
    setFormError(null);

    const createdAtIso = dateInputToIsoWithCurrentTimeEsSv(createdAt);

    const updateResult = await updatePaymentAction(payment.id, {
      receipt_id: receipt.id,
      total_amount: totalAmount,
      payment_method_id: paymentMethodId,
      payment_channel_id: paymentChannelId || null,
      status,
      created_at: createdAtIso,
      add_commission: isCommissionEnabled,
      custom_commission: isCommissionEnabled ? parsedCommission : null,
    });

    if (updateResult.error) {
      setIsSubmitting(false);
      setFormError(updateResult.error);
      return;
    }

    if (proofFile) {
      const formData = new FormData();
      formData.append("proof", proofFile);
      const uploadResult = await uploadPaymentProofAction(
        payment.id,
        formData
      );
      if (uploadResult.error) {
        setIsSubmitting(false);
        setFormError(
          `Datos actualizados, pero el comprobante no se pudo subir: ${uploadResult.error}`
        );
        setIsSuccess(true);
        return;
      }
      setHasProof(true);
    }

    setIsSubmitting(false);
    setIsSuccess(true);

    if (typeof onSaved === "function") {
      onSaved();
      return;
    }

    router.push(resolveSafePaymentsReturnTo(searchParams.get("returnTo")));
    router.refresh();
  };

  const formFields = (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor={amountId}
                className="mb-1.5 block text-sm font-medium text-tinta"
              >
                Monto
              </label>
              <input
                id={amountId}
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={amount}
                onChange={handleAmountChange}
                placeholder="0.00"
                required
                disabled={!canInteract}
                className={inputClassName}
                aria-invalid={Boolean(formError)}
                aria-describedby={formError ? "payment-edit-error" : undefined}
              />
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor={commissionId}
                  className="block text-sm font-medium text-tinta"
                >
                  Comisión
                </label>
                <button
                  id={commissionSwitchId}
                  type="button"
                  role="switch"
                  aria-checked={isCommissionEnabled}
                  aria-label="Activar o desactivar comisión"
                  onClick={handleCommissionSwitchToggle}
                  disabled={!canInteract}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-marea/50 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${
 isCommissionEnabled
 ? "bg-ambar"
 : "bg-bruma "
 }`}
                >
                  <span
                    aria-hidden
                    className={`inline-block h-4 w-4 transform rounded-full bg-crema shadow transition-transform ${
 isCommissionEnabled ? "translate-x-6" : "translate-x-1"
 }`}
                  />
                </button>
              </div>
              <input
                id={commissionId}
                type="text"
                inputMode="decimal"
                value={commission}
                onChange={handleCommissionChange}
                onBlur={handleCommissionBlur}
                placeholder="0.00"
                disabled={!canEditCommission}
                className={inputClassName}
                aria-label="Comisión"
                aria-describedby={commissionSwitchId}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label
                htmlFor={methodId}
                className="mb-1.5 block text-sm font-medium text-tinta"
              >
                Método de pago
              </label>
              <select
                id={methodId}
                value={paymentMethodId}
                onChange={handleMethodChange}
                required
                disabled={!canInteract}
                className={inputClassName}
                aria-label="Método de pago"
              >
                <option value="" disabled>
                  Selecciona un método
                </option>
                {(paymentMethods ?? []).map((method) => (
                  <option key={method.id} value={method.id}>
                    {method.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor={channelId}
                className="mb-1.5 block text-sm font-medium text-tinta"
              >
                Canal de pago
              </label>
              <select
                id={channelId}
                value={paymentChannelId}
                onChange={handleChannelChange}
                disabled={!canInteract}
                className={inputClassName}
                aria-label="Canal de pago"
              >
                <option value="">Sin canal</option>
                {(paymentChannels ?? []).map((channel) => (
                  <option key={channel.id} value={channel.id}>
                    {formatPaymentChannelLabel(channel)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor={proofId}
                className="mb-1.5 block text-sm font-medium text-tinta"
              >
                Comprobante
              </label>
              {canManageProof ? (
                <div className="space-y-2">
                  <input
                    ref={proofInputRef}
                    id={proofId}
                    type="file"
                    accept="image/jpeg,image/png,image/gif,image/webp"
                    onChange={handleProofChange}
                    disabled={!canInteract}
                    className="sr-only"
                    aria-label="Adjuntar comprobante"
                  />
                  {proofFile ? (
                    <div
                      className={`${inputClassName} flex items-center gap-2 py-2.5`}
                    >
                      <span className="min-w-0 flex-1 truncate text-sm">
                        {proofFile.name}
                      </span>
                      <button
                        type="button"
                        onClick={handleClearPendingProof}
                        disabled={isBusy}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-marea transition-colors hover:bg-bruma hover:text-tinta focus:outline-none focus:ring-2 focus:ring-marea/50"
                        aria-label="Quitar archivo seleccionado"
                      >
                        <svg
                          className="h-4 w-4"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                          aria-hidden
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M6 18L18 6M6 6l12 12"
                          />
                        </svg>
                      </button>
                    </div>
                  ) : (
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => proofInputRef.current?.click()}
                        disabled={!canInteract}
                        className={`${inputClassName} flex min-w-0 flex-1 items-center justify-center gap-2 text-sm font-medium text-tinta lg:text-marea hover:border-marea hover:text-tinta `}
                        aria-label="Adjuntar comprobante"
                      >
                        <Upload className="h-4 w-4 shrink-0" aria-hidden />
                        {hasProof ? "Reemplazar" : "Adjuntar"}
                      </button>
                      {hasProof ? (
                        <>
                          <button
                            type="button"
                            onClick={handleViewProof}
                            disabled={isBusy}
                            className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-bruma text-marea transition-colors hover:bg-bruma focus:outline-none focus:ring-2 focus:ring-marea/50"
                            aria-label="Ver comprobante"
                          >
                            <Eye className="h-4 w-4" aria-hidden />
                          </button>
                          <button
                            type="button"
                            onClick={handleRemoveProof}
                            disabled={isBusy}
                            className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-bruma text-red-600 transition-colors hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-marea/50"
                            aria-label="Eliminar comprobante"
                          >
                            <FileX className="h-4 w-4" aria-hidden />
                          </button>
                        </>
                      ) : null}
                    </div>
                  )}
                </div>
              ) : (
                <div
                  className={`${inputClassName} flex items-center justify-center text-sm text-tinta lg:text-marea `}
                  role="status"
                  aria-label="Sin permiso para gestionar comprobante"
                >
                  {hasProof ? "Comprobante adjunto" : "—"}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor={dateId}
                className="mb-1.5 block text-sm font-medium text-tinta"
              >
                Fecha de pago
              </label>
              <input
                id={dateId}
                type="date"
                value={createdAt}
                onChange={handleDateChange}
                disabled={!canInteract}
                className={inputClassName}
                aria-label="Fecha de pago"
              />
            </div>
            <div>
              <label
                htmlFor={statusId}
                className="mb-1.5 block text-sm font-medium text-tinta"
              >
                Estado
              </label>
              <select
                id={statusId}
                value={status}
                onChange={handleStatusChange}
                disabled={!canInteract}
                className={inputClassName}
                aria-label="Estado del pago"
              >
                {PAYMENT_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {STATUS_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {formError ? (
            <p
              id="payment-edit-error"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              role="alert"
            >
              {formError}
            </p>
          ) : null}
        </>
  );

  const proofPreview = isProofPreviewOpen ? (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Vista previa del comprobante"
        >
          <div className="relative flex max-h-[90vh] max-w-[90vw] flex-col items-center justify-center rounded-xl border border-marea/20 bg-crema p-6 shadow-xl">
            <button
              type="button"
              onClick={handleCloseProofPreview}
              className="absolute -right-2 -top-2 z-10 rounded-full bg-tinta p-2 text-white shadow-lg hover:bg-tinta focus:outline-none focus:ring-2 focus:ring-marea"
              aria-label="Cerrar"
            >
              <svg
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
            {proofPreviewLoading ? (
              <p
                className="py-8 text-sm text-tinta lg:text-marea"
                aria-live="polite"
              >
                Cargando imagen…
              </p>
            ) : null}
            {proofPreviewUrl && !proofPreviewLoading ? (
              <img
                src={proofPreviewUrl}
                alt="Comprobante de pago"
                className="max-h-[85vh] max-w-full rounded-lg border border-bruma object-contain"
              />
            ) : null}
          </div>
          <button
            type="button"
            onClick={handleCloseProofPreview}
            className="absolute inset-0 -z-10"
            aria-label="Cerrar overlay"
          />
        </div>
  ) : null;

  if (isModal) {
    return (
      <>
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm tablet:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          <button
            type="button"
            className="absolute inset-0 cursor-default"
            aria-label="Cerrar edición de pago"
            disabled={!canDismissModal}
            onClick={() => {
              if (!canDismissModal) return;
              onClose();
            }}
          />
          <div className="relative z-10 flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-marea/20 bg-crema shadow-xl max-h-[90dvh] p-6 tablet:p-8">
            <div className="flex shrink-0 items-start justify-between gap-3">
              <div className="min-w-0">
                <h2
                  id={titleId}
                  className="text-xl font-bold text-tinta"
                >
                  Editar pago
                </h2>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-base text-tinta sm:text-lg">
                  <span className="font-semibold text-tinta">
                    {clientLabel}
                  </span>
                  {accountNumber ? (
                    <>
                      <span aria-hidden className="text-marea">
                        ·
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-medium text-tinta">
                        <span>{accountNumber}</span>
                        <CopyServiceNumberButton value={accountNumber} />
                      </span>
                    </>
                  ) : null}
                  {serviceName ? (
                    <>
                      <span aria-hidden className="text-marea">
                        ·
                      </span>
                      <span className="font-medium text-tinta">
                        {serviceName}
                      </span>
                    </>
                  ) : null}
                  {changeClientHref ? (
                    <Link
                      href={changeClientHref}
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-marea transition-colors hover:bg-bruma focus:outline-none focus-visible:ring-2 focus-visible:ring-marea/50 lg:h-9 lg:w-9"
                      aria-label="Cambiar cliente de este pago"
                      title="Cambiar cliente"
                    >
                      <Pencil className="h-4 w-4" aria-hidden />
                    </Link>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!canDismissModal) return;
                  onClose();
                }}
                disabled={!canDismissModal}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-marea transition-colors hover:bg-bruma hover:text-tinta focus:outline-none focus-visible:ring-2 focus-visible:ring-marea/50 disabled:cursor-not-allowed disabled:opacity-50 lg:h-9 lg:w-9"
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>

            <div className="mt-6 min-h-0 flex-1 overflow-y-auto -mr-2 pr-2 tablet:mr-0 tablet:pr-0">
              <form
                onSubmit={handleSubmit}
                className="flex flex-col gap-4 pb-2"
                aria-label="Editar pago"
                noValidate
              >
                {formFields}
                <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      if (!canDismissModal) return;
                      onClose();
                    }}
                    disabled={!canDismissModal}
                    className="inline-flex h-12 items-center justify-center rounded-xl border border-bruma px-5 text-sm font-medium text-tinta transition-colors hover:bg-bruma focus:outline-none focus:ring-2 focus:ring-marea/50 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={!canInteract}
                    className="inline-flex h-12 min-w-[10rem] items-center justify-center rounded-xl bg-ambar px-6 text-sm font-semibold text-tinta transition-colors hover:bg-ambar focus:outline-none focus:ring-2 focus:ring-marea/50 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                    aria-busy={isSubmitting}
                  >
                    {isSubmitting ? "Actualizando…" : "Actualizar datos"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
        {proofPreview}
      </>
    );
  }

  return (
    <div className="relative flex w-full flex-1 flex-col px-1">
      <div className="flex flex-1 flex-col items-center justify-center py-16">
        <div
          className="mb-6 flex items-center justify-center gap-3 tablet:mb-8 tablet:gap-4"
          role="group"
          aria-label={`Aureo y ${serviceName}`}
        >
          <div className="flex h-[7.5rem] w-[7.5rem] shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-marea/20 bg-crema p-2.5 shadow-sm tablet:h-36 tablet:w-36 tablet:p-3">
            <AureoIsotipo
              width={144}
              height={144}
              priority
              className="h-full w-full object-contain"
            />
          </div>
          <ServiceLogoLink href={serviceLink} serviceName={serviceName}>
            {serviceImageUrl ? (
              <img
                src={serviceImageUrl}
                alt={`Logo de ${serviceName}`}
                className="h-full w-full object-contain p-2"
              />
            ) : (
              <ServicePlaceholder className="h-full w-full" />
            )}
          </ServiceLogoLink>
        </div>

        <div
          className={`mb-6 flex w-full items-center justify-center gap-1.5 ${isMobile ? "flex-col" : "flex-row"}`}
        >
          <h2 className="text-center text-xl font-semibold tracking-tight text-tinta sm:text-2xl">
            {isMobile ? (
              <span className="flex flex-col items-center">
                <span>{clientLabel}</span>
                {accountNumber ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span>{accountNumber}</span>
                    <CopyServiceNumberButton value={accountNumber} />
                  </span>
                ) : null}
              </span>
            ) : (
              <span className="inline-flex items-center gap-x-1.5 whitespace-nowrap">
                <span>{clientLabel}</span>
                {accountNumber ? (
                  <>
                    <span aria-hidden>-</span>
                    <span>{accountNumber}</span>
                    <CopyServiceNumberButton value={accountNumber} />
                  </>
                ) : null}
              </span>
            )}
          </h2>
          {changeClientHref ? (
            <Link
              href={changeClientHref}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-marea transition-colors hover:bg-bruma focus:outline-none focus-visible:ring-2 focus-visible:ring-marea/50"
              aria-label="Cambiar cliente de este pago"
              title="Cambiar cliente"
            >
              <Pencil className="h-4 w-4" aria-hidden />
            </Link>
          ) : null}
        </div>

        <form
          onSubmit={handleSubmit}
          className="mx-auto w-full max-w-lg space-y-4"
          aria-label="Editar pago"
          noValidate
        >
          {formFields}
          <div className="flex justify-center pt-2">
            <button
              type="submit"
              disabled={!canInteract}
              className="inline-flex h-12 min-w-[10rem] items-center justify-center rounded-xl bg-ambar px-6 text-sm font-semibold text-tinta transition-colors hover:bg-ambar focus:outline-none focus:ring-2 focus:ring-marea/50 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              aria-busy={isSubmitting}
            >
              {isSubmitting ? "Actualizando…" : "Actualizar datos"}
            </button>
          </div>
        </form>
      </div>
      {proofPreview}
    </div>
  );
}

export function PaymentEditViewSkeleton() {
  return (
    <div
      className="relative mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center px-1 py-16"
      aria-busy="true"
      aria-live="polite"
    >
      <p className="sr-only">Cargando edición de pago…</p>
      <div className="mb-6 flex items-center justify-center gap-3 tablet:mb-8 tablet:gap-4">
        <div className="h-[7.5rem] w-[7.5rem] animate-pulse rounded-2xl bg-bruma tablet:h-36 tablet:w-36" />
        <div className="h-[7.5rem] w-[7.5rem] animate-pulse rounded-2xl bg-bruma tablet:h-36 tablet:w-36" />
      </div>
      <div className="mb-6 h-6 w-56 max-w-full animate-pulse rounded-lg bg-bruma" />
      <div className="grid w-full grid-cols-2 gap-3">
        <div className="h-12 animate-pulse rounded-xl bg-bruma" />
        <div className="h-12 animate-pulse rounded-xl bg-bruma" />
        <div className="h-12 animate-pulse rounded-xl bg-bruma" />
        <div className="h-12 animate-pulse rounded-xl bg-bruma" />
        <div className="h-12 animate-pulse rounded-xl bg-bruma" />
        <div className="h-12 animate-pulse rounded-xl bg-bruma" />
      </div>
      <div className="mt-6 h-12 w-44 animate-pulse rounded-xl bg-bruma" />
    </div>
  );
}
