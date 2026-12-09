import { Dumbbell } from 'lucide-react';
import type { Block } from '../../data/movements/types';
import type { SessionBlockResult } from '../../data/athlete/types';
import { benchmarkWorkouts, getMovementById } from '../../data/movements';
import { loadUnitLabel } from '../../data/movements/loadUnits';
import { animationFor } from '../../engine/movementAnimations';
import { fmtKgValue } from '../../lib/format';
import { MovementFigure } from './MovementFigure';

/** Cuántos movimientos caben en la tira antes de resumir el resto en «+N». */
const MAX_ITEMS = 5;

interface StripItem {
  id: string;
  name: string;
  /** Lo que toca de ese movimiento: «4 × 9 · 35 kg» (en el WOD, solo la carga si la lleva). */
  detail: string;
}

const nameOf = (id: string): string => getMovementById(id)?.name ?? id;

function liftDetail(e: SessionBlockResult, block: Block): string {
  const sr = e.sets && e.reps ? `${e.sets} × ${e.reps}` : e.sets ? `${e.sets} series` : (e.reps ?? '');
  const kg = e.loadKg ? `${fmtKgValue(e.loadKg)} ${e.complex ? 'kg' : loadUnitLabel(e.movementId, block)}` : '';
  return [sr, kg].filter(Boolean).join(' · ');
}

/** Los movimientos de un bloque para la tira que se ve con el bloque plegado; vacío en los bloques que no se enseñan así (calentamiento, vuelta a la calma). */
export function stripItems(block: Block, results: SessionBlockResult[]): StripItem[] {
  if (block === 'warmup' || block === 'cooldown') return [];
  if (block === 'wod') {
    const seen = new Set<string>();
    const out: StripItem[] = [];
    for (const e of results) {
      const bench = e.movementId.startsWith('benchmark:') ? benchmarkWorkouts.find((w) => w.id === e.movementId.replace('benchmark:', '')) : undefined;
      const ids = bench ? bench.movements.map((id) => e.benchmarkSwaps?.[id] ?? id) : [e.movementId];
      for (const id of ids) {
        if (seen.has(id)) continue;
        seen.add(id);
        out.push({ id, name: nameOf(id), detail: !bench && e.loadKg ? `${fmtKgValue(e.loadKg)} kg` : '' });
      }
    }
    return out;
  }
  // En oly, sin el calentamiento de barra ni el primer técnico del complejo (como en el resumen del bloque).
  const work = block === 'oly' ? results.filter((e) => !e.subgroup && e.reps !== '2-3') : results;
  const list = (work.length > 0 ? work : results).map((e) => ({ id: e.movementId, name: e.complex?.name ?? nameOf(e.movementId), detail: liftDetail(e, block) }));
  // Con un solo levantamiento, el resumen del bloque ya dice su nombre, series y carga: la tira solo repetiría lo mismo.
  return (block === 'strength' || block === 'oly') && list.length === 1 ? [] : list;
}

/**
 * La tira de movimientos de un bloque plegado: la miniatura de cada movimiento con su nombre y lo que toca debajo («4 × 9 · 35 kg»).
 * Las miniaturas van quietas (solo se mueven al abrir el bloque, junto a cada movimiento); un movimiento sin muñeco lleva una mancuerna.
 */
export function BlockStrip({ block, results }: { block: Block; results: SessionBlockResult[] }) {
  const items = stripItems(block, results);
  if (items.length === 0) return null;
  const shown = items.slice(0, MAX_ITEMS);
  const more = items.length - shown.length;
  return (
    <div className="-mr-1 flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none]" data-testid="block-strip">
      {shown.map((it, i) => (
        <div key={`${it.id}-${i}`} className="w-[4.75rem] shrink-0">
          <div className="flex h-[3.25rem] items-center justify-center overflow-hidden rounded-lg bg-white/[0.05]">
            {animationFor(it.id) ? <MovementFigure movementId={it.id} stroke={12} playing={false} className="h-full w-full" /> : <Dumbbell size={20} strokeWidth={2} className="text-neutral-500" aria-hidden />}
          </div>
          <p className="mt-1 truncate text-[11px] font-bold leading-tight text-white">{it.name}</p>
          {it.detail && <p className="num truncate text-[11px] leading-tight text-neutral-400">{it.detail}</p>}
        </div>
      ))}
      {more > 0 && <div className="flex w-8 shrink-0 items-center justify-center text-[11px] font-bold text-neutral-500">+{more}</div>}
    </div>
  );
}
