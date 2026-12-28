import { getMovementById } from '../data/movements';
import type { SessionBlockResult } from '../data/athlete/types';

/** La barra sola: por debajo de esto, más la mitad, no hay nada que aproximar. */
const BAR_KG = 20;
const MIN_WORK_KG = 30;
const STEPS: [number, number][] = [
  [0.5, 5],
  [0.7, 3],
  [0.85, 2],
];

/** «barra × 10 · 45 kg × 5 · 62,5 kg × 3»: los escalones hasta el peso de trabajo. */
export function rampToWork(kg: number): string | undefined {
  if (kg < MIN_WORK_KG) return undefined;
  const steps = STEPS.map(([part, reps]) => ({ kg: Math.round((kg * part) / 2.5) * 2.5, reps })).filter((s, i, all) => s.kg > BAR_KG && s.kg < kg && all.findIndex((o) => o.kg === s.kg) === i);
  return ['barra × 10', ...steps.map((s) => `${String(s.kg).replace('.', ',')} kg × ${s.reps}`)].join(' · ');
}

/**
 * Los levantamientos de fuerza de la tarjeta, con la aproximación del principal (la primera entrada de trabajo) si el plan no la trae y es con
 * barra. Se calcula al enseñarla, así sigue al peso aunque lo cambies.
 */
export function withApproach(entries: SessionBlockResult[]): SessionBlockResult[] {
  const at = entries.findIndex((e) => !e.subgroup);
  const main = entries[at];
  if (!main || main.approach || !main.loadKg || !getMovementById(main.movementId)?.equipment.includes('barbell')) return entries;
  const approach = rampToWork(main.loadKg);
  return approach ? entries.map((e, i) => (i === at ? { ...e, approach } : e)) : entries;
}
