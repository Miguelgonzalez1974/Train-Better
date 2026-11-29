import { describe, expect, it } from 'vitest';
import type { ReadinessCheck } from '../data/athlete/types';
import { computeHrvPart, computeHrvStatus, hrvLogWith, restingHrBaseline, sameSource } from './hrv';
import { answersFromCheck, checkFromCard } from './morningCheckIn';
import { addDaysIso } from './periodization';
import { fillFromNight, withStrapNights } from './strapNights';

const TODAY = '2026-11-30';
const night = { date: TODAY, sleepHours: 4.9, hrv: 43, restingHr: 48 };
const check = (date: string, over: Partial<ReadinessCheck> = {}): ReadinessCheck => ({ date, sleep: 'regular', soreness: 'leve', stress: 'medio', motivation: 'normal', ...over });
const days = (n: number, over: Partial<ReadinessCheck>, until = TODAY) => Array.from({ length: n }, (_, i) => check(addDaysIso(until, -(n - i)), over));

describe('la noche de la pulsera en la tarjeta', () => {
  it('rellena lo que falta y lo marca como suyo', () => {
    const filled = fillFromNight({ overall: null }, night);
    expect(filled).toEqual({ overall: null, hours: 4.9, hrv: 43, restingHr: 48, hrvSource: 'pulsera' });
    const saved = checkFromCard(TODAY, filled);
    expect(saved).toMatchObject({ sleepHours: 4.9, sleep: 'mal', hrv: 43, restingHr: 48, hrvSource: 'pulsera' });
    expect(answersFromCheck(saved).hrvSource).toBe('pulsera');
  });

  it('no pisa lo contestado ni mezcla con una medición tuya de otro método', () => {
    expect(fillFromNight({ overall: 'bien', hours: 7 }, night).hours).toBe(7);
    const own = fillFromNight({ overall: null, hrv: 60 }, night);
    expect(own).toEqual({ overall: null, hrv: 60, hours: 4.9 });
    expect(fillFromNight({ overall: null, hrv: 50, hrvSource: 'pulsera' }, night)).toMatchObject({ hrv: 50, restingHr: 48 });
  });

  it('guarda las noches anteriores sin tocar lo cargado a mano, y no cambia nada si no hay novedad', () => {
    const history = [{ date: '2026-11-27', hrv: 70 }];
    const nights = [{ date: '2026-11-27', hrv: 40 }, { date: '2026-11-29', hrv: 43, restingHr: 48 }, night, { date: '2026-11-28', sleepHours: 6 }];
    const next = withStrapNights(history, nights, TODAY)!;
    expect(next).toEqual([
      { date: '2026-11-27', hrv: 70 },
      { date: '2026-11-29', hrv: 43, restingHr: 48, source: 'pulsera' },
    ]);
    expect(withStrapNights(next, nights, TODAY)).toBe(next);
    expect(withStrapNights(undefined, [night], TODAY)).toBeUndefined();
  });
});

describe('dos aparatos no se comparan', () => {
  const manual = days(20, { hrv: 80, restingHr: 60 }, '2026-11-20');
  const strap = (n: number) => days(n, { hrv: 43, restingHr: 48, hrvSource: 'pulsera' });

  it('al cambiar a la pulsera el rango empieza de cero y las mediciones antiguas no restan', () => {
    const log = [...manual, check(TODAY, { hrv: 43, restingHr: 48, hrvSource: 'pulsera' })];
    const status = computeHrvStatus(log, TODAY);
    expect(status).toMatchObject({ range: null, n: 1, state: 'reuniendo' });
    expect(status.hr.baseline).toBeNull();
    expect(computeHrvPart(log, TODAY).penalty).toBe(0);
    // Con la medición vieja mandando, habría restado.
    expect(computeHrvStatus([...manual, check(TODAY, { hrv: 43 })], TODAY, 'manual').range).not.toBeNull();
  });

  it('con 7 noches de pulsera ya hay rango, solo con las suyas', () => {
    const status = computeHrvStatus([...manual, ...strap(7), check(TODAY, { hrv: 43, hrvSource: 'pulsera' })], TODAY);
    expect(status.provisional).toBe(true);
    expect(status.range!.high).toBeLessThan(60);
    expect(restingHrBaseline([...manual, ...strap(7)], TODAY, 'pulsera')).toBe(48);
  });

  it('antes del cambio los días siguen con su propio rango, y los check-ins sin medida se quedan', () => {
    const log = [...manual, check('2026-11-25'), ...strap(2)];
    expect(computeHrvStatus(log, '2026-11-20').range).not.toBeNull();
    expect(sameSource(log, TODAY).filter((c) => c.hrv !== undefined)).toHaveLength(2);
    expect(sameSource(log, TODAY).some((c) => c.date === '2026-11-25')).toBe(true);
  });

  it('las noches guardadas en el historial entran como de pulsera', () => {
    const merged = hrvLogWith([check('2026-11-28')], [{ date: '2026-11-28', hrv: 44, source: 'pulsera' }, { date: '2026-11-29', hrv: 45, source: 'pulsera' }])!;
    expect(merged.map((c) => [c.date, c.hrv, c.hrvSource])).toEqual([
      ['2026-11-28', 44, 'pulsera'],
      ['2026-11-29', 45, 'pulsera'],
    ]);
    // Un check-in con tu medición manda sobre la de la pulsera de ese día, sin mezclar su pulso.
    const own = hrvLogWith([check('2026-11-28', { hrv: 80 })], [{ date: '2026-11-28', hrv: 44, restingHr: 48, source: 'pulsera' }])!;
    expect(own[0]).toMatchObject({ hrv: 80 });
    expect(own[0].restingHr).toBeUndefined();
  });
});
