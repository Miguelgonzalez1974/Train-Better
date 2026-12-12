import type { AthleteProfile, DailySession, SessionHistoryEntry, WodHeartRecord } from '../../data/athlete/types';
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

/** Lo mínimo de una fila del día para emparejarle un pulso. */
export interface PulseTarget {
  id: string;
  kind: 'sesion' | 'programa' | 'libre' | 'descanso' | 'movilidad';
  name: string;
  detail?: string;
  /** Hora de inicio en horas («13,5»); null si no se sabe. */
  start: number | null;
  minutes: number;
  done: boolean;
}

/** Cuánto se aleja, como mucho, el inicio de un pulso del de un entreno para darlo por suyo cuando no hay nombre que lo diga. */
const PULSE_NEAR_HOURS = 1.5;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * A qué entreno del día pertenece cada pulso grabado: por el nombre (el del cronómetro o el del WOD), si no por la hora y, si solo hubo un
 * entreno, a ese. Devuelve el id de la fila de cada pulso (`startedAt`) y deja fuera los que no se pueden emparejar. Puro.
 */
export function assignPulse(records: WodHeartRecord[], targets: PulseTarget[], wodLabels: string[]): Map<number, string> {
  const trained = targets.filter((t) => t.done && t.kind !== 'descanso' && t.kind !== 'movilidad');
  const out = new Map<number, string>();
  for (const r of records) {
    const label = r.label ?? r.origin;
    const clock = r.startedAt > 1e12 ? new Date(r.startedAt) : null;
    const hour = clock ? clock.getHours() + clock.getMinutes() / 60 : null;
    const byName = label ? trained.find((t) => same(t.name, label) || (t.detail ? same(t.detail, label) : false)) : undefined;
    const isWod = label !== undefined && wodLabels.some((w) => same(w, label));
    const session = trained.find((t) => t.kind === 'sesion');
    const byHour =
      hour === null
        ? undefined
        : trained
            .filter((t) => t.start !== null && Math.abs(t.start - hour) <= PULSE_NEAR_HOURS)
            .sort((a, b) => Math.abs((a.start as number) - hour) - Math.abs((b.start as number) - hour))[0];
    const only = trained.length === 1 ? trained[0] : undefined;
    const pick = byName ?? (isWod ? session : undefined) ?? byHour ?? (label === undefined || label === 'Cronómetro' ? only : undefined);
    if (pick) out.set(r.startedAt, pick.id);
  }
  return out;
}
