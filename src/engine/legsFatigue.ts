/**
 * LAS PIERNAS DE AYER: una carrera, una bici o un entreno de equipo duros del día anterior dejan las piernas cargadas; el coach las trata como
 * agujetas fuertes de las piernas por un día (el WOD evita sentadillas, zancadas, saltos e impacto; la fuerza de piernas lleva una serie menos y
 * el accesorio de piernas se recorta). Solo los casos claros y solo piernas: lo demás (fuerza libre, clase de CrossFit, entreno suave) no se
 * toca, porque no se sabe qué músculos trabajó. Puro.
 */
import type { AthleteProfile, ReadinessCheck, SessionHistoryEntry, WorkoutKind } from '../data/athlete/types';
import { addDaysIso } from './periodization';

/** Desde qué RPE un entreno de resistencia cuenta como duro; con 75 min o más basta un punto menos. */
export const LEGS_HARD_RPE = 7;
export const LEGS_LONG_MINUTES = 75;

type Zones = NonNullable<ReadinessCheck['soreZones']>;

const KIND_LABEL: Partial<Record<WorkoutKind, string>> = { running: 'corriste', bici: 'hiciste bici', equipo: 'hiciste el entreno de equipo' };
/** Los títulos que pone «Hice otra cosa» a un registro sin nombre propio. */
const CUSTOM_KIND: Record<string, WorkoutKind> = { Running: 'running', Bici: 'bici', 'Entreno de equipo': 'equipo' };

/** Las zonas que carga cada tipo: la bici, los muslos; correr o jugar, muslos y gemelos. */
const ZONES_OF: Partial<Record<WorkoutKind, (keyof Zones)[]>> = {
  running: ['muslo-i', 'muslo-d', 'gemelo-i', 'gemelo-d'],
  equipo: ['muslo-i', 'muslo-d', 'gemelo-i', 'gemelo-d'],
  bici: ['muslo-i', 'muslo-d'],
};

const isHard = (rpe: number, minutes: number) => rpe >= LEGS_HARD_RPE || (rpe >= LEGS_HARD_RPE - 1 && minutes >= LEGS_LONG_MINUTES);

export interface LegsFatigue {
  zones: Zones;
  /** Qué pasó ayer, para el «por qué» («Ayer corriste fuerte (RPE 8, 45 min)»). */
  what: string;
}

/**
 * Lo que dejó el día anterior en las piernas, o null. Mira los entrenos añadidos a mano y los «hice otra cosa» sin nombre propio (los
 * que tienen otro nombre no se reconocen).
 */
export function legsFatigueFromYesterday(
  profile: Pick<AthleteProfile, 'workouts' | 'sessionCache'>,
  history: Pick<SessionHistoryEntry, 'date' | 'rpe' | 'durationMin'>[],
  dateIso: string,
): LegsFatigue | null {
  const yesterday = addDaysIso(dateIso, -1);
  const seen: { kind: WorkoutKind; rpe: number; minutes: number }[] = (profile.workouts ?? [])
    .filter((w) => w.date === yesterday)
    .map((w) => ({ kind: w.kind, rpe: w.rpe, minutes: w.minutes }));
  const custom = profile.sessionCache?.[yesterday];
  const customKind = custom?.source === 'custom' && custom.customTitle ? CUSTOM_KIND[custom.customTitle] : undefined;
  const entry = customKind ? history.find((h) => h.date === yesterday) : undefined;
  if (customKind && entry) seen.push({ kind: customKind, rpe: entry.rpe, minutes: entry.durationMin });

  const hard = seen.filter((s) => ZONES_OF[s.kind] && isHard(s.rpe, s.minutes));
  if (hard.length === 0) return null;
  const zones: Zones = {};
  for (const s of hard) for (const z of ZONES_OF[s.kind] ?? []) zones[z] = 2;
  const worst = hard.reduce((a, b) => (b.rpe * b.minutes > a.rpe * a.minutes ? b : a));
  return { zones, what: `${KIND_LABEL[worst.kind]} fuerte (RPE ${String(worst.rpe).replace('.', ',')}, ${Math.round(worst.minutes)} min)` };
}

/** Las agujetas del check-in y las que supone el día anterior, juntas: gana el nivel más alto de cada zona. */
export function withLegsFatigue(sore: ReadinessCheck['soreZones'], legs: LegsFatigue | null): ReadinessCheck['soreZones'] {
  if (!legs) return sore;
  const out: Zones = { ...(sore ?? {}) };
  for (const [z, level] of Object.entries(legs.zones) as [keyof Zones, 1 | 2][]) out[z] = Math.max(out[z] ?? 0, level) as 1 | 2;
  return out;
}
