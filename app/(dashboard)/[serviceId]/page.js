import { Suspense } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isServiceBlocked } from "@/lib/services/is-service-blocked";
import { ServiceBlockedMessage } from "@/components/service-blocked-message";
import { HomeSearchView, HomeSearchViewSkeleton } from "../home-view";

export async function generateMetadata({ params }) {
  const { serviceId } = await params;
  const supabase = await createClient();
  const { data: service } = await supabase
    .from("services")
    .select("name")
    .eq("id", serviceId)
    .maybeSingle();

  const name = service?.name?.trim();
  return {
    title: name ? `${name} · Búsqueda` : "Búsqueda",
  };
}

/**
 * @param {import("@supabase/supabase-js").SupabaseClient} supabase
 * @param {string} serviceId
 * @param {string} paymentId
 * @returns {Promise<boolean>}
 */
async function paymentBelongsToService(supabase, serviceId, paymentId) {
  const { data: payment, error } = await supabase
    .from("payments")
    .select("id, receipts(service_id)")
    .eq("id", paymentId)
    .maybeSingle();

  if (error || !payment) return false;

  const receiptRaw = payment.receipts;
  const receipt = Array.isArray(receiptRaw) ? receiptRaw[0] : receiptRaw;
  return receipt?.service_id === serviceId;
}

async function ServiceSearchPageContent({ serviceId, paymentId }) {
  const supabase = await createClient();
  const { data: service, error } = await supabase
    .from("services")
    .select("id, name, link, image_bucket, image_path, is_blocked")
    .eq("id", serviceId)
    .maybeSingle();

  if (error || !service) notFound();

  if (isServiceBlocked(service)) {
    const canChangeClient =
      Boolean(paymentId) &&
      (await paymentBelongsToService(supabase, serviceId, paymentId));
    if (!canChangeClient) {
      return <ServiceBlockedMessage />;
    }
  }

  return <HomeSearchView service={service} />;
}

export default async function ServiceSearchPage({ params, searchParams }) {
  const { serviceId } = await params;
  const resolvedSearchParams = await searchParams;
  const paymentId = (resolvedSearchParams?.paymentId ?? "").toString().trim();

  return (
    <Suspense fallback={<HomeSearchViewSkeleton />}>
      <ServiceSearchPageContent
        serviceId={serviceId}
        paymentId={paymentId}
      />
    </Suspense>
  );
}
