import { getMovementById } from '../data/movements';
import type { PersonalRecords, SessionHistoryEntry } from '../data/athlete/types';
import { resolveOlyPRKey, resolveStrengthPRKey } from './prResolution';

export interface TestMark {
  movementId: string;
  key: keyof PersonalRecords;
  kg: number;
}

/**
 * Los máximos de un día, cada uno con su marca. Las entradas anteriores a `tests` solo traen un peso (`testLoadKg`) sin decir de qué
 * levantamiento era, así que se sigue atribuyendo a las barras de ese día.
 */
export function testMarksOf(entry: Pick<SessionHistoryEntry, 'tests' | 'testLoadKg' | 'movementIds'>): TestMark[] {
  const source = entry.tests ?? (entry.testLoadKg ? entry.movementIds.map((movementId) => ({ movementId, kg: entry.testLoadKg as number })) : []);
  const byKey = new Map<keyof PersonalRecords, TestMark>();
  for (const { movementId, kg } of source) {
    const movement = movementId.startsWith('benchmark:') ? undefined : getMovementById(movementId);
    const key = movement && (resolveStrengthPRKey(movement) ?? resolveOlyPRKey(movement));
    if (key && kg > 0 && !byKey.has(key)) byKey.set(key, { movementId, key, kg });
  }
  return [...byKey.values()];
}
