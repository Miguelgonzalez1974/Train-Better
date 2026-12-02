import { describe, expect, it } from 'vitest';
import type { WodHeartRecord } from '../data/athlete/types';
import { CURVE_SLOTS, curveFigures, isFullCurve, recoveryAverage, recoveryBand, recoveryVsAverage, smoothCurve } from './heartRecovery';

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

/** Una bajada de 176 a ~74 en 5 minutos, una lectura cada 5 s. */
const curve = (): number[] => Array.from({ length: CURVE_SLOTS }, (_, i) => Math.round(176 - (102 * (1 - Math.exp(-i / 18))) / (1 - Math.exp(-60 / 18))));

describe('la curva de los 5 minutos', () => {
  it('solo vale con las lecturas de partida, la mayoría del tramo y alguna del final', () => {
    expect(isFullCurve(curve())).toBe(true);
    expect(isFullCurve(undefined)).toBe(false);
    expect(isFullCurve(curve().slice(0, 40))).toBe(false);
    expect(isFullCurve(curve().map((v, i) => (i === 0 ? 0 : v)))).toBe(false);
    expect(isFullCurve(curve().map((v, i) => (i > 54 ? 0 : v)))).toBe(false);
    // Un corte corto en medio no la rompe; uno largo, sí.
    expect(isFullCurve(curve().map((v, i) => (i >= 20 && i < 26 ? 0 : v)))).toBe(true);
    expect(isFullCurve(curve().map((v, i) => (i >= 10 && i < 30 ? 0 : v)))).toBe(false);
  });

  it('une los huecos en línea recta', () => {
    const holes = curve().map((v, i) => (i >= 20 && i < 23 ? 0 : v));
    const line = smoothCurve(holes);
    expect(line.every((v) => v > 0)).toBe(true);
    expect(line[21]).toBeLessThanOrEqual(line[20]);
    expect(line[21]).toBeGreaterThanOrEqual(line[23]);
  });

  it('saca lo que baja a 1 y 2 minutos y cuánto tarda en volver a tu reposo', () => {
    const f = curveFigures(curve(), 58);
    expect(f.start).toBe(176);
    expect(f.drop1).toBeGreaterThan(30);
    expect(f.drop2).toBeGreaterThan(f.drop1);
    expect(f.end).toBe(74);
    // Con el reposo en 58, a 20 de él son 78 pulsaciones.
    expect(f.backSec).not.toBeNull();
    expect(curve()[(f.backSec ?? 0) / 5]).toBeLessThanOrEqual(78);
    // Con un reposo mucho más bajo, a los 5 minutos aún no ha vuelto.
    expect(curveFigures(curve(), 40).backSec).toBeNull();
  });
});
