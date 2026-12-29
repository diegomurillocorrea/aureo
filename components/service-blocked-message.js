import Link from "next/link";

export function ServiceBlockedMessage() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-16 text-center">
      <h1 className="mb-2 text-xl font-semibold text-tinta">
        Este servicio está bloqueado
      </h1>
      <p className="mb-6 text-sm text-tinta lg:text-marea">
        No está disponible para registrar pagos nuevos. Los pagos anteriores
        siguen en Pagos.
      </p>
      <Link
        href="/"
        className="inline-flex min-h-11 items-center justify-center rounded-xl bg-ambar px-5 text-sm font-medium text-tinta transition-colors hover:bg-ambar focus:outline-none focus:ring-2 focus:ring-marea/50 focus:ring-offset-2"
        aria-label="Volver al inicio"
      >
        Volver al inicio
      </Link>
    </div>
  );
}
