export const PAYMENT_CHANNEL_TYPE_CARD = "card";
export const PAYMENT_CHANNEL_TYPE_MOBILE_BANKING = "mobile_banking";

export const PAYMENT_CHANNEL_TYPE_LABELS = {
  [PAYMENT_CHANNEL_TYPE_CARD]: "Tarjeta",
  [PAYMENT_CHANNEL_TYPE_MOBILE_BANKING]: "Banca Móvil",
};

/**
 * @param {{ type?: string | null } | null | undefined} channel
 * @returns {string}
 */
export function getPaymentChannelTypeLabel(channel) {
  const type = channel?.type ?? "";
  return PAYMENT_CHANNEL_TYPE_LABELS[type] ?? "";
}

/**
 * Visible detail for a channel row (digits or bank name).
 * @param {{ type?: string | null; last_four?: string | null; bank_name?: string | null } | null | undefined} channel
 * @returns {string}
 */
export function getPaymentChannelDetail(channel) {
  if (!channel) return "";
  if (channel.type === PAYMENT_CHANNEL_TYPE_CARD) {
    const lastFour = (channel.last_four ?? "").trim();
    return lastFour ? `•••• ${lastFour}` : "";
  }
  if (channel.type === PAYMENT_CHANNEL_TYPE_MOBILE_BANKING) {
    return (channel.bank_name ?? "").trim();
  }
  return "";
}

/**
 * @param {{ type?: string | null; last_four?: string | null; bank_name?: string | null } | null | undefined} channel
 * @param {{ emptyLabel?: string }} [options]
 * @returns {string}
 */
export function formatPaymentChannelLabel(channel, options = {}) {
  const { emptyLabel = "Sin canal" } = options;
  if (!channel) return emptyLabel;

  if (channel.type === PAYMENT_CHANNEL_TYPE_CARD) {
    const lastFour = (channel.last_four ?? "").trim();
    return lastFour ? `Tarjeta •••• ${lastFour}` : emptyLabel;
  }

  if (channel.type === PAYMENT_CHANNEL_TYPE_MOBILE_BANKING) {
    const bankName = (channel.bank_name ?? "").trim();
    return bankName ? `Banca Móvil · ${bankName}` : emptyLabel;
  }

  return emptyLabel;
}

/**
 * Nested PostgREST joins may be an object or a one-item array.
 * @param {unknown} value
 * @returns {{ id?: string; type?: string; last_four?: string | null; bank_name?: string | null } | null}
 */
export function normalizePaymentChannelRef(value) {
  if (!value) return null;
  if (Array.isArray(value)) return value[0] ?? null;
  if (typeof value === "object") return value;
  return null;
}
