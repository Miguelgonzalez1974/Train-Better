import type { AthleteProfile, HrvHistoryEntry } from '../data/athlete/types';
import type { CardAnswers } from './morningCheckIn';

/** Lo que mide la pulsera de una noche (fechada el día en que te levantas). */
export interface StrapNight {
  date: string;
  sleepHours?: number;
  /** rMSSD en ms. */
  hrv?: number;
  restingHr?: number;
}

/** Rellena la tarjeta de la mañana con la noche de la pulsera: solo lo que esté sin contestar; nunca pisa lo que ya hay. */
export function fillFromNight(answers: CardAnswers, night: StrapNight): CardAnswers {
  const out = { ...answers };
  if (out.hours === undefined && night.sleepHours !== undefined) out.hours = night.sleepHours;
  // Si ya hay una medición tuya (de otro método), no se le mezcla nada de la pulsera.
  const own = answers.hrvSource === undefined && (answers.hrv !== undefined || answers.restingHr !== undefined);
  if (own) return out;
  if (out.hrv === undefined && night.hrv !== undefined) {
    out.hrv = night.hrv;
    out.hrvSource = 'pulsera';
  }
  if (out.restingHr === undefined && night.restingHr !== undefined) {
    out.restingHr = night.restingHr;
    out.hrvSource = 'pulsera';
  }
  return out;
}

/**
 * Las noches anteriores de la pulsera, guardadas en el historial de HRV para que el rango se forme aunque un día no hagas el check-in. Lo que
 * cargaste a mano de otro método no se toca. Devuelve la misma lista si no cambia nada.
 */
export function withStrapNights(history: HrvHistoryEntry[] | undefined, nights: StrapNight[], todayIso: string): HrvHistoryEntry[] | undefined {
  const byDate = new Map((history ?? []).map((h) => [h.date, h]));
  let changed = false;
  for (const night of nights) {
    if (night.date >= todayIso || night.hrv === undefined) continue;
    const old = byDate.get(night.date);
    if (old && old.source !== 'pulsera') continue;
    if (old && old.hrv === night.hrv && old.restingHr === night.restingHr) continue;
    byDate.set(night.date, { date: night.date, hrv: night.hrv, ...(night.restingHr !== undefined ? { restingHr: night.restingHr } : {}), source: 'pulsera' });
    changed = true;
  }
  return changed ? [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)) : history;
}

/**
 * Si el atleta ha llegado a recibir datos de la pulsera (en cualquiera de sus aparatos: esto sí se sincroniza, la clave no). Sirve para avisar cuando en
 * este móvil la conexión se ha perdido, en vez de callarse y dejar el check-in sin rellenar.
 */
export function usedStrap(profile: Pick<AthleteProfile, 'readinessLog' | 'hrvHistory'>): boolean {
  return (profile.readinessLog ?? []).some((c) => c.hrvSource === 'pulsera') || (profile.hrvHistory ?? []).some((h) => h.source === 'pulsera');
}
