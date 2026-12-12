import { describe, expect, it } from 'vitest';
import type { AthleteProfile, ReadinessCheck, WodHeartRecord } from '../data/athlete/types';
import { recoveryNow } from './recoveryNow';

const TODAY = '2026-12-12';
const day = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
const check = (date: string, restingHr: number, hrv?: number): ReadinessCheck => ({ date, sleep: 'bien', soreness: 'ninguno', stress: 'bajo', motivation: 'alta', restingHr, ...(hrv ? { hrv } : {}), hrvSource: 'pulsera' });
const rec = (date: string, recovery: number, i: number): WodHeartRecord => ({ date, startedAt: Date.parse(`${date}T18:00:00`) + i, updatedAt: 1, durationSec: 900, coveredSec: 900, avg: 150, max: 175, sustainedMax: 172, zones: [60, 120, 300, 300, 120], maxRef: 185, rest: 55, recovery });
const base = (extra: Partial<AthleteProfile>): AthleteProfile => ({ readinessLog: [], wodHeartLog: [], workouts: [], ...extra }) as unknown as AthleteProfile;
const steady = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => check(day(n), 52, 60));

describe('cómo vas de recuperación hoy', () => {
  it('con pulso en su media y una buena bajada, buena', () => {
    const r = recoveryNow(base({ readinessLog: [...steady, check(TODAY, 52, 61)], wodHeartLog: [rec(day(10), 28, 0)] }), [], TODAY);
    expect(r?.band).toBe('buena');
    expect(r?.summary).toContain('pulso en reposo normal');
    expect(r?.summary).toContain('bajas 28 ppm');
  });

  it('con el pulso muy por encima de su media, una señal en contra: normal', () => {
    const r = recoveryNow(base({ readinessLog: [...steady, check(TODAY, 60, 60)] }), [], TODAY);
    expect(r?.band).toBe('normal');
    expect(r?.rows.find((x) => x.label === 'Pulso en reposo')?.tone).toBe('warn');
  });

  it('con pulso alto y HRV bajo, baja', () => {
    const r = recoveryNow(base({ readinessLog: [...steady, check(TODAY, 62, 30)] }), [], TODAY);
    expect(r?.band).toBe('baja');
    expect(r?.summary).toContain('HRV bajo');
  });

  it('sin ninguna medida no hay nota', () => {
    expect(recoveryNow(base({}), [], TODAY)).toBeNull();
  });

  it('las piernas de ayer salen como pista sin cambiar la nota', () => {
    const w = { id: 'w', date: day(11), time: '18:00', kind: 'running', minutes: 45, rpe: 8 };
    const r = recoveryNow(base({ readinessLog: [...steady, check(TODAY, 52, 61)], workouts: [w as never] }), [], TODAY);
    expect(r?.band).toBe('buena');
    expect(r?.rows.some((x) => x.label === 'Piernas')).toBe(true);
  });
});
