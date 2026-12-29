/**
 * LA TENDENCIA DE LA RECUPERACIÓN DEL PULSO: ¿las últimas bajadas de pulso (`WodHeartRecord.recovery`) están por debajo de tu media de antes?
 * Una recuperación que se queda corta varias veces seguidas puede ser cansancio acumulado. SOLO INFORMA: no entra en la energía, la
 * preparación ni la dosis del día. Calor, café o mal sueño también la bajan, y una pulsera óptica mide con ruido, así que hace falta un patrón
 * (varias medidas seguidas y un hueco claro), y solo se comparan entrenos duros entre sí. Puro.
 */
import type { WodHeartRecord } from '../data/athlete/types';
import { addDaysIso } from './periodization';

/** Cuántas de las últimas medidas forman «lo reciente», y cuántas anteriores hacen falta para tener «lo de siempre». */
export const TREND_RECENT = 3;
export const TREND_MIN_BASELINE = 3;
export const TREND_BASELINE_OF = 8;
/** Lo reciente tiene que caer dentro de estos días para contar. */
export const TREND_WINDOW_DAYS = 10;
/** Solo cuentan los entrenos con al menos esto en zonas 4-5: tras uno suave la bajada es pequeña por sí sola. */
export const TREND_MIN_HARD_SEC = 60;
/** El hueco mínimo para hablar de cambio: 4 pulsaciones o el 20 % de tu media, lo que sea mayor. */
const GAP_MIN = 4;
const GAP_SHARE = 0.2;

export type TrendState = 'baja' | 'estable' | 'sube';

export interface RecoveryTrend {
  state: TrendState;
  /** La mediana de las últimas bajadas y la media de las anteriores (en pulsaciones). */
  recent: number;
  baseline: number;
  /** Cuántas medidas anteriores entran en `baseline`. */
  n: number;
  /** Cuándo arrancaron los entrenos que forman «lo reciente», para señalarlos en las barras. */
  recentAt: number[];
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
/** La mediana: un solo mal día entre las últimas no la mueve. */
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

/** ¿Un registro vale para comparar? Medido, sin borrar y de un entreno duro. */
function usable(r: WodHeartRecord): boolean {
  return !r.deleted && r.recovery !== undefined && r.recovery > 0 && (r.zones[3] ?? 0) + (r.zones[4] ?? 0) >= TREND_MIN_HARD_SEC;
}

/** La tendencia de tu recuperación hasta `todayIso`; null sin suficientes medidas (3 recientes y 3 anteriores) o con las recientes ya antiguas. */
export function recoveryTrend(log: WodHeartRecord[] | undefined, todayIso: string): RecoveryTrend | null {
  const all = (log ?? []).filter((r) => r.date <= todayIso && usable(r)).sort((a, b) => a.startedAt - b.startedAt);
  if (all.length < TREND_RECENT + TREND_MIN_BASELINE) return null;
  const recentRecords = all.slice(-TREND_RECENT);
  if (recentRecords[0].date < addDaysIso(todayIso, -TREND_WINDOW_DAYS)) return null;
  const before = all.slice(0, -TREND_RECENT).slice(-TREND_BASELINE_OF);
  const recent = Math.round(median(recentRecords.map((r) => r.recovery as number)));
  const baseline = Math.round(mean(before.map((r) => r.recovery as number)));
  const gap = Math.max(GAP_MIN, Math.round(baseline * GAP_SHARE));
  const state: TrendState = recent <= baseline - gap ? 'baja' : recent >= baseline + gap ? 'sube' : 'estable';
  return { state, recent, baseline, n: before.length, recentAt: recentRecords.map((r) => r.startedAt) };
}

/** La frase para el Análisis. */
export function recoveryTrendLine(t: RecoveryTrend): string {
  if (t.state === 'baja') return `Tus últimas ${TREND_RECENT} bajadas (−${t.recent}) están por debajo de tu media (−${t.baseline}): puede ser cansancio acumulado.`;
  if (t.state === 'sube') return `Tus últimas ${TREND_RECENT} bajadas (−${t.recent}) están por encima de tu media (−${t.baseline}): recuperas mejor.`;
  return `Tus últimas ${TREND_RECENT} bajadas (−${t.recent}) van como tu media (−${t.baseline}).`;
}

/** La línea para el «por qué» de la sesión de hoy: solo cuando la recuperación lleva unas medidas por debajo; si no, null. */
export function recoveryTrendReason(t: RecoveryTrend | null): string | null {
  return t?.state === 'baja'
    ? `Tu pulso baja menos de lo habitual tras entrenar duro (−${t.recent} en las últimas ${TREND_RECENT} frente a −${t.baseline} de media): puede ser cansancio acumulado. Solo es una pista; mira cómo llegas.`
    : null;
}
