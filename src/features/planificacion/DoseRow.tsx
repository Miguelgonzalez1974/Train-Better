import type { ReactNode } from 'react';
import { animationFor } from '../../engine/movementAnimations';
import { MovementFigureButton } from './MovementFigure';
import { doseLines } from './cardDose';

/** El rótulo de una parte de la tarjeta («Preparación», «Trabajo»). */
export function SectionLabel({ children }: { children: ReactNode }) {
  return <p className="pb-0.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-neutral-500">{children}</p>;
}

/** La cifra grande de la derecha («5 × 8»); una rampa con kilos, en varias líneas. */
export function DoseText({ text, strong = false }: { text: string; strong?: boolean }) {
  if (!text) return null;
  return (
    <>
      {doseLines(text).map((line, i) => (
        <span key={i} className={`num [overflow-wrap:anywhere] ${strong ? 'text-base font-extrabold leading-tight text-white' : 'text-sm font-semibold leading-snug text-neutral-300'}`}>
          {line}
        </span>
      ))}
    </>
  );
}

/** ¿Alguno de estos movimientos tiene muñeco? Si es así, todas las filas le guardan el hueco para que los nombres queden alineados. */
export const anyFigure = (movementIds: string[]): boolean => movementIds.some((id) => Boolean(animationFor(id)));

/**
 * La fila de una tarjeta: el movimiento a la izquierda y lo que toca a la derecha. Lo que va debajo a todo el ancho (rampa, descanso,
 * «cómo se hace»…) llega como hijos.
 */
export function DoseRow({
  movementId,
  name,
  figureSlot = false,
  marker,
  title,
  sub,
  dose,
  children,
}: {
  /** El movimiento del muñeco; sin él (un complejo), la fila no lo lleva. */
  movementId?: string;
  name: string;
  /** Guarda el hueco del muñeco aunque este movimiento no tenga. */
  figureSlot?: boolean;
  /** La letra de una superserie («A», «B»). */
  marker?: string;
  /** Clase del nombre: la del levantamiento de trabajo es mayor que la de un paso. */
  title?: string;
  sub?: ReactNode;
  dose?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="py-2.5" data-testid="dose-row">
      <div className="flex items-start gap-2.5">
        {marker && <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-[11px] font-bold text-neutral-300">{marker}</span>}
        {figureSlot && <div className="w-14 shrink-0">{movementId && <MovementFigureButton movementId={movementId} name={name} />}</div>}
        <div className="min-w-0 flex-1">
          <p className={`break-words ${title ?? 'text-sm font-semibold text-white'}`}>{name}</p>
          {sub}
        </div>
        {dose && <div className="flex max-w-[45%] shrink-0 flex-col items-end gap-0.5 text-right">{dose}</div>}
      </div>
      {children}
    </div>
  );
}
