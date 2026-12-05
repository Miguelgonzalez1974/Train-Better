import type { AthleteProfile, ReadinessCheck, SessionHistoryEntry } from '../data/athlete/types';
import { computeHrvStatus, hrvLogWith, hrvVsOf } from './hrv';
import { computeReadinessLearning, learnedScoreShift } from './readinessLearning';
import type { StrapNight } from './strapNights';

/**
 * Completar solo el check-in ya guardado: a veces la pulsera manda el pulso (o la HRV) después de que lo hayas cerrado. Se añade únicamente
 * la medida que falta; lo que hay no se pisa, una medición tuya de otro método no se mezcla y las horas de sueño no se tocan.
 */

/** Si a ese check-in le falta la HRV o el pulso y se le puede añadir lo de la pulsera. */
export function lacksStrapMeasure(check: ReadinessCheck): boolean {
  if (check.hrv !== undefined && check.restingHr !== undefined) return false;
  return !(check.hrvSource === undefined && (check.hrv !== undefined || check.restingHr !== undefined));
}

/** El check-in de la noche `night.date` con lo que le faltaba; null si no hay check-in o no hay nada que añadir. */
export function toppedUpCheck(profile: AthleteProfile, history: SessionHistoryEntry[], night: StrapNight): ReadinessCheck | null {
  const log = profile.readinessLog ?? [];
  const check = log.find((c) => c.date === night.date);
  if (!check || !lacksStrapMeasure(check)) return null;
  const added = {
    ...(check.hrv === undefined && night.hrv !== undefined ? { hrv: night.hrv } : {}),
    ...(check.restingHr === undefined && night.restingHr !== undefined ? { restingHr: night.restingHr } : {}),
  };
  if (Object.keys(added).length === 0) return null;

  // Lo que se calcula de la medición se rehace con ella, igual que al guardar la tarjeta.
  const { hrvVs: _vs, learnedShift: _shift, ...rest } = check;
  const next: ReadinessCheck = { ...rest, ...added, hrvSource: 'pulsera' };
  const others = log.filter((c) => c.date !== night.date);
  const hrvVs = hrvVsOf(computeHrvStatus(hrvLogWith([...others, next], profile.hrvHistory), night.date));
  if (hrvVs) next.hrvVs = hrvVs;
  const learned = learnedScoreShift(next, computeReadinessLearning(others, history));
  if (learned.shift !== 0) next.learnedShift = learned.shift;
  return next;
}
