import type { AthleteProfile, DailySession, SessionHistoryEntry } from '../../data/athlete/types';
import { wodLabelsOf } from '../planificacion/wodHeartLabels';

/** Los entreno de WOD de un día, por su nombre: el anotado, el de hoy o el que había previsto. Sirve para ponerle nombre a su pulso. */
export function dayWodLabels(profile: AthleteProfile, history: SessionHistoryEntry[], dayIso: string, today: DailySession | null): string[] {
  const entry = history.find((h) => h.date === dayIso);
  const blocks = entry?.wodBlocks ?? (today?.date === dayIso ? today.blocks : profile.sessionCache?.[dayIso]?.blocks);
  return Object.values(wodLabelsOf(blocks));
}
