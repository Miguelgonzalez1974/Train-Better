/**
 * Los bloques de fuerza y oly de un día de la Temporada 2027: lo que dice el plan, con los kilos calculados desde tu 1RM. No entra la
 * autorregulación por carga, sensaciones o preparación (la programación es la escrita); solo se respetan las molestias y la vuelta
 * progresiva, y el ajuste de series del día (ámbar, agujetas o la dureza que pidas).
 */

import type { PersonalRecords, SessionBlockResult } from '../data/athlete/types';
import { roundToNearestPlate } from './oneRepMaxTables';
import type { TemporadaDay, TemporadaLift, TemporadaOly } from './temporada2027';

const LIFT_PR: Record<TemporadaLift['movementId'], keyof PersonalRecords> = {
  'back-squat': 'backSquat',
  'bench-press': 'benchPress',
  'strict-press': 'strictPress',
  deadlift: 'deadlift',
  'front-squat': 'frontSquat',
};

const OLY_PR: Record<TemporadaOly['movementId'], keyof PersonalRecords> = { snatch: 'snatch', 'clean-and-jerk': 'cleanAndJerk' };

export interface TemporadaBlockContext {
  prs: PersonalRecords;
  /** Vuelta progresiva (rampa o molestia recién retirada): 1 = sin recorte. */
  loadFactor: number;
  /** Series de más o de menos respecto al plan (nunca por debajo de 2). */
  setsDelta: number;
}

const setsOf = (base: number, delta: number): number => Math.max(2, base + delta);
const kgOf = (pr: number, pct: number, factor: number): number => roundToNearestPlate((pr * pct * factor) / 100);

/** «barra×10 · 40 %×5 · 55 %×3», hasta por debajo del peso de trabajo. */
function rampText(pct: number): string {
  const steps: [number, number][] = [
    [40, 5],
    [55, 3],
    [70, 2],
  ];
  const used = steps.filter(([p]) => p <= pct - 8).map(([p, r]) => `${p} %×${r}`);
  return ['barra×10', ...used].join(' · ');
}

export function temporadaStrengthBlock(lift: TemporadaLift, ctx: TemporadaBlockContext): SessionBlockResult {
  const pr = ctx.prs[LIFT_PR[lift.movementId]];
  if (lift.max) {
    const kg = roundToNearestPlate(pr);
    return {
      block: 'strength',
      movementId: lift.movementId,
      format: 'Test 1RM',
      reps: '1',
      loadKg: kg,
      logAsSingle: true,
      notes: `Test de 1RM: calienta con ${rampText(95)} y sube hasta un máximo nuevo con buena técnica. Tu marca de partida: ${kg} kg.`,
    };
  }
  const kg = kgOf(pr, lift.pct, ctx.loadFactor);
  return {
    block: 'strength',
    movementId: lift.movementId,
    sets: setsOf(lift.sets, ctx.setsDelta),
    reps: String(lift.reps),
    loadKg: kg,
    notes: `${lift.pct} % de tu 1RM. Aproximación: ${rampText(lift.pct)}. Descansa ${lift.reps >= 6 ? '2' : '2-3'} min entre series.`,
  };
}

/** Las dos olas 3-2-1: la segunda algo más pesada y acaba en el % del día. */
const WAVE_OFFSETS = [-8, -5, -2, -6, -3, 0];
const WAVE_REPS = [3, 2, 1, 3, 2, 1];

export function temporadaOlyBlock(oly: TemporadaOly, ctx: TemporadaBlockContext, afterWod: boolean): SessionBlockResult {
  const pr = ctx.prs[OLY_PR[oly.movementId]];
  const reset = afterWod ? 'Vienes del WOD: descansa 3-5 min y haz unas series con la barra vacía. ' : '';
  if (oly.max) {
    const kg = roundToNearestPlate(pr);
    return {
      block: 'oly',
      movementId: oly.movementId,
      format: 'Test 1RM',
      reps: '1',
      loadKg: kg,
      logAsSingle: true,
      notes: `Test de 1RM, fresco: barra vacía, aproximaciones y sube hasta tu máximo con buena técnica. Tu marca de partida: ${kg} kg.`,
    };
  }
  if (oly.waves) {
    const setPlan = WAVE_REPS.map((reps, i) => ({ reps, kg: kgOf(pr, oly.pct + WAVE_OFFSETS[i], ctx.loadFactor) }));
    return {
      block: 'oly',
      movementId: oly.movementId,
      format: 'Olas · 2 × 3-2-1',
      sets: setPlan.length,
      waveSize: 3,
      reps: '3-2-1',
      loadKg: setPlan[setPlan.length - 1].kg,
      setPlan,
      notes: `${reset}Dos olas, la última serie al ${oly.pct} % de tu 1RM. Si la técnica se rompe, repite el peso anterior.`,
    };
  }
  return {
    block: 'oly',
    movementId: oly.movementId,
    sets: setsOf(oly.sets, ctx.setsDelta),
    reps: String(oly.reps),
    loadKg: kgOf(pr, oly.pct, ctx.loadFactor),
    notes: `${reset}${oly.pct} % de tu 1RM. Técnica antes que kilos: reinicia cada repetición.`,
  };
}

/** Jueves de tests: el máximo de muscle-ups seguidos y los metros de handstand walk. */
export function temporadaGymTestBlocks(): SessionBlockResult[] {
  return [
    { block: 'skill', movementId: 'bar-muscle-up', sets: 2, reps: 'máximo', notes: 'Test: fresco, el máximo de muscle-ups seguidos. Descansa 3 min entre los dos intentos y apunta el mejor.' },
    { block: 'skill', movementId: 'handstand-walk', sets: 3, reps: 'máximo', notes: 'Test: los metros más largos sin bajar. Apunta el mejor intento.' },
  ];
}

/** La línea que explica el día («Semana 2 de 26 · Base…»). */
export function temporadaReason(day: TemporadaDay, blockLabel: string): string {
  const { week } = day;
  const where = `Temporada 2027 · semana ${week.n} de 26 · ${blockLabel}.`;
  if (day.isTest) return `${where} Semana de tests: con estos máximos se calculan los kilos de lo que viene.`;
  const main = `Fuerza ${week.sets}×${week.reps} al ${week.pct} %.`;
  return `${where} ${main} Las series y los porcentajes son los del plan; solo se ajustan las series si llegas tocado.`;
}
