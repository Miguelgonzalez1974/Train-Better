/**
 * CÓMO VAS DE RECUPERACIÓN HOY, en una nota (Buena / Normal / Baja) con las pistas que la sostienen: tu pulso en reposo frente a tu media, tu HRV frente
 * a tu rango, cuánto bajas el pulso tras entrenar y si las últimas bajadas van flojas, más las piernas de ayer. Solo INFORMA: no entra en la energía ni
 * cambia lo que programa el coach. Cada señal en contra resta un escalón (una: Normal; dos o más: Baja); sin ninguna medida no hay nota. Puro.
 */
import type { AthleteProfile, SessionHistoryEntry } from '../data/athlete/types';
import { legsFatigueFromYesterday } from './legsFatigue';
import { recoveryAverage, recoveryBand, recoveryVsAverage, RECOVERY_LABEL } from './heartRecovery';
import { computeHrvStatus, hrvLogWith, hrvVsNow, type HrvVs } from './hrv';
import { addDaysIso } from './periodization';
import { recoveryTrend } from './recoveryTrend';

export type RecoveryNowBand = 'buena' | 'normal' | 'baja';
export const RECOVERY_NOW_LABEL: Record<RecoveryNowBand, string> = { buena: 'Buena', normal: 'Normal', baja: 'Baja' };

/** El pulso en reposo tantas ppm por encima de tu media cuenta como señal en contra (el mismo umbral que el Escáner). */
export const PULSE_UP_BAD = 5;
/** La última bajada de pulso solo se enseña si es de las últimas dos semanas. */
const DROP_DAYS = 14;

export interface RecoveryRow {
  label: string;
  value: string;
  tone: 'good' | 'warn' | 'plain';
}

export interface RecoveryNow {
  band: RecoveryNowBand;
  /** La línea pequeña de la tarjeta («pulso en reposo normal · bajas 28 ppm»). */
  summary: string;
  rows: RecoveryRow[];
  /** El pulso en reposo y el HRV de hoy, para sus cuadros; null sin medida. */
  hr: { bpm: number; delta: number | null; warn: boolean } | null;
  hrv: { ms: number; warn: boolean } | null;
}

const HRV_WORD: Record<HrvVs, string> = { bajo: 'bajo', normal: 'normal', alto: 'alto' };

export function recoveryNow(profile: AthleteProfile, history: SessionHistoryEntry[], todayIso: string): RecoveryNow | null {
  const rows: RecoveryRow[] = [];
  const pieces: string[] = [];
  let bad = 0;
  let signals = 0;

  const status = computeHrvStatus(hrvLogWith(profile.readinessLog, profile.hrvHistory), todayIso);

  const { today: hrToday, delta } = status.hr;
  if (hrToday !== null) {
    signals += 1;
    if (delta === null) {
      rows.push({ label: 'Pulso en reposo', value: `${hrToday} ppm`, tone: 'plain' });
      pieces.push(`pulso en reposo ${hrToday} ppm`);
    } else if (delta >= PULSE_UP_BAD) {
      bad += 1;
      rows.push({ label: 'Pulso en reposo', value: `${hrToday} ppm · ${delta} más que tu media`, tone: 'warn' });
      pieces.push(`pulso en reposo +${delta}`);
    } else {
      const same = Math.abs(delta) <= 2;
      rows.push({ label: 'Pulso en reposo', value: `${hrToday} ppm · ${same ? 'como tu media' : delta > 0 ? `${delta} más que tu media` : `${Math.abs(delta)} menos que tu media`}`, tone: 'good' });
      pieces.push(same ? 'pulso en reposo normal' : `pulso en reposo ${delta > 0 ? '+' : '−'}${Math.abs(delta)}`);
    }
  }

  const vs = hrvVsNow(status);
  if (status.today) {
    signals += 1;
    if (vs === 'bajo') bad += 1;
    rows.push({ label: 'HRV', value: `${status.today.rmssd} ms${vs ? ` · ${HRV_WORD[vs]}` : ''}`, tone: vs === 'bajo' ? 'warn' : vs ? 'good' : 'plain' });
    if (vs === 'bajo') pieces.push('HRV bajo');
  }

  const recent = (profile.wodHeartLog ?? [])
    .filter((r) => !r.deleted && r.recovery !== undefined && r.date <= todayIso && r.date >= addDaysIso(todayIso, -DROP_DAYS))
    .sort((a, b) => a.startedAt - b.startedAt);
  const last = recent[recent.length - 1];
  if (last && last.recovery !== undefined) {
    signals += 1;
    const band = recoveryBand(last.recovery);
    const vsUsual = recoveryVsAverage(last.recovery, recoveryAverage(profile.wodHeartLog, last));
    rows.push({ label: 'Bajada tras entrenar', value: `−${last.recovery} · ${RECOVERY_LABEL[band].toLowerCase()}${vsUsual ? ` · ${vsUsual}` : ''}`, tone: band === 'poca' ? 'warn' : 'good' });
    pieces.push(`bajas ${last.recovery} ppm`);
  }

  const trend = recoveryTrend(profile.wodHeartLog, todayIso);
  if (trend) {
    signals += 1;
    if (trend.state === 'baja') bad += 1;
    rows.push({ label: 'Últimas bajadas', value: `${trend.state === 'baja' ? 'por debajo de' : trend.state === 'sube' ? 'por encima de' : 'como'} tu media (−${trend.recent} frente a −${trend.baseline})`, tone: trend.state === 'baja' ? 'warn' : 'plain' });
  }

  if (signals === 0) return null;

  const legs = legsFatigueFromYesterday(profile, history, todayIso);
  if (legs) rows.push({ label: 'Piernas', value: `ayer ${legs.what}`, tone: 'warn' });

  const band: RecoveryNowBand = bad >= 2 ? 'baja' : bad === 1 ? 'normal' : 'buena';
  return {
    band,
    summary: pieces.slice(0, 2).join(' · ') || 'sin alertas',
    rows,
    hr: hrToday === null ? null : { bpm: hrToday, delta, warn: delta !== null && delta >= PULSE_UP_BAD },
    hrv: status.today ? { ms: status.today.rmssd, warn: vs === 'bajo' } : null,
  };
}
