import { createClient } from "@/lib/supabase/server";
import { requirePageView } from "@/lib/auth/page-access";
import { PaymentChannelsView } from "./payment-channels-view";

export const metadata = {
  title: "Canales de Pago",
};

export default async function PaymentChannelsPage() {
  await requirePageView("payment_channels");
  const supabase = await createClient();
  const { data: paymentChannels = [], error: paymentChannelsError } = await supabase
    .from("payment_channels")
    .select("id, type, last_four, bank_name, created_at")
    .order("created_at", { ascending: false });

  return (
    <PaymentChannelsView
      initialPaymentChannels={paymentChannelsError ? [] : paymentChannels}
      fetchError={paymentChannelsError?.message ?? null}
    />
  );
}
