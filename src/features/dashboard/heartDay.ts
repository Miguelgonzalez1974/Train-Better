import type { AthleteProfile, DailySession, SessionHistoryEntry } from '../../data/athlete/types';
import { wodResultsOf } from '../../engine/wodScoring';
import { wodLabelsOf } from '../planificacion/wodHeartLabels';

/** Los entreno de WOD de un día, por su nombre: el anotado, el de hoy o el que había previsto. Sirve para ponerle nombre a su pulso. */
export function dayWodLabels(profile: AthleteProfile, history: SessionHistoryEntry[], dayIso: string, today: DailySession | null): string[] {
  const entry = history.find((h) => h.date === dayIso);
  const blocks = entry?.wodBlocks ?? (today?.date === dayIso ? today.blocks : profile.sessionCache?.[dayIso]?.blocks);
  return Object.values(wodLabelsOf(blocks));
}

/** El resultado anotado de cada WOD de un día, por el nombre del entreno («60 reps Rx», «12:30 escalado»): lo que se enseña en la fila de su pulso en vez de la hora. */
export function dayWodResults(history: SessionHistoryEntry[], dayIso: string): Record<string, string> {
  const entry = history.find((h) => h.date === dayIso);
  if (!entry) return {};
  const labels = wodLabelsOf(entry.wodBlocks);
  const out: Record<string, string> = {};
  for (const { part, result } of wodResultsOf(entry)) {
    const label = labels[part];
    if (!label) continue;
    out[label] = [result.value, entry.freeWod ? '' : entry.rxOrScaled === 'rx' ? 'Rx' : 'escalado'].filter(Boolean).join(' ');
  }
  return out;
}
