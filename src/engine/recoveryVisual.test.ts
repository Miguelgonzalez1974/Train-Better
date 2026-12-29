import { describe, expect, it } from 'vitest';
import type { WodHeartRecord } from '../data/athlete/types';
import type { RecoveryNow } from './recoveryNow';
import { barsAverage, dailySeries, pulseDrawing, recoveryBars, recoveryHeadline } from './recoveryVisual';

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

describe('la frase de la tarjeta cerrada', () => {
  const now = (extra: Partial<RecoveryNow> = {}): RecoveryNow => ({ band: 'buena', summary: '', rows: [], hr: { bpm: 52, delta: 0, warn: false }, hrv: null, ...extra });
  const bars = (...drops: number[]) => recoveryBars(drops.map((d, i) => rec(`2027-01-0${i + 1}`, { recovery: d })), '2027-01-09');

  it('lo que va en contra gana a la cifra', () => {
    expect(recoveryHeadline(now({ hr: { bpm: 58, delta: 6, warn: true } }), bars(20, 22, 28), '2027-01-09')).toEqual({ text: 'Reposo +6', warn: true });
    expect(recoveryHeadline(now({ rows: [{ label: 'Piernas', value: 'ayer correr', tone: 'warn' }] }), bars(20, 22, 28), '2027-01-09')?.text).toBe('Piernas cargadas');
  });

  it('sin nada en contra, la última bajada frente a la media de las barras', () => {
    expect(recoveryHeadline(now(), bars(20, 22, 33), '2027-01-09')?.text).toBe('−33 · sobre media');
    expect(recoveryHeadline(now(), bars(24, 25, 11), '2027-01-09')?.text).toBe('−11 · bajo media');
    expect(recoveryHeadline(now(), bars(23, 25, 24), '2027-01-09')?.text).toBe('−24 · en tu media');
    expect(recoveryHeadline(now(), bars(28), '2027-01-09')?.text).toBe('−28 en 1 min');
  });

  it('con la bajada antigua queda el pulso en reposo, y sin nada no hay frase', () => {
    expect(recoveryHeadline(now(), bars(28), '2027-02-09')?.text).toBe('Reposo 52 ppm');
    expect(recoveryHeadline(now({ hr: null }), [], '2027-01-09')).toBeNull();
  });
});

describe('las líneas de 14 días de reposo y HRV', () => {
  const night = (n: number, restingHr: number, hrv: number) => ({ date: `2027-01-${String(n).padStart(2, '0')}`, sleep: 'bien', soreness: 'ninguno', stress: 'bajo', motivation: 'alta', restingHr, hrv, hrvSource: 'pulsera' }) as const;
  const nights = (rest: number[], hrv: number[]) => ({ readinessLog: rest.map((r, i) => night(i + 1, r, hrv[i])) });

  it('reposo que baja y HRV que sube son mejor', () => {
    const p = nights([58, 57, 58, 57, 54, 53, 54, 53], [44, 45, 44, 45, 50, 51, 52, 51]);
    expect(dailySeries(p, 'restingHr', '2027-01-08')).toMatchObject({ trend: 'mejor', up: false });
    expect(dailySeries(p, 'hrv', '2027-01-08')).toMatchObject({ trend: 'mejor', up: true });
    expect(dailySeries(p, 'hrv', '2027-01-08')?.points.slice(-1)[0]).toEqual({ day: 13, value: 51 });
  });

  it('al revés es peor, sin cambio es igual', () => {
    const worse = nights([52, 52, 53, 52, 56, 57, 56, 57], [52, 52, 52, 52, 52, 53, 52, 52]);
    expect(dailySeries(worse, 'restingHr', '2027-01-08')?.trend).toBe('peor');
    expect(dailySeries(worse, 'hrv', '2027-01-08')?.trend).toBe('igual');
  });

  it('con pocas noches, línea sin tendencia; con muy pocas, nada', () => {
    expect(dailySeries(nights([52, 53, 52, 53, 52], [50, 50, 50, 50, 50]), 'restingHr', '2027-01-05')?.trend).toBeNull();
    expect(dailySeries(nights([52, 53, 52, 53], [50, 50, 50, 50]), 'restingHr', '2027-01-04')).toBeNull();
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
