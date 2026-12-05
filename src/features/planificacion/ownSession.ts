import type { DailySession } from '../../data/athlete/types';

/**
 * La sesión «Propia»: la que el atleta escribe en vez de usar la generada. Se anota con las mismas tarjetas que la del plan (aquí solo el
 * inicio, con lo escrito, y el cierre) y lo escrito se conserva. Un día «otra cosa» también es `custom`, pero nace ya registrado y lleva
 * otro rótulo. Puro.
 */

export const OWN_SESSION_LABEL = 'Tu sesión';

export function isOwnSession(session: DailySession | null | undefined): boolean {
  return session?.source === 'custom' && session.swapLabel === OWN_SESSION_LABEL;
}

/** ¿Se puede anotar con las tarjetas? La prevista (con bloques) o la propia. */
export function canLogSession(session: DailySession | null | undefined): session is DailySession {
  if (!session || session.isRestDay) return false;
  return isOwnSession(session) || (session.source !== 'custom' && session.blocks.length > 0);
}

/**
 * «Hice otra cosa» sobre una sesión propia: se guarda lo que se hizo sin tirar lo que había escrito, y sigue siendo suya (si luego se deshace
 * el registro, no se rehace la del plan encima). Con cualquier otra sesión no cambia nada.
 */
export function keepingOwnText(done: DailySession, previous: DailySession | null | undefined): DailySession {
  const text = isOwnSession(previous) ? previous?.customNote?.trim() : '';
  if (!text) return done;
  return { ...done, customNote: [done.customNote, `Tenías escrito:\n${text}`].filter(Boolean).join('\n\n'), swapLabel: OWN_SESSION_LABEL };
}
