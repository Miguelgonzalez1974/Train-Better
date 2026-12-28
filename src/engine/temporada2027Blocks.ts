/**
 * Los bloques de un día de la Temporada 2027: lo que dice el plan, con los kilos calculados desde tu 1RM. No entra la autorregulación por
 * carga, sensaciones o preparación (la programación es la escrita); solo se respetan las molestias y la vuelta progresiva, y el ajuste de
 * series del día (ámbar, agujetas o la dureza que pidas).
 */

import { BUILTIN_COMPLEXES, complexNotation, complexTotalReps, type OlyComplex } from '../data/complexes';
import type { PersonalRecords, SessionBlockResult } from '../data/athlete/types';
import { roundToNearestPlate } from './oneRepMaxTables';
import type { TemporadaAccessory, TemporadaDay, TemporadaLift, TemporadaOly } from './temporada2027';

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

/** «barra × 10 · 55 kg × 5 · 77,5 kg × 3», hasta por debajo del peso de trabajo. Sin marca, en porcentajes. */
function rampText(pct: number, pr: number): string {
  const steps: [number, number][] = [
    [40, 5],
    [55, 3],
    [70, 2],
  ];
  const used = steps.filter(([p]) => p <= pct - 8).map(([p, r]) => `${pr > 0 ? `${String(roundToNearestPlate((pr * p) / 100)).replace('.', ',')} kg` : `${p} %`} × ${r}`);
  return ['barra × 10', ...used].join(' · ');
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
      approach: rampText(95, pr),
      notes: `Test de 1RM: calienta con ${rampText(95, pr)} y sube hasta un máximo nuevo con buena técnica. Tu marca de partida: ${kg} kg.`,
    };
  }
  const kg = kgOf(pr, lift.pct, ctx.loadFactor);
  return {
    block: 'strength',
    movementId: lift.movementId,
    sets: setsOf(lift.sets, ctx.setsDelta),
    reps: String(lift.reps),
    loadKg: kg,
    approach: rampText(lift.pct, pr),
    notes: `${lift.pct} % de tu 1RM. Aproximación: ${rampText(lift.pct, pr)}. Descansa ${lift.reps >= 6 ? '2' : '2-3'} min entre series.`,
  };
}

/** Antes del oly, la barra: si vienes del WOD, primero se descansa. Va plegado en la tarjeta. */
export function temporadaOlyPrep(oly: TemporadaOly, afterWod: boolean): SessionBlockResult[] {
  const family = oly.movementId === 'snatch' ? 'snatch' : 'clean';
  const rest = afterWod ? 'Vienes del WOD: descansa 3-5 min antes de tocar la barra. ' : '';
  return [
    {
      block: 'oly',
      movementId: `burgener-warmup-${family}`,
      subgroup: 'Calentamiento de barra',
      reps: 'PVC · 3-5 reps/posición',
      notes: `${rest}Burgener con PVC, barra vacía y sube en 3-4 series hasta tu primer peso de trabajo. Posiciones y velocidad de codos, no carga.`,
    },
    { block: 'oly', movementId: 'barbell-warmup-complex', subgroup: 'Calentamiento de barra', reps: '2-3 rondas' },
  ];
}

/** Las dos olas 3-2-1: la segunda algo más pesada y acaba en el % del día. */
const WAVE_OFFSETS = [-8, -5, -2, -6, -3, 0];
const WAVE_REPS = [3, 2, 1, 3, 2, 1];

export function temporadaOlyBlock(oly: TemporadaOly, ctx: TemporadaBlockContext): SessionBlockResult {
  const pr = ctx.prs[OLY_PR[oly.movementId]];
  if (oly.max) {
    const kg = roundToNearestPlate(pr);
    return {
      block: 'oly',
      movementId: oly.movementId,
      format: 'Test 1RM',
      reps: '1',
      loadKg: kg,
      logAsSingle: true,
      notes: `Test de 1RM, fresco: aproximaciones y sube hasta tu máximo con buena técnica. Tu marca de partida: ${kg} kg.`,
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
      notes: `Dos olas, la última serie al ${oly.pct} % de tu 1RM. Si la técnica se rompe, repite el peso anterior.`,
    };
  }
  return {
    block: 'oly',
    movementId: oly.movementId,
    sets: setsOf(oly.sets, ctx.setsDelta),
    reps: String(oly.reps),
    loadKg: kgOf(pr, oly.pct, ctx.loadFactor),
    notes: `${oly.pct} % de tu 1RM. Técnica antes que kilos: reinicia cada repetición.`,
  };
}

/** El complejo de fábrica del bloque. */
export function temporadaComplex(oly: TemporadaOly): OlyComplex | null {
  return BUILTIN_COMPLEXES.find((c) => c.id === oly.complexId) ?? null;
}

/** El complejo del bloque y, detrás, su tirón. */
export function temporadaComplexBlocks(oly: TemporadaOly, complex: OlyComplex, ctx: TemporadaBlockContext, nameOf: (id: string) => string): SessionBlockResult[] {
  const pr = ctx.prs[OLY_PR[oly.movementId]];
  const sets = setsOf(oly.sets, ctx.setsDelta);
  const topKg = kgOf(pr, oly.pct, ctx.loadFactor);
  // Las primeras series un escalón por debajo y las últimas al peso del día.
  const firstKg = kgOf(pr, oly.pct - 4, ctx.loadFactor);
  const total = complexTotalReps(complex);
  const block: SessionBlockResult = {
    block: 'oly',
    movementId: complex.steps[0].movementId,
    format: 'Complejo',
    sets,
    reps: complexNotation(complex),
    loadKg: topKg,
    setPlan: Array.from({ length: sets }, (_, i) => ({ reps: total, kg: i < Math.ceil(sets / 2) ? firstKg : topKg })),
    complex: { id: complex.id, name: complex.name, steps: complex.steps.map((s) => ({ movementId: s.movementId, reps: s.reps })) },
    notes: `${complex.name}: ${complex.steps.map((s) => `${s.reps > 1 ? `${s.reps} ` : ''}${nameOf(s.movementId)}`).join(' + ')}, sin soltar la barra entre pasos. Hasta el ${oly.pct} % de tu 1RM; descansa 2 min entre series.`,
  };
  if (!oly.pullPct) return [block];
  const family = oly.movementId === 'snatch' ? 'snatch' : 'clean';
  const pull: SessionBlockResult = {
    block: 'oly',
    movementId: `${family}-pull`,
    sets: setsOf(4, ctx.setsDelta),
    reps: '3',
    loadKg: kgOf(family === 'snatch' ? ctx.prs.snatch : ctx.prs.clean, oly.pullPct, ctx.loadFactor),
    notes: `Tirón al ${oly.pullPct} % de tu ${family}: extensión completa, sin tirar de brazos.`,
  };
  return [block, pull];
}

/** Los accesorios y el core del día. `loadOf` pone el peso orientativo a los que lo llevan. */
export function temporadaAccessoryBlocks(items: TemporadaAccessory[], loadOf: (movementId: string) => number | undefined): SessionBlockResult[] {
  return items.map((a) => {
    const kg = loadOf(a.movementId);
    return {
      block: 'accessory',
      movementId: a.movementId,
      sets: a.sets,
      reps: a.reps,
      ...(kg === undefined ? {} : { loadKg: kg }),
      notes: 'Completa lo de hoy, con control y sin llegar al fallo. Si vas justo de tiempo, es lo primero que quitas.',
    };
  });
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
  return `${where} ${main} Las series y los porcentajes son los del plan. Si vas justo de tiempo, quita primero los accesorios y después el oly.`;
}
