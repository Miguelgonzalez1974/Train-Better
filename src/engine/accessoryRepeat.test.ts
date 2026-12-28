import { describe, expect, it } from 'vitest';
import { generateSessionForDate, planWeekLocks, toHistoryEntry, withSameExercise } from './generateSession';
import { makeMacro, makeProfile } from './__fixtures';
import type { SessionHistoryEntry } from '../data/athlete/types';

describe('lo de la fuerza no se repite en accesorios ni core', () => {
  it('cuenta las variantes como el mismo ejercicio', () => {
    expect(withSameExercise(['back-extension']).has('ghd-hip-extension')).toBe(true);
    expect([...withSameExercise(['back-squat'])]).toEqual(['back-squat']);
  });

  it.each(['weekly', 'adaptive'] as const)('en muchas semanas, con la semana planificada (%s)', (strengthSplit) => {
    const repeated: string[] = [];
    for (let seed = 0; seed < 4; seed++) {
      let profile = makeProfile({ trainingDaysPerWeek: 6, strengthSplit, macrocycles: [makeMacro()], onboardedAt: `2025-11-0${seed + 1}T00:00:00.000Z` });
      let history: SessionHistoryEntry[] = [];
      for (let i = 0; i < 112; i++) {
        const date = new Date(2026, 0, 5 + seed * 7 + i, 12);
        if (date.getDay() === 0) continue;
        if (date.getDay() === 1) profile = { ...profile, weeklyLocks: { ...profile.weeklyLocks, ...planWeekLocks(profile, history, date, []) } };
        const session = generateSessionForDate(profile, history, date, []);
        if (session.isRestDay) continue;
        const lifted = withSameExercise(session.blocks.filter((b) => b.block === 'strength').map((b) => b.movementId));
        for (const b of session.blocks) if (b.block === 'accessory' && lifted.has(b.movementId)) repeated.push(`${session.date} ${b.movementId}`);
        history = [...history, toHistoryEntry(session, 'rx', 7, 60)];
      }
    }
    expect(repeated).toEqual([]);
  }, 60_000);
});
