export default function OfflinePage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-blue-950 px-6 text-center">
      <p className="text-5xl mb-6">📶</p>
      <h1 className="text-2xl font-bold text-white">Sin conexión</h1>
      <p className="mt-3 text-blue-200 max-w-xs">
        Parece que no tienes internet ahora mismo. Vuelve a intentarlo cuando recuperes la conexión.
      </p>
      <p className="mt-8 text-sm text-blue-400 font-semibold">Centro Cristiano Mieles</p>
    </div>
  );
}
