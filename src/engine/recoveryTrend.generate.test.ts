import { describe, expect, it } from 'vitest';
import type { WodHeartRecord } from '../data/athlete/types';
import { generateSessionForDate } from './generateSession';
import { recoveryBody } from './recoveryScan';
import { consecutiveDates, makeMacro, makeProfile } from './__fixtures';

const rec = (date: string, recovery: number, i: number): WodHeartRecord => ({
  date,
  startedAt: Date.parse(`${date}T18:00:00`) + i,
  updatedAt: 1,
  durationSec: 900,
  coveredSec: 900,
  avg: 150,
  max: 175,
  sustainedMax: 172,
  zones: [60, 120, 300, 300, 120],
  maxRef: 185,
  rest: 55,
  recovery,
});
const drops = [22, 20, 24, 22, 14, 13, 15];
const dates = ['2026-11-20', '2026-11-24', '2026-11-27', '2026-12-01', '2026-12-05', '2026-12-07', '2026-12-09'];
const base = () => makeProfile({ trainingDaysPerWeek: 5, macrocycles: [makeMacro({ startDate: '2026-11-02', endDate: '2027-05-30' })] });
const [today] = consecutiveDates('2026-12-10', 1);

describe('la recuperación del pulso en la sesión y en el Análisis', () => {
  const profile = { ...base(), wodHeartLog: dates.map((d, i) => rec(d, drops[i], i)) };

  it('con tres bajadas seguidas por debajo, la sesión lo dice como pista y el Análisis lo recoge', () => {
    const s = generateSessionForDate(profile, [], today, profile.goals);
    expect(s.coachReasons?.some((r) => r.startsWith('Tu pulso baja menos de lo habitual'))).toBe(true);
    expect(recoveryBody(profile, '2026-12-10', '4s').trend?.state).toBe('baja');
  });

  it('no cambia la dosis: la sesión lleva los mismos movimientos que sin ese historial de pulso', () => {
    const withLog = generateSessionForDate(profile, [], today, profile.goals);
    const without = generateSessionForDate(base(), [], today, base().goals);
    expect(withLog.blocks.map((b) => [b.movementId, b.sets, b.reps, b.loadKg])).toEqual(without.blocks.map((b) => [b.movementId, b.sets, b.reps, b.loadKg]));
  });

  it('sin el historial de pulso no sale nada', () => {
    const s = generateSessionForDate(base(), [], today, base().goals);
    expect(s.coachReasons?.some((r) => r.startsWith('Tu pulso baja menos'))).toBeFalsy();
  });
});
