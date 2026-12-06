import { ChevronRight, ScanLine } from 'lucide-react';

/**
 * La tarjeta «Escáner» del Dashboard: una tarjeta como las demás, con el icono en un cuadrito azul y debajo lo primero que ha visto la app en
 * ti (o, si aún no ve nada, qué mira). Los informes están dentro.
 */
export function ScannerCard({ onOpen, headline }: { onOpen: () => void; headline: string | null }) {
  return (
    <button type="button" onClick={onOpen} className="day-card flex w-full items-center gap-3 px-4 py-3.5 text-left" data-testid="scanner-open">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-info/15" aria-hidden="true">
        <ScanLine size={20} strokeWidth={2.25} className="text-info" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] font-bold leading-tight text-white">Escáner</span>
        <span className="mt-0.5 line-clamp-2 text-xs leading-snug text-neutral-400" data-testid="scanner-headline">
          {headline ?? 'WOD, movimientos, fuerza, recuperación y nivel'}
        </span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-neutral-500" aria-hidden="true" />
    </button>
  );
}
