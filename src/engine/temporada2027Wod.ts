/**
 * Servir el WOD escrito de la temporada: tus kilos, el objetivo y, si una molestia o unas agujetas tocan algún movimiento, se cambia solo
 * ese por otro parecido (la estructura del día no cambia).
 */

import { getMovementById } from '../data/movements';
import type { Movement, MovementPattern } from '../data/movements/types';
import type { SessionBlockResult } from '../data/athlete/types';
import { seasonWodText, type SeasonWod } from '../data/library/temporada2027Wods';
import { avoidsMovement } from './painFlags';
import { parsePublishedGoal } from './wodTargets';

/** Por qué se cambia cada movimiento, en orden de preferencia. */
const SWAPS: Record<string, string[]> = {
  run: ['row', 'air-bike'],
  row: ['air-bike', 'run'],
  'air-bike': ['row', 'run'],
  'double-under': ['air-bike', 'row'],
  'wall-ball': ['kettlebell-swing-russian', 'push-up', 'abmat-situp'],
  thruster: ['push-up', 'kettlebell-swing-russian', 'abmat-situp'],
  'dumbbell-thruster': ['push-up', 'kettlebell-swing-russian', 'abmat-situp'],
  'air-squat': ['abmat-situp', 'push-up'],
  'box-jump-over': ['kettlebell-swing-russian', 'abmat-situp'],
  burpee: ['hand-release-push-up', 'abmat-situp'],
  'lateral-burpee': ['hand-release-push-up', 'abmat-situp'],
  'bar-facing-burpee': ['hand-release-push-up', 'abmat-situp'],
  'burpee-box-jump-over': ['hand-release-push-up', 'abmat-situp'],
  'kettlebell-swing-russian': ['wall-ball', 'abmat-situp'],
  'kettlebell-swing-american': ['kettlebell-swing-russian', 'wall-ball', 'abmat-situp'],
  'dumbbell-snatch': ['kettlebell-swing-russian', 'abmat-situp'],
  'dumbbell-hang-clean': ['kettlebell-swing-russian', 'abmat-situp'],
  'toes-to-bar': ['abmat-situp', 'v-up'],
  'chest-to-bar-pull-up': ['ring-row', 'abmat-situp'],
  'push-up': ['abmat-situp'],
  'hand-release-push-up': ['abmat-situp'],
  'wall-walk': ['abmat-situp'],
  'farmers-carry': ['abmat-situp'],
};

/** Metros de carrera que equivalen a una unidad de cada máquina, para cambiar de una a otra. */
const METERS = { run: { m: 1 }, row: { m: 0.8, cal: 16 }, 'air-bike': { cal: 20 }, 'double-under': { rep: 5 } } as const;
const round = (n: number, step: number) => Math.max(step, Math.round(n / step) * step);

/** La cantidad equivalente al pasar de un movimiento a otro (400 m corriendo → 500 m de remo o 20 cal de bici). */
function convert(fromId: string, toId: string, qty: string): string {
  const from = METERS[fromId as keyof typeof METERS] as Record<string, number> | undefined;
  const to = METERS[toId as keyof typeof METERS] as Record<string, number> | undefined;
  if (!to) return qty.replace(/\s*(m|cal)$/, '');
  if (!from) return toId === 'air-bike' ? `${round(Number.parseFloat(qty) || 10, 1)} cal` : qty;
  const unit = qty.endsWith('cal') ? 'cal' : qty.endsWith(' m') ? 'm' : 'rep';
  if (unit === 'cal' && to.cal) return qty; // calorías de una máquina a otra, las mismas
  const metres = Number.parseFloat(qty) * (from[unit] ?? 1);
  if (toId === 'air-bike') return `${round(metres / 20, 1)} cal`;
  if (toId === 'row') return `${round(metres / 0.8, 50)} m`;
  return `${round(metres, 50)} m`;
}

/** Las líneas del WOD sin los movimientos que hoy no tocan; `null` si no queda ninguno. */
export function adaptLines(lines: [string, string][], avoided: Set<MovementPattern>): { lines: [string, string][]; swaps: [Movement, Movement][] } | null {
  const swaps: [Movement, Movement][] = [];
  const used = new Set(lines.map(([id]) => id));
  const out: [string, string][] = [];
  for (const [id, qty] of lines) {
    const original = getMovementById(id);
    if (!original) return null;
    if (!avoidsMovement(avoided, original)) {
      out.push([id, qty]);
      continue;
    }
    const pick = (SWAPS[id] ?? []).map((other) => getMovementById(other)).find((m) => m && !used.has(m.id) && !avoidsMovement(avoided, m));
    // Sin un sustituto que no esté ya en el WOD, esa línea se quita.
    if (!pick) continue;
    used.add(pick.id);
    swaps.push([original, pick]);
    out.push([pick.id, convert(id, pick.id, qty)]);
  }
  return out.length > 0 ? { lines: out, swaps } : null;
}

function paceFor(w: SeasonWod, easy: boolean): string {
  if (easy) return 'Suave, pudiendo hablar: es para recuperar, no para puntuar.';
  const minutes = Number(/^(\d+) min/.exec(w.header)?.[1] ?? /-(\d+) min/.exec(w.goal ?? '')?.[1] ?? 0);
  if (w.scoreType === 'reps') return `En el reloj, pestaña EMOM: ${minutes} rondas de 1 minuto.`;
  if (minutes > 0 && minutes <= 9) return 'Corto: fuerte desde el principio, sin llegar a fallar repeticiones.';
  if (minutes > 0 && minutes <= 16) return 'Ritmo fuerte y constante; parte las series antes de romperte.';
  return 'Largo: ritmo que puedas mantener de principio a fin, respirando.';
}

function formatLabel(w: SeasonWod, easy: boolean): string {
  if (easy) return 'RPE 3 · 45 min total';
  const minutes = /^(\d+) min/.exec(w.header)?.[1];
  if (w.scoreType === 'rounds+reps') return `AMRAP ${minutes} min`;
  if (w.scoreType === 'reps') return `EMOM ${minutes} min`;
  const rounds = /^(\d+) rounds/.exec(w.header)?.[1];
  if (rounds) return `For Time · ${rounds} rondas`;
  const ladder = /^(\d+(?:-\d+)+)/.exec(w.header)?.[1];
  return ladder ? `For Time · ${ladder}` : 'For Time';
}

export interface SeasonWodServe {
  blocks: SessionBlockResult[];
  /** «Carrera → Remo», para explicarlo. */
  swaps: string[];
}

export function serveSeasonWod(
  w: SeasonWod,
  opts: { avoided: Set<MovementPattern>; loadOf: (m: Movement) => number | undefined; easy?: boolean },
): SeasonWodServe | null {
  const adapted = adaptLines(w.lines, opts.avoided);
  if (!adapted) return null;
  const easy = Boolean(opts.easy);
  const original = adapted.swaps.length > 0 ? seasonWodText(w.header, adapted.lines, w.cap) : w.original;
  const goal = parsePublishedGoal(w.goal, w.scoreType);
  const swaps = adapted.swaps.map(([from, to]) => `${from.name} → ${to.name}`);
  const notes = [
    paceFor(w, easy),
    goal ? `Objetivo: ${goal.display}.` : '',
    swaps.length > 0 ? `Cambiado por cómo estás hoy: ${swaps.join(', ')}.` : '',
    `Estructura original:\n${original}`,
  ]
    .filter(Boolean)
    .join(' ');
  const title = easy ? 'Aeróbico suave' : `WOD · semana ${w.week}`;
  return {
    swaps,
    blocks: adapted.lines.map(([id, reps]) => {
      const loadKg = opts.loadOf(getMovementById(id)!);
      return {
        block: 'wod' as const,
        movementId: id,
        reps,
        ...(loadKg === undefined ? {} : { loadKg }),
        format: formatLabel(w, easy),
        title,
        notes,
        ...(goal ? { wodTarget: { scoreType: goal.scoreType, unit: goal.unit, low: goal.low, high: goal.high, display: goal.display, calibration: goal.calibration } } : {}),
        wodLibraryId: w.id,
      };
    }),
  };
}
