import { describe, expect, it } from 'vitest';
import type { WodHeartRecord } from '../data/athlete/types';
import { recoveryTrend, recoveryTrendLine, recoveryTrendReason } from './recoveryTrend';

let n = 0;
const rec = (date: string, recovery: number | undefined, extra: Partial<WodHeartRecord> = {}): WodHeartRecord => ({
  date,
  startedAt: Date.parse(`${date}T18:00:00`) + n++,
  updatedAt: 1,
  durationSec: 900,
  coveredSec: 900,
  avg: 150,
  max: 175,
  sustainedMax: 172,
  zones: [60, 120, 300, 300, 120],
  maxRef: 185,
  rest: 55,
  ...(recovery !== undefined ? { recovery } : {}),
  ...extra,
});
const base = [rec('2026-11-20', 22), rec('2026-11-24', 20), rec('2026-11-27', 24), rec('2026-12-01', 22)];

describe('la tendencia de la recuperación del pulso', () => {
  it('con las últimas bajadas claramente por debajo de tu media, baja', () => {
    const log = [...base, rec('2026-12-05', 14), rec('2026-12-07', 13), rec('2026-12-09', 15)];
    const t = recoveryTrend(log, '2026-12-10');
    expect(t).toMatchObject({ state: 'baja', recent: 14, baseline: 22, n: 4 });
    expect(recoveryTrendReason(t)).toContain('−14');
    expect(recoveryTrendLine(t!)).toContain('cansancio acumulado');
  });

  it('con valores parecidos, estable; claramente por encima, sube; y solo la baja da una línea para la sesión', () => {
    const same = recoveryTrend([...base, rec('2026-12-05', 21), rec('2026-12-07', 20), rec('2026-12-09', 23)], '2026-12-10');
    const up = recoveryTrend([...base, rec('2026-12-05', 30), rec('2026-12-07', 29), rec('2026-12-09', 31)], '2026-12-10');
    expect(same?.state).toBe('estable');
    expect(up?.state).toBe('sube');
    expect(recoveryTrendReason(same)).toBeNull();
    expect(recoveryTrendReason(up)).toBeNull();
    expect(recoveryTrendReason(null)).toBeNull();
  });

  it('un solo mal día no es tendencia: hacen falta tres seguidas', () => {
    const log = [...base, rec('2026-12-05', 22), rec('2026-12-07', 21), rec('2026-12-09', 8)];
    expect(recoveryTrend(log, '2026-12-10')?.state).toBe('estable');
  });

  it('sin suficientes medidas, sin recientes o sin entrenos duros no dice nada', () => {
    expect(recoveryTrend([...base.slice(0, 2), rec('2026-12-05', 10), rec('2026-12-07', 10), rec('2026-12-09', 10)], '2026-12-10')).toBeNull();
    expect(recoveryTrend([...base, rec('2026-12-05', 10), rec('2026-12-07', 10), rec('2026-12-09', 10)], '2026-12-30')).toBeNull();
    const soft = [...base, rec('2026-12-05', 10, { zones: [600, 300, 0, 0, 0] }), rec('2026-12-07', 10, { zones: [600, 300, 0, 0, 0] }), rec('2026-12-09', 10, { zones: [600, 300, 0, 0, 0] })];
    expect(recoveryTrend(soft, '2026-12-10')).toBeNull();
  });

  it('ignora lo borrado, lo no medido y lo posterior al día', () => {
    const log = [...base, rec('2026-12-05', 14), rec('2026-12-07', 13), rec('2026-12-09', 15), rec('2026-12-09', 40, { deleted: true }), rec('2026-12-09', undefined), rec('2026-12-20', 40)];
    expect(recoveryTrend(log, '2026-12-10')?.state).toBe('baja');
  });
});
