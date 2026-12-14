import { describe, expect, it } from 'vitest';
import { generateSessionForDate, toHistoryEntry } from './generateSession';
import { toLocalIsoDate } from './periodization';
import { consecutiveDates, makeMacro, makeProfile } from './__fixtures';
import type { Goal, SessionHistoryEntry } from '../data/athlete/types';

function weeks(days: 4 | 5 | 6, goals: Goal[]) {
  const profile = makeProfile({ trainingDaysPerWeek: days, goals, macrocycles: [makeMacro({ startDate: '2026-11-09', endDate: '2027-03-01' })], onboardedAt: '2026-11-01T00:00:00.000Z' });
  const history: SessionHistoryEntry[] = [];
  const out: { monday: string; cj: number; cleanDays: number }[] = [];
  let current = { monday: '', cj: 0, cleanDays: 0 };
  for (const d of consecutiveDates('2026-11-09', 84)) {
    if (d.getDay() === 1) {
      if (current.monday) out.push(current);
      current = { monday: toLocalIsoDate(d), cj: 0, cleanDays: 0 };
    }
    const s = generateSessionForDate(profile, history, d, goals);
    if (s.isRestDay || s.blocks.length === 0) continue;
    const ids = s.blocks.filter((b) => b.block === 'oly').map((b) => b.movementId);
    if (ids.some((i) => i.includes('clean') || i.includes('jerk'))) current.cleanDays++;
    if (ids.includes('clean-and-jerk')) current.cj++;
    history.push({ ...toHistoryEntry(s, 'rx', 7, 60), date: toLocalIsoDate(d) });
  }
  out.push(current);
  return out;
}

describe('Clean & Jerk completo cada semana', () => {
  const snatchGoal: Goal[] = [{ id: 'g', type: 'subir-pr', movementId: 'snatch', targetDate: '2027-02-01', emphasis: 'moderado', createdAt: '2026-11-09' }];
  for (const [label, days, goals] of [
    ['5 días con objetivo de snatch', 5, snatchGoal],
    ['6 días con objetivo de snatch', 6, snatchGoal],
    ['5 días sin objetivo', 5, []],
  ] as const) {
    it(`${label}: sale al menos una vez en cada semana con día de clean (también las semanas técnicas)`, () => {
      const list = weeks(days, [...goals]).filter((w) => w.cleanDays > 0).slice(1, -1);
      expect(list.length).toBeGreaterThan(6);
      for (const w of list) expect(w.cj, `semana del ${w.monday}`).toBeGreaterThanOrEqual(1);
    });
  }
});
