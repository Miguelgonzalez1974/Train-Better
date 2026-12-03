import { describe, expect, it } from 'vitest';
import type { WodHeartRecord } from '../data/athlete/types';
import { CURVE_SLOTS, curveSegments, hasCurve, isFullCurve, readingAt, recoveryAverage, recoveryBand, recoveryMarks, recoveryVsAverage } from './heartRecovery';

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

  /** La curva cortada: nada a partir del segundo `sec`. */
  const cutAt = (sec: number) => curve().map((v, i) => (i * 5 > sec ? 0 : v));

  it('vale la pena guardarla desde que llega cerca del minuto', () => {
    expect(hasCurve(cutAt(90))).toBe(true);
    expect(hasCurve(cutAt(50))).toBe(true);
    expect(hasCurve(cutAt(40))).toBe(false);
    expect(hasCurve(curve().map((v, i) => (i === 0 ? 0 : v)))).toBe(false);
    expect(hasCurve(undefined)).toBe(false);
  });

  it('saca los tramos y cuándo se vuelve a la normalidad', () => {
    const marks = recoveryMarks(curve(), 58);
    expect(marks.start).toBe(176);
    expect(marks.drop1).toBeGreaterThan(30);
    expect(marks.drop2).toBeGreaterThan(marks.drop1!);
    expect(marks.drop5).toBe(102);
    expect(marks.complete).toBe(true);
    // Con el reposo en 58, la normalidad son 78 pulsaciones.
    expect(marks.back).toMatchObject({ kind: 'at', atMost: false });
    // Con un reposo mucho más bajo, a los 5 minutos aún no ha vuelto.
    expect(recoveryMarks(curve(), 40).back).toEqual({ kind: 'beyond' });
    // La cifra de 1 minuto ya guardada manda sobre la curva.
    expect(recoveryMarks(curve(), 58, 19).drop1).toBe(19);
  });

  it('si se corta, quedan los tramos medidos y el resto sin medir', () => {
    const four = recoveryMarks(cutAt(240), 40);
    expect(four.drop1).not.toBeNull();
    expect(four.drop2).not.toBeNull();
    expect(four.drop5).toBeNull();
    expect(four).toMatchObject({ measuredSec: 240, complete: false, back: { kind: 'not-yet' } });
    const short = recoveryMarks(cutAt(90), 40);
    expect(short.drop1).not.toBeNull();
    expect(short.drop2).toBeNull();
    expect(short.back).toEqual({ kind: 'unmeasured' });
  });

  it('un hueco largo no se dibuja, y una vuelta a la normalidad vista tras él pudo ser antes', () => {
    const holes = curve().map((v, i) => (i >= 20 && i < 55 ? 0 : v));
    const segments = curveSegments(holes);
    expect(segments).toHaveLength(2);
    expect(segments[0][segments[0].length - 1].sec).toBe(95);
    expect(segments[1][0].sec).toBe(275);
    expect(recoveryMarks(holes, 58).back).toMatchObject({ kind: 'at', sec: 275, atMost: true });
    // Un hueco corto se une.
    expect(curveSegments(curve().map((v, i) => (i >= 20 && i < 25 ? 0 : v)))).toHaveLength(1);
    // Un momento sin lectura toma la de al lado, a 10 s como mucho.
    expect(readingAt(curve().map((v, i) => (i === 24 ? 0 : v)), 120)).toBe(curve()[23]);
    expect(readingAt(cutAt(100), 120)).toBeNull();
  });
});
