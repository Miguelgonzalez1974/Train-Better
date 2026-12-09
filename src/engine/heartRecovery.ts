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

/** Una medición entera de los 5 minutos: las 61 lecturas (con huecos a 0), la de partida y la mayoría del tramo, y alguna del final. */
export function isFullCurve(after: number[] | undefined): after is number[] {
  if (!after || after.length < CURVE_SLOTS) return false;
  const slots = after.slice(0, CURVE_SLOTS);
  const filled = slots.filter((v) => v > 0).length;
  return slots[0] > 0 && filled >= Math.ceil(CURVE_SLOTS * MIN_FILLED) && slots.slice(-LAST_SLOTS).some((v) => v > 0);
}

/** Una medición que merece guardarse: la lectura de partida y alguna a partir de los 50 s. Aunque luego se corte, lo medido vale. */
const MIN_LAST_SLOT = 50 / SLOT_SEC;
/** Una lectura a esta distancia (en huecos de 5 s) de un minuto vale para ese minuto. */
const NEAR_SLOTS = 2;
/** Dos lecturas separadas hasta este hueco se unen en la curva; uno más largo la corta: lo que no se midió no se dibuja. */
const JOIN_SLOTS = 30 / SLOT_SEC;
/** «Normalidad»: tu pulso en reposo más estas pulsaciones. */
export const BACK_MARGIN = 20;

/** El hueco de la última lectura que llegó; -1 si no hay ninguna. */
export function lastSlot(after: number[]): number {
  for (let i = Math.min(after.length, CURVE_SLOTS) - 1; i >= 0; i--) if (after[i] > 0) return i;
  return -1;
}

export function hasCurve(after: number[] | undefined): after is number[] {
  return !!after && after[0] > 0 && lastSlot(after) >= MIN_LAST_SLOT;
}

/** La lectura de un momento (la suya o la más cercana, a 10 s como mucho); null si por ahí no llegó nada. */
export function readingAt(after: number[], sec: number): number | null {
  const slot = sec / SLOT_SEC;
  for (let d = 0; d <= NEAR_SLOTS; d++) {
    for (const i of [slot - d, slot + d]) if (i < CURVE_SLOTS && after[i] > 0) return after[i];
  }
  return null;
}

/** Los trozos de curva que se pueden dibujar: lecturas seguidas, partiendo donde faltó más de 30 s. */
export function curveSegments(after: number[]): { sec: number; bpm: number }[][] {
  const segments: { sec: number; bpm: number }[][] = [];
  let previous = -Infinity;
  after.slice(0, CURVE_SLOTS).forEach((bpm, i) => {
    if (!(bpm > 0)) return;
    if (i - previous > JOIN_SLOTS) segments.push([]);
    segments[segments.length - 1].push({ sec: i * SLOT_SEC, bpm });
    previous = i;
  });
  return segments;
}

/**
 * Cuándo se volvió a la normalidad. `at`: se vio llegar (`atMost`: venía de un hueco largo, pudo ser antes). `beyond`: se midió hasta el final
 * y no se llegó. `not-yet`: se cortó sin haber llegado. `unmeasured`: se cortó tan pronto que no dice nada.
 */
export type BackToNormal = { kind: 'at'; sec: number; atMost: boolean } | { kind: 'beyond' } | { kind: 'not-yet' } | { kind: 'unmeasured' };

export interface RecoveryMarks {
  /** El pulso al parar. */
  start: number;
  /** Lo que había bajado a 1, 2 y 5 minutos; null si ese momento no se midió. */
  drop1: number | null;
  drop2: number | null;
  drop5: number | null;
  back: BackToNormal;
  /** Hasta qué segundo llegó la medición, y si llegó al final. */
  measuredSec: number;
  complete: boolean;
}

/** Los tramos de la bajada, con lo que se llegó a medir. `recovery`: la cifra de 1 minuto ya guardada, que manda. */
export function recoveryMarks(after: number[], rest: number, recovery?: number): RecoveryMarks {
  const start = after[0];
  const drop = (sec: number) => {
    const bpm = readingAt(after, sec);
    return bpm === null ? null : start - bpm;
  };
  const last = lastSlot(after);
  const measuredSec = Math.max(0, last) * SLOT_SEC;
  const complete = last >= CURVE_SLOTS - 1 - NEAR_SLOTS;
  const reached = after.slice(0, CURVE_SLOTS).findIndex((bpm) => bpm > 0 && bpm <= rest + BACK_MARGIN);
  let back: BackToNormal;
  if (reached >= 0) back = { kind: 'at', sec: reached * SLOT_SEC, atMost: reached > 0 && reached - lastSlot(after.slice(0, reached)) > JOIN_SLOTS };
  else if (complete) back = { kind: 'beyond' };
  else back = { kind: measuredSec >= 110 ? 'not-yet' : 'unmeasured' };
  return { start, drop1: recovery ?? drop(60), drop2: drop(120), drop5: drop(CURVE_SEC), back, measuredSec, complete };
}

/** Frase corta sobre cómo va frente a tu media: «3 más que tu media (−24)»; null sin media o con la misma cifra. */
export function recoveryVsAverage(drop: number, average: { avg: number } | null): string | null {
  if (!average) return null;
  const diff = drop - average.avg;
  if (diff === 0) return `justo tu media (−${average.avg})`;
  return `${Math.abs(diff)} ${diff > 0 ? 'más' : 'menos'} que tu media (−${average.avg})`;
}

// --- La frase del Dashboard ---

const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

/** Un número fijo (de 0 a n-1) a partir del día: así la frase alterna de un día a otro, pero no cambia al refrescar. */
function pickByDay(dayIso: string, n: number): number {
  let h = 0;
  for (const c of dayIso) h = (h * 31 + c.charCodeAt(0)) % 9973;
  return h % n;
}

/**
 * Una frase sobre cómo recuperaste el pulso tras el WOD del día, para la frase del Dashboard; null si no hay nada medido. Primero habla de lo
 * que destaca (bajaste bastante más o menos que tu media). Si no destaca nada, cuenta otro dato cada día: el porcentaje del camino hasta tu
 * reposo recuperado a los 3 minutos, cuándo volviste a tu normalidad o lo que bajaste en el primer minuto. Solo informa. Puro.
 */
export function recoverySentence(log: WodHeartRecord[] | undefined, dayIso: string): string | null {
  const records = (log ?? []).filter((r) => r.date === dayIso && !r.deleted && (r.recovery !== undefined || hasCurve(r.after)));
  if (records.length === 0) return null;
  // El del día con curva (y el más reciente); si ninguno la tiene, el último.
  const record = [...records].sort((a, b) => Number(hasCurve(b.after)) - Number(hasCurve(a.after)) || b.startedAt - a.startedAt)[0];
  const curve = hasCurve(record.after) ? record.after : null;
  const marks = curve ? recoveryMarks(curve, record.rest, record.recovery) : null;
  const drop1 = marks?.drop1 ?? record.recovery ?? null;
  const avg = recoveryAverage(log, record);

  if (drop1 !== null && drop1 > 0 && avg) {
    const diff = drop1 - avg.avg;
    if (diff >= 5) return `Hoy recuperas mejor de lo habitual: bajaste ${drop1} pulsaciones en 1 min, ${diff} más que tu media.`;
    if (diff <= -5) return `Hoy recuperas más despacio de lo habitual: bajaste ${drop1} en 1 min, ${-diff} menos que tu media.`;
  }

  const options: string[] = [];
  if (curve && marks) {
    const start = curve[0];
    const at3 = readingAt(curve, 180);
    if (at3 !== null && start - record.rest >= 15 && at3 < start) {
      const pct = Math.round(Math.min(1, (start - at3) / (start - record.rest)) * 100);
      options.push(`Recuperas el ${pct} % a los 3 min (de ${start} a ${at3} pulsaciones).`);
    }
    if (marks.back.kind === 'at' && !marks.back.atMost && marks.back.sec > 0) options.push(`Tu pulso volvió a la normalidad (${record.rest + BACK_MARGIN}) a los ${mmss(marks.back.sec)}.`);
  }
  if (drop1 !== null && drop1 > 0) options.push(`Bajaste ${drop1} pulsaciones en el primer minuto: recuperación ${RECOVERY_LABEL[recoveryBand(drop1)].toLowerCase()}.`);
  return options.length > 0 ? options[pickByDay(dayIso, options.length)] : null;
}
