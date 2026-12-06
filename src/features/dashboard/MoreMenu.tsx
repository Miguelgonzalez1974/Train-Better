import type { ReactNode } from 'react';
import { ChevronRight, History, Scale, Trophy } from 'lucide-react';
import { Modal } from '../shell/Modal';

type Row = { id: string; icon: ReactNode; label: string; hint: string; onOpen: () => void };

/**
 * El botón «Más» de la cabecera abre esta ventana: lo que no es del día pero se busca a menudo (el historial, las marcas y el peso). Cada fila cierra la
 * ventana y abre la suya.
 */
export function MoreMenu({ onClose, onHistory, onMarks, onWeight }: { onClose: () => void; onHistory: () => void; onMarks: () => void; onWeight: () => void }) {
  const go = (fn: () => void) => () => {
    onClose();
    fn();
  };
  const rows: Row[] = [
    { id: 'historial', icon: <History size={18} aria-hidden="true" />, label: 'Historial', hint: 'Diario, constancia y volumen', onOpen: go(onHistory) },
    { id: 'marcas', icon: <Trophy size={18} aria-hidden="true" />, label: 'Mis marcas', hint: 'Tus mejores levantamientos', onOpen: go(onMarks) },
    { id: 'peso', icon: <Scale size={18} aria-hidden="true" />, label: 'Mi peso', hint: 'Cómo evoluciona', onOpen: go(onWeight) },
  ];
  return (
    <Modal open onClose={onClose} title="Más">
      <div className="flex flex-col gap-2" data-testid="more-menu">
        {rows.map((row) => (
          <button
            key={row.id}
            type="button"
            onClick={row.onOpen}
            data-testid={`more-${row.id}`}
            className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-white/[0.03] px-4 py-3 text-left transition-colors duration-200 hover:bg-white/[0.06]"
          >
            <span className="text-neutral-400">{row.icon}</span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-sm font-semibold text-white">{row.label}</span>
              <span className="text-[11px] text-neutral-500">{row.hint}</span>
            </span>
            <ChevronRight size={16} className="text-neutral-600" aria-hidden="true" />
          </button>
        ))}
      </div>
    </Modal>
  );
}
