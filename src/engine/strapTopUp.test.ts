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

  it('si la noche llegó tarde, añade las horas de sueño, la HRV y el pulso, y rehace el eje sueño', () => {
    const saved = check({ sleepHours: undefined, sleep: 'bien' });
    expect(toppedUpCheck(profile(saved), [], night)).toMatchObject({ sleepHours: 4.9, sleep: 'mal', hrv: 45, restingHr: 48, hrvSource: 'pulsera' });
  });

  it('las horas que escribiste tú no se pisan nunca', () => {
    const saved = check({ sleepHours: 8 });
    expect(toppedUpCheck(profile(saved), [], night)!.sleepHours).toBe(8);
  });

  it('con una medición tuya de otro método, solo entran las horas que faltaban', () => {
    const saved = check({ sleepHours: undefined, hrv: 60, restingHr: 55 });
    const next = toppedUpCheck(profile(saved), [], night)!;
    expect(next).toMatchObject({ sleepHours: 4.9, hrv: 60, restingHr: 55 });
    expect(next.hrvSource).toBeUndefined();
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
