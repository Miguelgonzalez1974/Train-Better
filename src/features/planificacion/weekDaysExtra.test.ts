import { describe, expect, it, vi } from 'vitest';
import type { AthleteProfile } from '../../data/athlete/types';
import { buildWeekDays } from './weekDays';

describe('días pasados con un entreno añadido a mano', () => {
  it('no se pintan como sin registrar', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
    const date = new Date('2026-12-07T12:00:00');
    const base = { trainingDaysPerWeek: 6, goals: [] } as unknown as AthleteProfile;
    const without = buildWeekDays(base, [], [], '2026-12-12', [date])[0];
    expect(without.kind).toBe('missed');
    const withWorkout = { ...base, workouts: [{ id: 'w1', date: '2026-12-07', time: '18:00', kind: 'running', minutes: 40, rpe: 7 }] } as unknown as AthleteProfile;
    const day = buildWeekDays(withWorkout, [], [], '2026-12-12', [date])[0];
    expect(day.kind).toBe('done');
    expect(day.strain).toBeGreaterThan(0);
    vi.unstubAllGlobals();
  });
});
