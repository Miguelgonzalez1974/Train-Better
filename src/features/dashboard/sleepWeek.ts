import type { ReadinessCheck } from '../../data/athlete/types';
import { hoursText } from '../../engine/energy';
import { addDaysIso } from '../../engine/periodization';

/** Una noche de la última semana: las horas dormidas (null si ese día no se anotaron). */
export interface SleepNight {
  date: string;
  hours: number | null;
}

export interface SleepWeek {
  nights: SleepNight[];
  /** Cuántas de las 7 noches tienen horas. */
  count: number;
  /** La frase de la tendencia; null si no hay con qué comparar. */
  text: string | null;
}

/** Con menos noches que estas no se dibuja el gráfico: no cuenta nada. */
export const SLEEP_CHART_MIN_NIGHTS = 3;
/** Menos de esto es «lo habitual» y la frase no habla de diferencia. */
const SAME_MINUTES = 15;

/**
 * La noche de hoy y las seis anteriores, en horas, y una frase que compara la de anoche con la media de las otras. Las horas de anoche (`tonight`, las de la
 * pulsera o las del check-in) mandan sobre el registro. Puro: lo pinta `SleepMini`.
 */
export function sleepWeek(log: ReadinessCheck[], dayIso: string, tonight: number, netEnergy: number): SleepWeek {
  const nights: SleepNight[] = [];
  for (let back = 6; back >= 0; back--) {
    const date = addDaysIso(dayIso, -back);
    const hours = back === 0 ? tonight : log.find((c) => c.date === date)?.sleepHours ?? null;
    nights.push({ date, hours: hours !== null && hours > 0 ? hours : null });
  }
  const count = nights.filter((n) => n.hours !== null).length;
  const others = nights.slice(0, -1).filter((n) => n.hours !== null) as { date: string; hours: number }[];
  if (!(tonight > 0) || others.length < 2) return { nights, count, text: null };
  const avg = others.reduce((s, n) => s + n.hours, 0) / others.length;
  const minutes = Math.round(((tonight - avg) * 60) / 5) * 5;
  const gap =
    Math.abs(minutes) < SAME_MINUTES
      ? `Anoche dormiste ${hoursText(tonight)}, lo habitual: tu media de la semana es ${hoursText(avg)}.`
      : `Anoche dormiste ${Math.abs(minutes)} min ${minutes < 0 ? 'menos' : 'más'} que tu media de la semana (${hoursText(avg)}).`;
  const energy = netEnergy === 0 ? '' : netEnergy > 0 ? ` Te devolvió un ${netEnergy} % de energía.` : ` Te restó un ${Math.abs(netEnergy)} % de energía.`;
  return { nights, count, text: gap + energy };
}
