import type { AthleteProfile, ReadinessCheck, SessionHistoryEntry } from '../data/athlete/types';
import { computeHrvStatus, hrvLogWith, hrvVsOf } from './hrv';
import { sleepLevelOf } from './morningCheckIn';
import { computeReadinessLearning, learnedScoreShift } from './readinessLearning';
import type { StrapNight } from './strapNights';

/**
 * Completar solo el check-in ya guardado: a veces la pulsera manda la noche (o solo el pulso) después de que lo hayas cerrado. Se añade únicamente
 * lo que falta —horas de sueño, HRV o pulso—; lo que hay (lo que escribiste tú) no se pisa, y una medición tuya de otro método no se mezcla.
 */

/** Si en ese check-in ya hay una medición tuya de otro método, la de la pulsera no se le añade. */
const ownMeasure = (check: ReadinessCheck) => check.hrvSource === undefined && (check.hrv !== undefined || check.restingHr !== undefined);

/** Si a ese check-in le faltan las horas de sueño, la HRV o el pulso y se le puede añadir lo de la pulsera. */
export function lacksStrapMeasure(check: ReadinessCheck): boolean {
  if (check.sleepHours === undefined) return true;
  if (check.hrv !== undefined && check.restingHr !== undefined) return false;
  return !ownMeasure(check);
}

/** El check-in de la noche `night.date` con lo que le faltaba; null si no hay check-in o no hay nada que añadir. */
export function toppedUpCheck(profile: AthleteProfile, history: SessionHistoryEntry[], night: StrapNight): ReadinessCheck | null {
  const log = profile.readinessLog ?? [];
  const check = log.find((c) => c.date === night.date);
  if (!check || !lacksStrapMeasure(check)) return null;
  const measures = ownMeasure(check)
    ? {}
    : {
        ...(check.hrv === undefined && night.hrv !== undefined ? { hrv: night.hrv } : {}),
        ...(check.restingHr === undefined && night.restingHr !== undefined ? { restingHr: night.restingHr } : {}),
      };
  const hours = check.sleepHours === undefined ? night.sleepHours : undefined;
  if (Object.keys(measures).length === 0 && hours === undefined) return null;

  // Lo que se calcula de la medición se rehace con ella, igual que al guardar la tarjeta.
  const { hrvVs: _vs, learnedShift: _shift, ...rest } = check;
  const next: ReadinessCheck = { ...rest, ...measures, ...(Object.keys(measures).length > 0 ? { hrvSource: 'pulsera' as const } : {}) };
  if (hours !== undefined) {
    next.sleepHours = hours;
    // El eje «sueño» se rehace con las horas, igual que al guardar la tarjeta.
    next.sleep = sleepLevelOf(hours, next.sleepQuality) ?? next.sleep;
  }
  const others = log.filter((c) => c.date !== night.date);
  const hrvVs = hrvVsOf(computeHrvStatus(hrvLogWith([...others, next], profile.hrvHistory), night.date));
  if (hrvVs) next.hrvVs = hrvVs;
  const learned = learnedScoreShift(next, computeReadinessLearning(others, history));
  if (learned.shift !== 0) next.learnedShift = learned.shift;
  return next;
}
