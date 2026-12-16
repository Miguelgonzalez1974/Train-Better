import type { AthleteProfile } from '../../data/athlete/types';
import { usedStrap } from '../../engine/strapNights';
import { isStrapMuted, loadIntervals } from '../../lib/intervals';

/** La pulsera en este móvil: conectada (la clave está aquí) o perdida (la usaba y ya no está, sin haberla quitado él). */
export type StrapLink = 'connected' | 'lost';

/** null si no se usa la pulsera: no hay nada que contar. No pregunta a Intervals, así que no dice si la noche ha llegado. */
export function strapLink(profile: Pick<AthleteProfile, 'readinessLog' | 'hrvHistory'>): StrapLink | null {
  if (loadIntervals()) return 'connected';
  return usedStrap(profile) && !isStrapMuted() ? 'lost' : null;
}
