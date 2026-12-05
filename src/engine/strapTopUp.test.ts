import { describe, expect, it } from 'vitest';
import type { AthleteProfile, ReadinessCheck } from '../data/athlete/types';
import { lacksStrapMeasure, toppedUpCheck } from './strapTopUp';

const TODAY = '2026-12-05';
const night = { date: TODAY, sleepHours: 4.9, hrv: 45, restingHr: 48 };
const check = (over: Partial<ReadinessCheck> = {}): ReadinessCheck => ({ date: TODAY, sleep: 'bien', soreness: 'leve', stress: 'medio', motivation: 'normal', sleepHours: 7, ...over });
const profile = (...log: ReadinessCheck[]) => ({ readinessLog: log }) as unknown as AthleteProfile;

describe('completar el check-in con lo que llega tarde', () => {
  it('añade el pulso que faltaba y no toca nada más', () => {
    const saved = check({ hrv: 44, hrvSource: 'pulsera', habits: ['alcohol'] });
    expect(toppedUpCheck(profile(saved), [], night)).toEqual({ ...saved, restingHr: 48 });
  });

  it('si se guardó sin ninguna medida, añade las dos pero no las horas de sueño', () => {
    const saved = check({ sleepHours: undefined, sleep: 'mal' });
    const next = toppedUpCheck(profile(saved), [], night)!;
    expect(next).toMatchObject({ hrv: 45, restingHr: 48, hrvSource: 'pulsera', sleep: 'mal' });
    expect(next.sleepHours).toBeUndefined();
  });

  it('no pisa lo que hay ni mezcla con una medición tuya', () => {
    expect(toppedUpCheck(profile(check({ hrv: 44, restingHr: 52, hrvSource: 'pulsera' })), [], night)).toBeNull();
    expect(lacksStrapMeasure(check({ hrv: 60 }))).toBe(false);
    expect(toppedUpCheck(profile(check({ restingHr: 55 })), [], night)).toBeNull();
  });

  it('sin check-in de ese día o sin dato nuevo no hace nada', () => {
    expect(toppedUpCheck(profile(), [], night)).toBeNull();
    expect(toppedUpCheck(profile(check({ date: '2026-12-04' })), [], night)).toBeNull();
    expect(toppedUpCheck(profile(check({ hrv: 44, hrvSource: 'pulsera' })), [], { date: TODAY, hrv: 45 })).toBeNull();
  });
});
