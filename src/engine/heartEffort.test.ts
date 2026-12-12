import { describe, expect, it } from 'vitest';
import type { WodHeartRecord } from '../data/athlete/types';
import { heartForClock, rpeFromHeart } from './heartEffort';

const rec = (zones: number[], extra: Partial<WodHeartRecord> = {}): WodHeartRecord => {
  const durationSec = zones.reduce((a, b) => a + b, 0);
  return { date: '2026-12-12', startedAt: 1_800_000_000_000, updatedAt: 1, durationSec, coveredSec: durationSec, avg: 140, max: 170, sustainedMax: 168, zones, maxRef: 185, rest: 55, ...extra };
};

describe('el esfuerzo que sugiere el pulso', () => {
  it('un entreno suave (zonas 1-2) sugiere un RPE bajo', () => {
    expect(rpeFromHeart(rec([600, 1200, 0, 0, 0]))?.rpe).toBe(3);
  });

  it('pasar un cuarto del tiempo en las zonas 4-5 sube uno, y la mitad sube dos', () => {
    const quarter = rpeFromHeart(rec([120, 300, 480, 300, 0])); // 25 % duro
    const half = rpeFromHeart(rec([60, 120, 300, 600, 120])); // 60 % duro
    expect(quarter?.rpe).toBe(7);
    expect(half?.rpe).toBe(9);
    expect(quarter?.hardSec).toBe(300);
  });

  it('nunca sale de 1 a 10', () => {
    expect(rpeFromHeart(rec([0, 0, 0, 0, 1800]))?.rpe).toBe(10);
    expect(rpeFromHeart(rec([1800, 0, 0, 0, 0]))?.rpe).toBe(2);
  });

  it('sin tiempo, sin señal o borrado no sugiere nada', () => {
    expect(rpeFromHeart(rec([60, 120, 0, 0, 0]))).toBeNull();
    expect(rpeFromHeart(rec([600, 1200, 0, 0, 0], { coveredSec: 600 }))).toBeNull();
    expect(rpeFromHeart(rec([600, 1200, 0, 0, 0], { deleted: true }))).toBeNull();
  });
});

describe('el registro de lo que se cronometró', () => {
  const a = rec([600, 600, 0, 0, 0], { startedAt: 1_800_000_000_000, label: 'Carrera' });
  const b = rec([600, 600, 0, 0, 0], { startedAt: 1_800_000_900_000, label: 'Carrera' });

  it('el del mismo arranque; sin él, el último del día con ese nombre', () => {
    expect(heartForClock([a, b], { date: '2026-12-12', name: 'Carrera', heartStartedAt: a.startedAt })).toBe(a);
    expect(heartForClock([a, b], { date: '2026-12-12', name: 'Carrera' })).toBe(b);
    expect(heartForClock([a, b], { date: '2026-12-13', name: 'Carrera' })).toBeNull();
    expect(heartForClock([a], null)).toBeNull();
  });
});
