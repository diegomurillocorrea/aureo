"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/permissions";
import {
  PAYMENT_CHANNEL_TYPE_CARD,
  PAYMENT_CHANNEL_TYPE_MOBILE_BANKING,
} from "@/lib/payment-channel-label";

/**
 * @typedef {Object} PaymentChannelFormData
 * @property {string} type
 * @property {string} [last_four]
 * @property {string} [bank_name]
 */

/**
 * @param {PaymentChannelFormData} formData
 * @returns {{ error: string | null; payload?: { type: string; last_four: string | null; bank_name: string | null } }}
 */
function parsePaymentChannelForm(formData) {
  const type = formData.type?.trim();

  if (type === PAYMENT_CHANNEL_TYPE_CARD) {
    const lastFour = (formData.last_four ?? "").trim();
    if (!/^[0-9]{4}$/.test(lastFour)) {
      return { error: "Los últimos 4 dígitos de la tarjeta son requeridos." };
    }
    return {
      error: null,
      payload: { type, last_four: lastFour, bank_name: null },
    };
  }

  if (type === PAYMENT_CHANNEL_TYPE_MOBILE_BANKING) {
    const bankName = (formData.bank_name ?? "").trim();
    if (!bankName) {
      return { error: "El nombre de la banca es requerido." };
    }
    if (bankName.length > 25) {
      return { error: "El nombre de la banca no puede superar 25 caracteres." };
    }
    return {
      error: null,
      payload: { type, last_four: null, bank_name: bankName },
    };
  }

  return { error: "El tipo de canal de pago es requerido." };
}

/**
 * @param {string | undefined} code
 * @param {string} type
 * @returns {string | null}
 */
function uniqueViolationMessage(code, type) {
  if (code !== "23505") return null;
  if (type === PAYMENT_CHANNEL_TYPE_CARD) {
    return "Ya existe un canal de tarjeta con esos últimos 4 dígitos.";
  }
  return "Ya existe un canal con esa banca.";
}

function revalidatePaymentChannelPaths() {
  revalidatePath("/payment-channels");
  revalidatePath("/payments");
}

/**
 * @param {PaymentChannelFormData} formData
 * @returns {Promise<{ error: string | null; data?: { id: string } }>}
 */
export async function createPaymentChannelAction(formData) {
  const auth = await requirePermission("payment_channels", "create");
  if (auth.error) return { error: auth.error };

  const parsed = parsePaymentChannelForm(formData);
  if (parsed.error || !parsed.payload) {
    return { error: parsed.error ?? "Datos inválidos." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payment_channels")
    .insert(parsed.payload)
    .select("id")
    .single();

  if (error) {
    return {
      error: uniqueViolationMessage(error.code, parsed.payload.type) ?? error.message,
    };
  }

  revalidatePaymentChannelPaths();
  return { data: { id: data.id } };
}

/**
 * @param {string} id
 * @param {PaymentChannelFormData} formData
 * @returns {Promise<{ error: string | null }>}
 */
export async function updatePaymentChannelAction(id, formData) {
  const auth = await requirePermission("payment_channels", "edit");
  if (auth.error) return { error: auth.error };

  if (!id) {
    return { error: "El ID del canal de pago es requerido." };
  }

  const parsed = parsePaymentChannelForm(formData);
  if (parsed.error || !parsed.payload) {
    return { error: parsed.error ?? "Datos inválidos." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("payment_channels")
    .update(parsed.payload)
    .eq("id", id);

  if (error) {
    return {
      error: uniqueViolationMessage(error.code, parsed.payload.type) ?? error.message,
    };
  }

  revalidatePaymentChannelPaths();
  return { error: null };
}

/**
 * @param {string} id
 * @returns {Promise<{ error: string | null }>}
 */
export async function deletePaymentChannelAction(id) {
  const auth = await requirePermission("payment_channels", "delete");
  if (auth.error) return { error: auth.error };

  if (!id) {
    return { error: "El ID del canal de pago es requerido." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("payment_channels").delete().eq("id", id);

  if (error) {
    if (error.code === "23503") {
      return {
        error: "No se puede eliminar este canal porque hay pagos asociados.",
      };
    }
    return { error: error.message };
  }

  revalidatePaymentChannelPaths();
  return { error: null };
}
