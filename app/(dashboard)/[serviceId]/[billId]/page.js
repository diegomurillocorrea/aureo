import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requirePageView } from "@/lib/auth/page-access";
import { requirePermission } from "@/lib/auth/permissions";
import { isServiceBlocked } from "@/lib/services/is-service-blocked";
import { ServiceBlockedMessage } from "@/components/service-blocked-message";
import {
  PaymentRegisterView,
  PaymentRegisterViewSkeleton,
} from "./payment-register-view";
import {
  PaymentEditView,
  PaymentEditViewSkeleton,
} from "./payment-edit-view";

export async function generateMetadata({ params, searchParams }) {
  const { serviceId, billId } = await params;
  const resolvedSearchParams = await searchParams;
  const paymentId = (resolvedSearchParams?.paymentId ?? "").trim();
  const decodedBillId = decodeURIComponent(billId ?? "").trim();
  const supabase = await createClient();

  const { data: service } = await supabase
    .from("services")
    .select("name")
    .eq("id", serviceId)
    .maybeSingle();

  const serviceName = service?.name?.trim();
  const titleParts = [
    paymentId ? "Editar pago" : "Registrar pago",
    decodedBillId || null,
    serviceName || null,
  ].filter(Boolean);

  return {
    title: titleParts.join(" · "),
  };
}

function PaymentNotFoundMessage({ title, description, href, linkLabel }) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-16 text-center">
      <h1 className="mb-2 text-xl font-semibold text-tinta ">
        {title}
      </h1>
      <p className="mb-6 text-sm text-tinta lg:text-marea ">
        {description}
      </p>
      <Link
        href={href}
        className="inline-flex min-h-11 items-center justify-center rounded-full bg-ambar px-5 text-sm font-medium text-tinta transition-colors hover:bg-ambar/90 focus:outline-none focus:ring-2 focus:ring-marea/50 focus:ring-offset-2 focus:ring-offset-crema"
        aria-label={linkLabel}
      >
        {linkLabel}
      </Link>
    </div>
  );
}

async function PaymentEditPageContent({ serviceId, billId, paymentId }) {
  const auth = await requirePermission("payments", "edit");
  if (auth.error) {
    return (
      <PaymentNotFoundMessage
        title="No autorizado"
        description="No tienes permiso para editar pagos."
        href="/payments"
        linkLabel="Volver a pagos"
      />
    );
  }

  const decodedBillId = decodeURIComponent(billId ?? "").trim();
  if (!decodedBillId || !paymentId) notFound();

  const supabase = await createClient();

  const [paymentResult, methodsResult, channelsResult] = await Promise.all([
    supabase
      .from("payments")
      .select(
        "id, receipt_id, payment_method_id, payment_channel_id, total_amount, commission, status, proof_bucket, proof_path, created_at, receipts(id, account_receipt_number, service_id, clients(name, last_name), services(id, name, link, image_bucket, image_path))"
      )
      .eq("id", paymentId)
      .maybeSingle(),
    supabase
      .from("payment_methods")
      .select("id, name")
      .order("name", { ascending: true }),
    supabase
      .from("payment_channels")
      .select("id, type, last_four, bank_name")
      .order("created_at", { ascending: false }),
  ]);

  if (paymentResult.error || !paymentResult.data) {
    return (
      <PaymentNotFoundMessage
        title="Pago no encontrado"
        description="No existe el pago que intentas editar."
        href="/payments"
        linkLabel="Volver a pagos"
      />
    );
  }

  const payment = paymentResult.data;
  const receiptRaw = payment.receipts;
  const receipt = Array.isArray(receiptRaw) ? receiptRaw[0] : receiptRaw;

  if (!receipt) {
    return (
      <PaymentNotFoundMessage
        title="Recibo no encontrado"
        description="El pago no tiene un recibo asociado válido."
        href="/payments"
        linkLabel="Volver a pagos"
      />
    );
  }

  const accountMatches =
    (receipt.account_receipt_number ?? "").trim() === decodedBillId;
  const serviceMatches = receipt.service_id === serviceId;

  if (!accountMatches || !serviceMatches) {
    return (
      <PaymentNotFoundMessage
        title="Pago no encontrado"
        description="Este pago no corresponde a la cuenta o servicio indicados."
        href="/payments"
        linkLabel="Volver a pagos"
      />
    );
  }

  const joinedService = Array.isArray(receipt.services)
    ? receipt.services[0]
    : receipt.services;

  if (!joinedService) {
    return (
      <PaymentNotFoundMessage
        title="Servicio no encontrado"
        description="No se pudo cargar el servicio de este pago."
        href="/payments"
        linkLabel="Volver a pagos"
      />
    );
  }

  return (
    <PaymentEditView
      payment={payment}
      receipt={receipt}
      service={joinedService}
      paymentMethods={methodsResult.error ? [] : methodsResult.data ?? []}
      paymentChannels={channelsResult.error ? [] : channelsResult.data ?? []}
    />
  );
}

async function PaymentRegisterPageContent({ serviceId, billId }) {
  await requirePageView("payments");

  const decodedBillId = decodeURIComponent(billId ?? "").trim();
  if (!decodedBillId) notFound();

  const supabase = await createClient();

  const [serviceResult, receiptResult, methodsResult, channelsResult] = await Promise.all([
    supabase
      .from("services")
      .select("id, name, link, image_bucket, image_path, is_blocked")
      .eq("id", serviceId)
      .maybeSingle(),
    supabase
      .from("receipts")
      .select(
        "id, account_receipt_number, service_id, clients(name, last_name), services(id, name, link, image_bucket, image_path, is_blocked)"
      )
      .eq("service_id", serviceId)
      .eq("account_receipt_number", decodedBillId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("payment_methods")
      .select("id, name")
      .order("name", { ascending: true }),
    supabase
      .from("payment_channels")
      .select("id, type, last_four, bank_name")
      .order("created_at", { ascending: false }),
  ]);

  if (serviceResult.error || !serviceResult.data) notFound();

  if (isServiceBlocked(serviceResult.data)) {
    return <ServiceBlockedMessage />;
  }

  if (receiptResult.error || !receiptResult.data) {
    return (
      <PaymentNotFoundMessage
        title="Cuenta no encontrada"
        description={
          <>
            No existe la cuenta{" "}
            <span className="font-medium text-tinta ">
              {decodedBillId}
            </span>{" "}
            para este servicio.
          </>
        }
        href={`/${serviceId}`}
        linkLabel="Volver a buscar"
      />
    );
  }

  const receipt = receiptResult.data;
  const joinedService = Array.isArray(receipt.services)
    ? receipt.services[0]
    : receipt.services;
  const service = joinedService ?? serviceResult.data;

  return (
    <PaymentRegisterView
      receipt={receipt}
      service={service}
      paymentMethods={methodsResult.error ? [] : methodsResult.data ?? []}
      paymentChannels={channelsResult.error ? [] : channelsResult.data ?? []}
    />
  );
}

async function PaymentBillPageContent({ serviceId, billId, paymentId }) {
  if (paymentId) {
    return (
      <PaymentEditPageContent
        serviceId={serviceId}
        billId={billId}
        paymentId={paymentId}
      />
    );
  }

  return (
    <PaymentRegisterPageContent serviceId={serviceId} billId={billId} />
  );
}

export default async function PaymentBillPage({ params, searchParams }) {
  const { serviceId, billId } = await params;
  const resolvedSearchParams = await searchParams;
  const paymentId = (resolvedSearchParams?.paymentId ?? "").toString().trim();

  return (
    <Suspense
      fallback={
        paymentId ? (
          <PaymentEditViewSkeleton />
        ) : (
          <PaymentRegisterViewSkeleton />
        )
      }
    >
      <PaymentBillPageContent
        serviceId={serviceId}
        billId={billId}
        paymentId={paymentId || null}
      />
    </Suspense>
  );
}
