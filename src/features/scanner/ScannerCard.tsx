import { ChevronRight, ScanLine } from 'lucide-react';

/** La tarjeta «Escáner» del Dashboard: solo el nombre; lo que mira de ti está dentro. */
export function ScannerCard({ onOpen }: { onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="scan-card force-dark flex w-full items-center gap-3 px-4 py-4 text-left" data-testid="scanner-open">
      <ScanLine size={20} strokeWidth={2.25} className="shrink-0 text-info" aria-hidden="true" />
      <span className="min-w-0 flex-1 text-[17px] font-bold text-white">Escáner</span>
      <ChevronRight size={18} className="shrink-0 text-neutral-300" aria-hidden="true" />
    </button>
  );
}
