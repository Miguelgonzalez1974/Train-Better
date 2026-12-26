/**
 * Activar y desactivar la Temporada 2027. Activarla no cambia nada de lo que entrenas antes del 4 de enero: el macro y los programas de
 * ahora se recortan al día 3, y desde el 4 manda el macro escrito de antemano. Se guarda copia de lo anterior para poder volver.
 */

import type { AthleteProfile } from '../data/athlete/types';
import { addDaysIso } from './periodization';
import { keepSessionRecords } from './seasonSetup';
import { TEMPORADA_END, TEMPORADA_ID, TEMPORADA_START } from './temporada2027';

export interface TemporadaBackup {
  macrocycles: AthleteProfile['macrocycles'];
  strengthPrograms: NonNullable<AthleteProfile['strengthPrograms']>;
  trainingDaysPerWeek: AthleteProfile['trainingDaysPerWeek'];
}

export function isTemporadaActive(profile: Pick<AthleteProfile, 'macrocycles'>): boolean {
  return profile.macrocycles.some((m) => m.plan === TEMPORADA_ID);
}

export function backupBeforeTemporada(profile: AthleteProfile): TemporadaBackup {
  return { macrocycles: profile.macrocycles, strengthPrograms: profile.strengthPrograms ?? [], trainingDaysPerWeek: profile.trainingDaysPerWeek };
}

/** Lo ya preparado desde `fromIso` se descarta para generarlo de nuevo; lo de hoy, si ya lo entrenaste, no se toca. */
function dropPrepared(profile: AthleteProfile, fromIso: string, todayIso: string): Pick<AthleteProfile, 'sessionCache' | 'weeklyLocks' | 'regenVariants'> {
  const trainedToday = (profile.trainingDatesLog ?? []).includes(todayIso);
  const keep = <T>(record: Record<string, T> | undefined) => keepSessionRecords(record, fromIso, trainedToday && fromIso === todayIso);
  return { sessionCache: keep(profile.sessionCache), weeklyLocks: keep(profile.weeklyLocks), regenVariants: keep(profile.regenVariants) };
}

/** Lo que dura más allá del comienzo se corta el día antes; lo que empezaba dentro se quita. */
function cutAtStart<T extends { startDate: string; endDate: string }>(items: T[]): T[] {
  return items.flatMap((x) => {
    if (x.endDate < TEMPORADA_START) return [x];
    if (x.startDate >= TEMPORADA_START) return [];
    return [{ ...x, endDate: addDaysIso(TEMPORADA_START, -1) }];
  });
}

export function activateTemporada(profile: AthleteProfile, todayIso: string): AthleteProfile {
  if (isTemporadaActive(profile)) return profile;
  const fromIso = todayIso > TEMPORADA_START ? todayIso : TEMPORADA_START;
  return {
    ...profile,
    macrocycles: [...cutAtStart(profile.macrocycles), { id: TEMPORADA_ID, label: 'Temporada 2027', startDate: TEMPORADA_START, endDate: TEMPORADA_END, plan: TEMPORADA_ID }],
    ...(profile.strengthPrograms ? { strengthPrograms: cutAtStart(profile.strengthPrograms) } : {}),
    trainingDaysPerWeek: 6,
    ...dropPrepared(profile, fromIso, todayIso),
  };
}

export function deactivateTemporada(profile: AthleteProfile, backup: TemporadaBackup | null, todayIso: string): AthleteProfile {
  return {
    ...profile,
    macrocycles: backup ? backup.macrocycles : profile.macrocycles.filter((m) => m.plan !== TEMPORADA_ID),
    ...(backup ? { strengthPrograms: backup.strengthPrograms, trainingDaysPerWeek: backup.trainingDaysPerWeek } : {}),
    ...dropPrepared(profile, todayIso, todayIso),
  };
}
