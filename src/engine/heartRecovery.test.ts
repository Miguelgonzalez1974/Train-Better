import { describe, expect, it } from 'vitest';
import type { WodHeartRecord } from '../data/athlete/types';
import { recoveryAverage, recoveryBand, recoveryVsAverage } from './heartRecovery';

const rec = (startedAt: number, recovery: number | undefined, extra: Partial<WodHeartRecord> = {}): WodHeartRecord => ({
  date: '2026-12-01',
  startedAt,
  updatedAt: startedAt,
  durationSec: 600,
  coveredSec: 600,
  avg: 150,
  max: 175,
  sustainedMax: 172,
  zones: [0, 0, 0, 0, 0],
  maxRef: 190,
  rest: 58,
  ...(recovery === undefined ? {} : { recovery }),
  ...extra,
});

describe('recoveryBand', () => {
  it('pone nombre a la bajada en 1 minuto', () => {
    expect(recoveryBand(5)).toBe('poca');
    expect(recoveryBand(11)).toBe('poca');
    expect(recoveryBand(12)).toBe('normal');
    expect(recoveryBand(19)).toBe('normal');
    expect(recoveryBand(20)).toBe('buena');
    expect(recoveryBand(28)).toBe('buena');
    expect(recoveryBand(30)).toBe('muy-buena');
    expect(recoveryBand(41)).toBe('muy-buena');
  });
});

describe('recoveryAverage', () => {
  it('no da media con menos de 3 WODs anteriores medidos', () => {
    expect(recoveryAverage([rec(1, 20), rec(2, 22)], rec(3, 25))).toBeNull();
    expect(recoveryAverage(undefined, rec(3, 25))).toBeNull();
  });

  it('promedia solo los anteriores, sin borrados ni sin medir', () => {
    const log = [rec(1, 20), rec(2, 24), rec(3, 28), rec(4, undefined), rec(5, 90, { deleted: true }), rec(10, 40)];
    expect(recoveryAverage(log, rec(6, 25))).toEqual({ avg: 24, n: 3 });
  });

  it('usa como mucho los últimos 8', () => {
    const log = Array.from({ length: 12 }, (_, i) => rec(i + 1, i < 4 ? 10 : 30));
    expect(recoveryAverage(log, rec(100, 30))).toEqual({ avg: 30, n: 8 });
  });
});

describe('recoveryVsAverage', () => {
  it('compara con tu media', () => {
    expect(recoveryVsAverage(28, { avg: 24 })).toBe('4 más que tu media (−24)');
    expect(recoveryVsAverage(20, { avg: 24 })).toBe('4 menos que tu media (−24)');
    expect(recoveryVsAverage(24, { avg: 24 })).toBe('justo tu media (−24)');
    expect(recoveryVsAverage(24, null)).toBeNull();
  });
});
