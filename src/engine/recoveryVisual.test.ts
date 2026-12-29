import { describe, expect, it } from 'vitest';
import type { WodHeartRecord } from '../data/athlete/types';
import { barsAverage, pulseDrawing, recoveryBars } from './recoveryVisual';

const rec = (date: string, extra: Partial<WodHeartRecord> = {}): WodHeartRecord => ({
  date,
  startedAt: Date.parse(`${date}T18:00:00`),
  updatedAt: 1,
  durationSec: 600,
  coveredSec: 600,
  avg: 150,
  max: 172,
  sustainedMax: 170,
  zones: [60, 120, 200, 150, 70],
  maxRef: 185,
  rest: 55,
  ...extra,
});
const curve = Array.from({ length: 61 }, (_, i) => Math.max(95, 170 - i * 3));

describe('las barras de la recuperación', () => {
  it('los seis últimos con algo que enseñar, en orden, sin borrados ni de mañana', () => {
    const log = [...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => rec(`2027-01-0${n}`, { recovery: 10 + n })), rec('2027-01-09', { recovery: 40, deleted: true }), rec('2027-01-20', { recovery: 40 }), rec('2027-01-10')];
    const bars = recoveryBars(log.reverse(), '2027-01-12');
    expect(bars.map((b) => b.drop)).toEqual([13, 14, 15, 16, 17, 18]);
    expect(barsAverage(bars)).toBe(16);
    expect(barsAverage(bars.slice(0, 2))).toBeNull();
  });

  it('sin la cifra guardada la saca de la curva', () => {
    expect(recoveryBars([rec('2027-01-04', { after: curve })], '2027-01-04')[0].drop).toBe(36);
    expect(recoveryBars([rec('2027-01-04', { during: [120, 140] })], '2027-01-04')[0].drop).toBeNull();
  });
});

describe('el dibujo del pulso', () => {
  it('con el WOD y la bajada, repartidos y dentro del recuadro', () => {
    const d = pulseDrawing(rec('2027-01-04', { during: [100, 130, 150, 165, 178], after: curve }), 300, 100)!;
    expect(d.during).toHaveLength(4);
    expect(d.during[0].zone).toBeLessThan(d.during[3].zone);
    expect(d.split).toBeCloseTo(198);
    expect(d.minute).not.toBeNull();
    for (const p of [...d.during.flatMap((l) => [l.from, l.to]), ...d.after.flat()]) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(300);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(100);
    }
  });

  it('no une lo que no se midió y sin datos no hay dibujo', () => {
    const holes = pulseDrawing(rec('2027-01-04', { during: [120, 130, 0, 0, 0, 0, 0, 0, 0, 160, 165] }), 300, 100)!;
    expect(holes.during).toHaveLength(2);
    expect(holes.split).toBeNull();
    expect(pulseDrawing(rec('2027-01-04'), 300, 100)).toBeNull();
  });
});
