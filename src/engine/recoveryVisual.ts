/**
 * Lo que dibuja la minitarjeta «Recuperación»: los últimos cronómetros con pulso, cuánto bajó cada uno y la línea de pulso de uno de ellos
 * (el WOD, coloreado por zonas, y la bajada de después). Donde no llegó lectura no se une nada: lo que no se midió no se dibuja. Puro.
 */
import type { AthleteProfile, WodHeartRecord } from '../data/athlete/types';
import { hrvLogWith, sameSource } from './hrv';
import { curveSegments, hasCurve, MIN_FOR_AVERAGE, readingAt } from './heartRecovery';
import { addDaysIso } from './periodization';
import type { RecoveryNow } from './recoveryNow';
import { DURING_STEP_SEC, zoneOf } from './wodHeart';

/** Cuántos WODs salen en las barras. */
export const BARS_SHOWN = 6;
/** Dos lecturas del WOD separadas hasta este número de huecos se unen (30 s). */
const JOIN_SLOTS = 30 / DURING_STEP_SEC;

export interface RecoveryBar {
  record: WodHeartRecord;
  /** Lo que bajó en 1 minuto; null si no se midió. */
  drop: number | null;
}

export function dropOf(record: WodHeartRecord): number | null {
  if (record.recovery !== undefined) return record.recovery;
  if (!hasCurve(record.after)) return null;
  const at = readingAt(record.after, 60);
  return at === null ? null : record.after[0] - at;
}

const hasLine = (r: WodHeartRecord) => hasCurve(r.after) || (r.during?.some((v) => v > 0) ?? false);

/** Los últimos WODs con algo que enseñar (bajada o línea de pulso), del más antiguo al más reciente. */
export function recoveryBars(log: WodHeartRecord[] | undefined, todayIso: string): RecoveryBar[] {
  return (log ?? [])
    .filter((r) => !r.deleted && r.date <= todayIso && (dropOf(r) !== null || hasLine(r)))
    .sort((a, b) => a.startedAt - b.startedAt)
    .slice(-BARS_SHOWN)
    .map((record) => ({ record, drop: dropOf(record) }));
}

/** La media de las barras que tienen cifra; null con menos de 3. */
export function barsAverage(bars: RecoveryBar[]): number | null {
  const drops = bars.flatMap((b) => (b.drop === null ? [] : [b.drop]));
  return drops.length < MIN_FOR_AVERAGE ? null : Math.round(drops.reduce((sum, d) => sum + d, 0) / drops.length);
}

/** Una bajada más vieja que esto ya no dice nada de hoy. */
const HEADLINE_DAYS = 14;
/** Hasta estas pulsaciones de diferencia con tu media, es «en tu media». */
const SAME_DROP = 3;

/**
 * La frase de la tarjeta cerrada, muy corta: primero lo que va en contra (es lo que puede cambiar cómo entrenas); sin nada en contra, tu
 * última bajada frente a la media de las barras; sin bajada reciente, el pulso en reposo. Null si no hay nada que decir.
 */
export function recoveryHeadline(recovery: RecoveryNow, bars: RecoveryBar[], todayIso: string): { text: string; warn: boolean } | null {
  const bad = (text: string) => ({ text, warn: true });
  const flagged = (label: string) => recovery.rows.some((r) => r.label === label && r.tone === 'warn');
  if (recovery.hr?.warn) return bad(`Reposo +${recovery.hr.delta}`);
  if (recovery.hrv?.warn) return bad('HRV bajo');
  if (flagged('Últimas bajadas')) return bad('Bajadas flojas');
  if (flagged('Piernas')) return bad('Piernas cargadas');
  const last = [...bars].reverse().find((b) => b.drop !== null && b.record.date >= addDaysIso(todayIso, -HEADLINE_DAYS));
  if (last && last.drop !== null) {
    const average = barsAverage(bars);
    const figure = last.drop >= 0 ? `−${last.drop}` : `+${-last.drop}`;
    if (average === null) return { text: `${figure} en 1 min`, warn: false };
    const diff = last.drop - average;
    return { text: `${figure} · ${Math.abs(diff) <= SAME_DROP ? 'en tu' : diff > 0 ? 'sobre' : 'bajo'} media`, warn: false };
  }
  return recovery.hr ? { text: `Reposo ${recovery.hr.bpm} ppm`, warn: false } : null;
}

/** Los días de las líneas de reposo y HRV, y con cuántas medidas en ellos se dibuja una. */
export const DAILY_DAYS = 14;
const DAILY_MIN = 5;
/** La tendencia compara las últimas medidas con las anteriores de esos días; hacen falta estas de cada lado. */
const DAILY_RECENT = 4;
const DAILY_BEFORE = 4;
/** Desde cuánta diferencia es un cambio: 2 pulsaciones en reposo; en HRV, el 7 % de lo de antes. */
const REST_GAP = 2;
const HRV_GAP_SHARE = 0.07;

export type DailyTrend = 'mejor' | 'peor' | 'igual';

export interface DailySeries {
  /** `day`: 0 es hace 13 días y 13 es hoy. */
  points: { day: number; value: number }[];
  /** Hacia dónde va; null sin medidas suficientes para decirlo. */
  trend: DailyTrend | null;
  /** Si la cifra sube o baja (en reposo, mejorar es bajar). */
  up: boolean;
}

const average = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;

/** El reposo o el HRV de los últimos 14 días, del mismo aparato que la última medida; null con menos de 5. */
export function dailySeries(profile: Pick<AthleteProfile, 'readinessLog' | 'hrvHistory'>, field: 'restingHr' | 'hrv', todayIso: string): DailySeries | null {
  const dates = Array.from({ length: DAILY_DAYS }, (_, i) => addDaysIso(todayIso, i - (DAILY_DAYS - 1)));
  const log = sameSource(hrvLogWith(profile.readinessLog, profile.hrvHistory) ?? [], todayIso);
  const byDate = new Map(log.filter((c) => (c[field] ?? 0) > 0).map((c) => [c.date, c[field] as number]));
  const points = dates.flatMap((date, day) => (byDate.has(date) ? [{ day, value: byDate.get(date) as number }] : []));
  if (points.length < DAILY_MIN) return null;
  const values = points.map((p) => p.value);
  const recent = values.slice(-DAILY_RECENT);
  const before = values.slice(0, -DAILY_RECENT);
  if (before.length < DAILY_BEFORE) return { points, trend: null, up: false };
  const diff = average(recent) - average(before);
  const gap = field === 'restingHr' ? REST_GAP : average(before) * HRV_GAP_SHARE;
  const up = diff > 0;
  const trend: DailyTrend = Math.abs(diff) < gap ? 'igual' : up === (field === 'hrv') ? 'mejor' : 'peor';
  return { points, trend, up };
}

export interface LinePoint {
  x: number;
  y: number;
}

export interface PulseDrawing {
  /** El WOD, a trozos de un solo color: cada tramo entre dos lecturas, con su zona (0 a 4). */
  during: { from: LinePoint; to: LinePoint; zone: number }[];
  /** La bajada de después, partida donde faltó pulso. */
  after: LinePoint[][];
  /** La lectura del minuto 1, si la hubo. */
  minute: LinePoint | null;
  /** Dónde acaba el WOD y empieza la bajada; null si solo hay una de las dos. */
  split: number | null;
}

/** La parte del ancho que ocupa el WOD cuando están las dos. */
const DURING_SHARE = 0.66;

export function pulseDrawing(record: WodHeartRecord, width: number, height: number): PulseDrawing | null {
  const during = (record.during ?? []).map((bpm, slot) => ({ bpm, slot })).filter((p) => p.bpm > 0);
  const after = hasCurve(record.after) ? curveSegments(record.after) : [];
  if (during.length < 2 && after.length === 0) return null;
  const all = [...during.map((p) => p.bpm), ...after.flat().map((p) => p.bpm)];
  const min = Math.min(...all);
  const max = Math.max(...all, min + 20);
  const pad = 5;
  const y = (bpm: number) => height - pad - ((bpm - min) / (max - min)) * (height - 2 * pad);

  const both = during.length >= 2 && after.length > 0;
  const duringWidth = both ? width * DURING_SHARE : during.length >= 2 ? width : 0;
  const lastSlot = during.length ? during[during.length - 1].slot : 0;
  const dx = (slot: number) => pad + (slot / Math.max(1, lastSlot)) * (duringWidth - (both ? pad : 2 * pad));
  const afterSec = Math.max(60, ...after.flat().map((p) => p.sec));
  const ax = (sec: number) => duringWidth + (both ? 0 : pad) + (sec / afterSec) * (width - duringWidth - (both ? pad : 2 * pad));

  const lines: PulseDrawing['during'] = [];
  if (during.length >= 2) {
    for (let i = 1; i < during.length; i++) {
      const [a, b] = [during[i - 1], during[i]];
      if (b.slot - a.slot > JOIN_SLOTS) continue;
      lines.push({ from: { x: dx(a.slot), y: y(a.bpm) }, to: { x: dx(b.slot), y: y(b.bpm) }, zone: zoneOf((a.bpm + b.bpm) / 2, record) - 1 });
    }
  }
  const minuteBpm = hasCurve(record.after) ? readingAt(record.after, 60) : null;
  return {
    during: lines,
    after: after.map((segment) => segment.map((p) => ({ x: ax(p.sec), y: y(p.bpm) }))),
    minute: minuteBpm === null ? null : { x: ax(60), y: y(minuteBpm) },
    split: both ? duringWidth : null,
  };
}
