import type { DailySession, SkippedSession } from '../../data/athlete/types';
import { athleteRepository } from '../../data/athlete/athleteRepository';
import { withRestMarked, withRestUnmarked } from '../../engine/restDays';
import { hasActiveTrainingStructure } from '../../engine/generateSession';
import { shiftIso } from '../../engine/energy';
import { resetUpcomingSessions } from '../../lib/sessionCacheReset';
import { sessionFor } from '../../lib/sessionMove';
import { planWeekChange, type WeekPlan } from '../../lib/weekShift';
import { shortSessionLabel } from '../dashboard/rexMove';

/**
 * «No voy a hacerla»: la sesión de hoy se aparta (se queda sin hacer, o pasa a mañana y las siguientes se corren un día). El día queda sin
 * sesión, así que ni el Dashboard ni Rex la dan por pendiente, y lo que había se guarda para poder recuperarla.
 */

/** Cómo quedaría la semana si la de hoy pasa a mañana; null = no se puede (sesión propia, sin hueco, fuera del plan). */
export function movePlanFor(todayIso: string, session: DailySession): WeekPlan | null {
  if (session.isRestDay || session.source === 'custom') return null;
  const plan = planWeekChange(athleteRepository.getProfile(), athleteRepository.getHistory(), { kind: 'desplazar', from: todayIso }, todayIso, shortSessionLabel);
  return typeof plan === 'object' ? plan : null;
}

export function skipToday(todayIso: string, planned: DailySession, move: boolean): { moved: boolean } {
  // Se calcula sobre el perfil de ahora: entre abrir la hoja y confirmar puede haber cambiado.
  const plan = move ? movePlanFor(todayIso, planned) : null;
  const skipped: SkippedSession = { moved: plan !== null, restore: [planned], restAdded: [], restRemoved: [] };
  if (plan) {
    const history = athleteRepository.getHistory();
    // Lo que había en cada día que se mueve, antes de escribir nada.
    skipped.restore.push(...plan.changes.filter((c) => c.date !== todayIso).map((c) => sessionFor(plan.profile, history, c.date)));
    const after = plan.profile.restDates ?? [];
    skipped.restAdded = after.filter((d) => !plan.restBefore.includes(d));
    skipped.restRemoved = plan.restBefore.filter((d) => !after.includes(d));
    athleteRepository.saveProfile(plan.profile);
    for (const c of plan.changes) if (c.date !== todayIso) athleteRepository.saveCachedSession({ ...c.after, pinned: true });
    // Si hoy ya has entrenado por tu cuenta, no es un día de descanso aunque la sesión se vaya.
    if ((athleteRepository.getProfile().workouts ?? []).some((w) => w.date === todayIso)) athleteRepository.saveProfile(withRestUnmarked(athleteRepository.getProfile(), todayIso));
  }
  athleteRepository.saveCachedSession({ date: todayIso, mesocycleWeek: planned.mesocycleWeek, isRestDay: true, blocks: [], editedByAthlete: true, pinned: true, skipped });
  return { moved: skipped.moved };
}

/** Lo que se apuntó con el antiguo «Hice otra cosa»: ocupaba el sitio de la sesión prevista. Ahora se enseña y se borra en «Por mi cuenta». */
export function isLegacyOther(session: DailySession | null | undefined): boolean {
  return Boolean(session && session.source === 'custom' && session.swapLabel === 'Otra cosa' && !session.skipped);
}

/**
 * Pone la sesión prevista donde había otra cosa (null si hoy no hay plan). Va como «corregida a mano» para que, al sincronizar, gane a la copia
 * antigua del otro lado; no basta con borrarla, porque la sincronización la devolvería.
 */
function putPlanned(todayIso: string) {
  athleteRepository.deleteCachedSession(todayIso);
  const profile = athleteRepository.getProfile();
  if (!hasActiveTrainingStructure(profile, todayIso)) return;
  athleteRepository.saveCachedSession({ ...sessionFor(profile, athleteRepository.getHistory(), todayIso), editedByAthlete: true });
}

/** Borra lo apuntado como «otra cosa» (su registro y su texto) y devuelve con qué deshacerlo. */
export function removeLegacyOther(todayIso: string): () => void {
  const previous = athleteRepository.getCachedSession(todayIso);
  const snapshot = athleteRepository.snapshotDay(todayIso);
  const registered = athleteRepository.getHistory().some((h) => h.date === todayIso);
  if (registered) athleteRepository.deleteHistoryEntry(todayIso);
  putPlanned(todayIso);
  resetUpcomingSessions(shiftIso(todayIso, 1));
  return () => {
    if (previous) athleteRepository.saveCachedSession(previous);
    if (registered) athleteRepository.restoreDay(snapshot);
    resetUpcomingSessions(shiftIso(todayIso, 1));
  };
}

/** Deshace «No voy a hacerla»: la sesión de hoy vuelve y, si se había movido, la semana queda como estaba. */
export function restoreSkipped(todayIso: string): boolean {
  const skipped = athleteRepository.getCachedSession(todayIso)?.skipped;
  if (!skipped) return false;
  let profile = athleteRepository.getProfile();
  for (const date of skipped.restAdded) profile = withRestUnmarked(profile, date);
  for (const date of skipped.restRemoved) profile = withRestMarked(profile, date);
  athleteRepository.saveProfile(profile);
  // «Corregida a mano»: gana al sincronizar con un aparato que aún la tenga apartada.
  for (const session of skipped.restore) athleteRepository.saveCachedSession({ ...session, editedByAthlete: true });
  // Si lo que se apartó era una «otra cosa» antigua, lo que vuelve es la sesión prevista.
  if (isLegacyOther(skipped.restore[0])) putPlanned(todayIso);
  return true;
}
