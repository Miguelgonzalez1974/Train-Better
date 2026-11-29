import type { HrvHistoryEntry, ReadinessCheck } from '../data/athlete/types';

/**
 * HRV de la mañana (rMSSD en ms, p. ej. el de HRV4Training con la cámara del móvil) y pulso en reposo, leídos como se hace
 * en ese método: no importa el número de un día (la cámara tiene ruido) sino dónde cae frente a TU rango normal. El rango se
 * calcula con tus mediciones de los últimos 60 días en escala logarítmica (media ± 0,75 desviaciones) y se compara con la
 * media de tus últimos 7 días. Con `HRV_PROVISIONAL_MIN` mediciones ya hay un rango PROVISIONAL (orienta, el taper de una
 * competición lo lee, pero no mueve la carga de hoy ni el semáforo y su resta a la nota va a la mitad); con `HRV_NEEDED`
 * mediciones el rango es el completo. Antes de eso solo se guardan y te dice cuántas llevas.
 */

export const HRV_MIN_RMSSD = 15;
export const HRV_MAX_RMSSD = 250;
export const HR_MIN = 30;
export const HR_MAX = 150;

/** Mediciones (sin contar hoy) que hacen falta para tener un rango normal fiable. */
export const HRV_NEEDED = 14;
/** Mediciones (sin contar hoy) a partir de las cuales ya hay un rango provisional, menos fiable. */
export const HRV_PROVISIONAL_MIN = 7;
const HRV_WINDOW_DAYS = 60;
const HRV_BAND_SD = 0.75;
/** Desviación mínima (en logaritmo) para que un rango con mediciones casi idénticas no quede absurdamente estrecho. */
const HRV_MIN_SD = 0.03;
/** Mediciones en los últimos 7 días que hacen falta para hablar de su media. */
const HRV_WEEK_MIN = 3;
/** Mediciones en los últimos 30 días que hacen falta para hablar de su media. */
const HRV_MONTH_MIN = 5;

const HR_BASELINE_DAYS = 14;
const HR_BASELINE_MIN = 3;
/** Pulso por encima de tu media a partir del cual resta a la nota (ppm). */
const HR_HIGH_DELTA = 5;
const HR_VERY_HIGH_DELTA = 8;

/** La nota de 0 a 10 que enseña HRV4Training: dos veces el logaritmo natural del rMSSD (64 ms → 8,3). */
export function hrvScore(rmssd: number): number {
  return Math.round(Math.log(rmssd) * 20) / 10;
}

/** Lo contrario de `hrvScore`: el rMSSD en ms de una nota de HRV4Training (7,5 → 42,5 ms). Para quien copia la nota en vez de los milisegundos. */
export function rmssdFromScore(score: number): number {
  return Math.round(Math.exp(score / 2) * 10) / 10;
}

export type HrvSource = 'pulsera' | 'manual';

const sourceOf = (c: ReadinessCheck): HrvSource => c.hrvSource ?? 'manual';
const measures = (c: ReadinessCheck) => c.hrv !== undefined || c.restingHr !== undefined;

/**
 * Solo las mediciones del mismo origen (dos aparatos dan cifras que no se comparan): el que se pida o, sin pedirlo, el de la última medición
 * hasta `todayIso`. Los check-ins sin HRV ni pulso se quedan. Al cambiar de aparato el rango empieza de cero; lo anterior se conserva.
 */
export function sameSource(log: ReadinessCheck[], todayIso: string, prefer?: HrvSource): ReadinessCheck[] {
  let source = prefer;
  if (!source) {
    let last: ReadinessCheck | undefined;
    for (const c of log) if (c.date <= todayIso && measures(c) && (!last || c.date >= last.date)) last = c;
    if (!last) return log;
    source = sourceOf(last);
  }
  return log.filter((c) => !measures(c) || sourceOf(c) === source);
}

/**
 * El registro de HRV y pulso listo para calcular: los check-ins de siempre más las mediciones de días anteriores cargadas a mano
 * (`hrvHistory`). Si un día tiene check-in con HRV, manda el check-in; si lo tiene sin HRV, se le añade la medición cargada. Solo sirve para
 * las cuentas de HRV y pulso: los días que salen de aquí no son check-ins (llevan valores neutros que nadie más debe leer).
 */
export function hrvLogWith(log: ReadinessCheck[] | undefined, history: HrvHistoryEntry[] | undefined): ReadinessCheck[] | undefined {
  if (!history || history.length === 0) return log;
  const byDate = new Map((log ?? []).map((c) => [c.date, c]));
  const out: ReadinessCheck[] = [...(log ?? [])];
  for (const h of history) {
    const existing = byDate.get(h.date);
    const from = h.source === 'pulsera' ? ({ hrvSource: 'pulsera' } as const) : {};
    if (!existing) {
      out.push({ date: h.date, sleep: 'regular', soreness: 'leve', stress: 'medio', motivation: 'normal', hrv: h.hrv, ...(h.restingHr !== undefined ? { restingHr: h.restingHr } : {}), ...from });
    } else if (!measures(existing)) {
      out[out.indexOf(existing)] = { ...existing, hrv: h.hrv, ...(h.restingHr !== undefined ? { restingHr: h.restingHr } : {}), ...from };
    } else if (sourceOf(existing) === (h.source ?? 'manual') && (existing.hrv === undefined || existing.restingHr === undefined)) {
      const i = out.indexOf(existing);
      out[i] = { ...existing, ...(existing.hrv === undefined ? { hrv: h.hrv } : {}), ...(existing.restingHr === undefined && h.restingHr !== undefined ? { restingHr: h.restingHr } : {}) };
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export type HrvVs = 'bajo' | 'normal' | 'alto';

export interface HrvStatus {
  /** `sin-datos`: ninguna medición; `reuniendo`: aún no hay para ningún rango; `listo`: ya hay rango (mira `provisional`). */
  state: 'sin-datos' | 'reuniendo' | 'listo';
  /** El rango sale de menos de `needed` mediciones (pero al menos `HRV_PROVISIONAL_MIN`): orienta, pesa menos y no mueve la carga. */
  provisional: boolean;
  /** Mediciones (con la de hoy) dentro de la ventana de 60 días. El rango sale de las de antes de hoy: hacen falta `needed`. */
  n: number;
  needed: number;
  /** La medición de hoy (si la hay) y dónde cae frente a tu rango. */
  today: { rmssd: number; score: number; vs: HrvVs | null } | null;
  /** Media de los últimos 7 días (con hoy) y dónde cae frente a tu rango. */
  week: { avg: number; n: number; vs: HrvVs | null } | null;
  /** Media de los últimos 30 días (con hoy); null con menos de 5 mediciones. */
  month: { avg: number; n: number } | null;
  /** Tu rango normal en ms (null hasta tener `HRV_PROVISIONAL_MIN` mediciones). */
  range: { low: number; high: number } | null;
  /** Pulso de hoy, tu media de 14 días y la diferencia (null si falta alguno). */
  hr: { today: number | null; baseline: number | null; delta: number | null };
}

const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

function isoMinus(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() - days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function vsRange(value: number, range: { low: number; high: number } | null): HrvVs | null {
  if (!range) return null;
  return value < range.low ? 'bajo' : value > range.high ? 'alto' : 'normal';
}

/** Tu pulso en reposo medio de las últimas dos semanas (sin contar hoy); null si hay menos de 3 mediciones. */
export function restingHrBaseline(log: ReadinessCheck[] | undefined, todayIso: string, prefer?: HrvSource): number | null {
  const fromIso = isoMinus(todayIso, HR_BASELINE_DAYS);
  const values = sameSource(log ?? [], todayIso, prefer).filter((c) => c.restingHr !== undefined && c.date >= fromIso && c.date < todayIso).map((c) => c.restingHr as number);
  if (values.length < HR_BASELINE_MIN) return null;
  return Math.round(mean(values));
}

/** Dónde está tu HRV y tu pulso de hoy frente a tu rango y tu media, con lo que haya en el registro hasta `todayIso`. */
export function computeHrvStatus(log: ReadinessCheck[] | undefined, todayIso: string, prefer?: HrvSource): HrvStatus {
  const entries = sameSource(log ?? [], todayIso, prefer).filter((c) => c.date <= todayIso);
  const withHrv = entries.filter((c) => c.hrv !== undefined && c.hrv > 0);
  const todayCheck = entries.find((c) => c.date === todayIso);

  const windowFrom = isoMinus(todayIso, HRV_WINDOW_DAYS);
  const baseline = withHrv.filter((c) => c.date >= windowFrom && c.date < todayIso).map((c) => Math.log(c.hrv as number));
  let range: HrvStatus['range'] = null;
  if (baseline.length >= HRV_PROVISIONAL_MIN) {
    const mu = mean(baseline);
    const sd = Math.max(HRV_MIN_SD, Math.sqrt(mean(baseline.map((v) => (v - mu) ** 2))));
    range = { low: Math.round(Math.exp(mu - HRV_BAND_SD * sd)), high: Math.round(Math.exp(mu + HRV_BAND_SD * sd)) };
  }

  const todayRmssd = todayCheck?.hrv;
  const today = todayRmssd !== undefined ? { rmssd: todayRmssd, score: hrvScore(todayRmssd), vs: vsRange(todayRmssd, range) } : null;

  const weekFrom = isoMinus(todayIso, 6);
  const weekValues = withHrv.filter((c) => c.date >= weekFrom).map((c) => Math.log(c.hrv as number));
  const weekAvg = weekValues.length >= HRV_WEEK_MIN ? Math.round(Math.exp(mean(weekValues))) : null;
  const week = weekAvg !== null ? { avg: weekAvg, n: weekValues.length, vs: vsRange(weekAvg, range) } : null;

  const monthFrom = isoMinus(todayIso, 29);
  const monthValues = withHrv.filter((c) => c.date >= monthFrom).map((c) => Math.log(c.hrv as number));
  const month = monthValues.length >= HRV_MONTH_MIN ? { avg: Math.round(Math.exp(mean(monthValues))), n: monthValues.length } : null;

  const hrToday = todayCheck?.restingHr ?? null;
  const hrBase = restingHrBaseline(entries, todayIso, prefer);
  const hr = { today: hrToday, baseline: hrBase, delta: hrToday !== null && hrBase !== null ? hrToday - hrBase : null };

  const state: HrvStatus['state'] = range ? 'listo' : withHrv.length > 0 ? 'reuniendo' : 'sin-datos';
  const n = withHrv.filter((c) => c.date >= windowFrom).length;
  return { state, provisional: range !== null && baseline.length < HRV_NEEDED, n, needed: HRV_NEEDED, today, week, month, range, hr };
}

/** Dónde cae tu HRV frente a tu rango: la media de 7 días si la hay y si no la medición de hoy (null sin rango). */
export function hrvVsNow(status: HrvStatus): HrvVs | null {
  if (status.state !== 'listo') return null;
  return status.week?.vs ?? status.today?.vs ?? null;
}

/**
 * El `hrvVs` que se guarda en el check-in y que pesa en la carga y en el semáforo: solo con el rango completo. Con el rango
 * provisional no se guarda nada (el taper de la competición sí lo lee, con `hrvVsNow`).
 */
export function hrvVsOf(status: HrvStatus): HrvVs | undefined {
  if (status.state !== 'listo' || status.provisional) return undefined;
  return hrvVsNow(status) ?? undefined;
}

export interface HrvPart {
  /** Puntos que HRV y pulso restan a la nota de preparación (0 hasta tener rango). */
  penalty: number;
  hrvPenalty: number;
  hrPenalty: number;
  status: HrvStatus;
  /** Una línea con el porqué ("" si no hay ninguna medición). */
  detail: string;
}

const HRV_PENALTY_WEEK = 6;
const HRV_PENALTY_TODAY_EXTRA = 2;
const HRV_PENALTY_TODAY_ONLY = 3;
const HRV_PENALTY_MAX = 10;

/**
 * Lo que HRV y pulso restan a la nota de hoy (nunca suman: un HRV alto no significa estar mejor). Con la media de 7 días por
 * debajo de tu rango resta 6, y 2 más si hoy también cae por debajo; una medición baja suelta, con la semana normal, resta 3.
 * El pulso 5 ppm por encima de tu media resta 2, y 8 o más, 3 (tiene su propia media de 14 días, con 3 mediciones). Tope 10.
 * Sin rango de HRV, la HRV no resta nada; con el rango provisional, la mitad.
 */
export function computeHrvPart(log: ReadinessCheck[] | undefined, todayIso: string): HrvPart {
  const status = computeHrvStatus(log, todayIso);
  // El pulso tiene su propia media (3 mediciones), así que resta aunque la HRV aún esté reuniendo datos.
  const delta = status.hr.delta;
  const hrPenalty = delta !== null && delta >= HR_VERY_HIGH_DELTA ? 3 : delta !== null && delta >= HR_HIGH_DELTA ? 2 : 0;
  const pulse = status.hr.today !== null ? `pulso ${status.hr.today}${status.hr.baseline !== null ? ` (tu media ${status.hr.baseline})` : ''}` : null;

  if (status.state !== 'listo') {
    const parts: string[] = [];
    if (status.state === 'reuniendo') {
      parts.push(
        status.n >= HRV_PROVISIONAL_MIN
          ? 'Mañana ya tendrás un rango provisional de HRV'
          : `Llevas ${status.n} de ${HRV_PROVISIONAL_MIN} mediciones para un primer rango de HRV (${status.needed} para el completo)`,
      );
    }
    if (pulse) parts.push(pulse.charAt(0).toUpperCase() + pulse.slice(1));
    return { penalty: hrPenalty, hrvPenalty: 0, hrPenalty, status, detail: parts.length > 0 ? `${parts.join(' · ')}.` : '' };
  }

  let hrvPenalty = 0;
  if (status.week?.vs === 'bajo') hrvPenalty = HRV_PENALTY_WEEK + (status.today?.vs === 'bajo' ? HRV_PENALTY_TODAY_EXTRA : 0);
  else if (status.today?.vs === 'bajo') hrvPenalty = HRV_PENALTY_TODAY_ONLY;
  // Con el rango provisional (menos de 14 mediciones) la HRV resta la mitad: orienta, no manda.
  if (status.provisional) hrvPenalty = Math.round(hrvPenalty / 2);
  const penalty = Math.min(HRV_PENALTY_MAX, hrvPenalty + hrPenalty);

  const range = status.range!;
  const parts: string[] = [];
  if (status.today) parts.push(`HRV ${status.today.rmssd} ms (${VS_WORD[status.today.vs ?? 'normal']})`);
  if (status.week) parts.push(`media de 7 días ${status.week.avg} ms`);
  parts.push(`rango normal ${range.low}–${range.high} ms${status.provisional ? ' (provisional)' : ''}`);
  if (pulse) parts.push(pulse);
  return { penalty, hrvPenalty, hrPenalty, status, detail: `${parts.join(' · ')}.` };
}

export const VS_WORD: Record<HrvVs, string> = { bajo: 'por debajo de tu rango', normal: 'dentro de tu rango', alto: 'por encima de tu rango' };
