/**
 * LA RECUPERACIÓN DEL PULSO: cuántas pulsaciones baja el corazón en el minuto siguiente a parar el cronómetro (`WodHeartRecord.recovery`). Más
 * bajada, mejor recuperas. Aquí solo se le pone nombre a la cifra y se compara con tu media; NO entra en la energía ni en la preparación. Puro.
 *
 * Los tramos son los habituales para una bajada a 1 minuto (menos de 12 es poca; de 12 a 19, normal; de 20 a 29, buena; desde 30, muy buena). Son
 * orientativos: una pulsera óptica tras mover una barra mide peor que una banda de pecho, así que lo que más cuenta es compararte contigo.
 */
import type { WodHeartRecord } from '../data/athlete/types';

export type RecoveryBand = 'poca' | 'normal' | 'buena' | 'muy-buena';

/** Desde cuántas pulsaciones de bajada empieza cada nombre. */
export const RECOVERY_FROM: Record<RecoveryBand, number> = { poca: 0, normal: 12, buena: 20, 'muy-buena': 30 };
export const RECOVERY_LABEL: Record<RecoveryBand, string> = { poca: 'Poca', normal: 'Normal', buena: 'Buena', 'muy-buena': 'Muy buena' };

/** El nombre de una bajada de pulso en 1 minuto. */
export function recoveryBand(drop: number): RecoveryBand {
  if (drop >= RECOVERY_FROM['muy-buena']) return 'muy-buena';
  if (drop >= RECOVERY_FROM.buena) return 'buena';
  if (drop >= RECOVERY_FROM.normal) return 'normal';
  return 'poca';
}

/** Cuántos WODs anteriores hacen falta para hablar de «tu media». */
export const MIN_FOR_AVERAGE = 3;
/** De cuántos WODs anteriores sale la media. */
export const AVERAGE_OF = 8;

/** Tu media de bajada en los WODs anteriores a `record` (hasta los últimos 8, sin borrados ni sin medir); null con menos de 3. */
export function recoveryAverage(log: WodHeartRecord[] | undefined, record: Pick<WodHeartRecord, 'startedAt'>): { avg: number; n: number } | null {
  const before = (log ?? [])
    .filter((r) => !r.deleted && r.recovery !== undefined && r.startedAt < record.startedAt)
    .sort((a, b) => a.startedAt - b.startedAt)
    .slice(-AVERAGE_OF);
  if (before.length < MIN_FOR_AVERAGE) return null;
  return { avg: Math.round(before.reduce((sum, r) => sum + (r.recovery ?? 0), 0) / before.length), n: before.length };
}

// --- La curva de los 5 minutos siguientes a parar ---

/** Cuánto se sigue midiendo tras parar el cronómetro y cada cuántos segundos se guarda una lectura. */
export const CURVE_SEC = 300;
export const SLOT_SEC = 5;
/** Las lecturas de una curva: una por cada 5 s, del segundo 0 al 300. */
export const CURVE_SLOTS = CURVE_SEC / SLOT_SEC + 1;
/** Con menos de esta parte de las lecturas, la medición no vale como curva. */
const MIN_FILLED = 0.8;
/** Y tiene que haber alguna de los últimos 30 s: si no, se cortó antes de acabar. */
const LAST_SLOTS = 6;

/**
 * Una medición de 5 minutos que vale para dibujar la curva: las 61 lecturas (con huecos a 0), la de partida y la mayoría del tramo, y alguna
 * del final. Si no, no hay curva: no se inventa lo que no se midió.
 */
export function isFullCurve(after: number[] | undefined): after is number[] {
  if (!after || after.length < CURVE_SLOTS) return false;
  const { filled, reachedEnd } = curveCoverage(after);
  return after[0] > 0 && filled >= Math.ceil(CURVE_SLOTS * MIN_FILLED) && reachedEnd;
}

/** Cuánto se llegó a medir de los 5 minutos: lecturas que hay, su parte del total (0 a 1) y si hay alguna del final. */
export function curveCoverage(after: number[]): { filled: number; share: number; reachedEnd: boolean } {
  const slots = after.slice(0, CURVE_SLOTS);
  const filled = slots.filter((v) => v > 0).length;
  return { filled, share: filled / CURVE_SLOTS, reachedEnd: slots.slice(-LAST_SLOTS).some((v) => v > 0) };
}

/** La curva sin huecos: lo que falta entre dos lecturas se une en línea recta. Solo vale si `isFullCurve`. */
export function smoothCurve(after: number[]): number[] {
  const out = after.slice(0, CURVE_SLOTS);
  const known = out.map((v, i) => (v > 0 ? i : -1)).filter((i) => i >= 0);
  for (let i = 0; i < out.length; i++) {
    if (out[i] > 0) continue;
    const prev = [...known].reverse().find((k) => k < i);
    const next = known.find((k) => k > i);
    if (prev === undefined && next !== undefined) out[i] = after[next];
    else if (next === undefined && prev !== undefined) out[i] = after[prev];
    else if (prev !== undefined && next !== undefined) out[i] = Math.round(after[prev] + ((after[next] - after[prev]) * (i - prev)) / (next - prev));
  }
  return out;
}

export interface CurveFigures {
  /** Pulsaciones por las que se pasaba de partida (el pulso al parar). */
  start: number;
  /** Lo que ha bajado a 1 y a 2 minutos. */
  drop1: number;
  drop2: number;
  /** Segundos hasta llegar a 20 pulsaciones de tu reposo; null si a los 5 minutos aún no. */
  backSec: number | null;
  /** El pulso a los 5 minutos. */
  end: number;
}

/** Las cifras de la curva: lo que baja a 1 y 2 minutos y cuánto tarda en volver a tu reposo (más 20). */
export function curveFigures(after: number[], rest: number): CurveFigures {
  const line = smoothCurve(after);
  const back = line.findIndex((bpm) => bpm <= rest + 20);
  return {
    start: line[0],
    drop1: line[0] - line[60 / SLOT_SEC],
    drop2: line[0] - line[120 / SLOT_SEC],
    backSec: back < 0 ? null : back * SLOT_SEC,
    end: line[CURVE_SLOTS - 1],
  };
}

/** Frase corta sobre cómo va frente a tu media: «3 más que tu media (−24)»; null sin media o con la misma cifra. */
export function recoveryVsAverage(drop: number, average: { avg: number } | null): string | null {
  if (!average) return null;
  const diff = drop - average.avg;
  if (diff === 0) return `justo tu media (−${average.avg})`;
  return `${Math.abs(diff)} ${diff > 0 ? 'más' : 'menos'} que tu media (−${average.avg})`;
}
