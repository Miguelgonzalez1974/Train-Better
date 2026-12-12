import { describe, expect, it } from 'vitest';
import { getMovementById } from '../data/movements';
import type { DayWorkout } from '../data/athlete/types';
import { generateSessionForDate } from './generateSession';
import { toLocalIsoDate } from './periodization';
import { consecutiveDates, makeMacro, makeProfile } from './__fixtures';

const LEG = new Set(['squat', 'lunge', 'jump', 'impact']);
const run = (date: string): DayWorkout => ({ id: 'w-run', date, time: '18:00', kind: 'running', minutes: 50, rpe: 8 });
const base = () => makeProfile({ trainingDaysPerWeek: 5, macrocycles: [makeMacro({ startDate: '2026-11-02', endDate: '2027-05-30' })] });
const days = consecutiveDates('2026-12-07', 7);

describe('tras una carrera dura, las piernas descansan', () => {
  it('al día siguiente lo dice en el «por qué» y el WOD no lleva sentadillas, zancadas, saltos ni impacto', () => {
    let checked = 0;
    for (const [i, d] of days.entries()) {
      if (i === 0) continue;
      const profile = { ...base(), workouts: [run(toLocalIsoDate(days[i - 1]))] };
      const s = generateSessionForDate(profile, [], d, profile.goals);
      if (s.isRestDay) continue;
      checked += 1;
      expect(s.coachReasons?.some((r) => r.startsWith('Ayer corriste fuerte')), toLocalIsoDate(d)).toBe(true);
      const wodPatterns = s.blocks.filter((b) => b.block === 'wod' && !b.movementId.startsWith('benchmark:')).map((b) => getMovementById(b.movementId)?.pattern);
      for (const p of wodPatterns) expect(p === undefined || !LEG.has(p), `${d}: ${p}`).toBe(true);
    }
    expect(checked).toBeGreaterThan(2);
  });

  it('sin la carrera, nada de eso', () => {
    const profile = base();
    for (const d of days) {
      const s = generateSessionForDate(profile, [], d, profile.goals);
      expect(s.coachReasons?.some((r) => r.startsWith('Ayer '))).toBeFalsy();
    }
  });

  it('una carrera suave no lo activa', () => {
    const soft = { ...run(toLocalIsoDate(days[0])), rpe: 4 };
    const s = generateSessionForDate({ ...base(), workouts: [soft] }, [], days[1], base().goals);
    expect(s.coachReasons?.some((r) => r.startsWith('Ayer '))).toBeFalsy();
  });
});
