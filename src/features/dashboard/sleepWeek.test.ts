import { describe, expect, it } from 'vitest';
import type { ReadinessCheck } from '../../data/athlete/types';
import { sleepWeek } from './sleepWeek';

const check = (date: string, sleepHours?: number): ReadinessCheck => ({ date, sleep: 'bien', soreness: 'ninguno', stress: 'bajo', motivation: 'alta', sleepHours });

describe('el sueño de la semana', () => {
  const log = [check('2026-12-08', 8), check('2026-12-09', 7.5), check('2026-12-10', 8), check('2026-12-11', 7), check('2026-12-12', 8), check('2026-12-13', 7.5)];

  it('siete noches acabando en el día, con las horas de anoche aparte', () => {
    const w = sleepWeek(log, '2026-12-14', 7.3, 12);
    expect(w.nights.map((n) => n.date)).toEqual(['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14']);
    expect(w.nights[6].hours).toBe(7.3);
    expect(w.count).toBe(7);
  });

  it('la frase compara anoche con la media de las otras noches y dice la energía', () => {
    const w = sleepWeek(log, '2026-12-14', 7, 12);
    expect(w.text).toMatch(/^Anoche dormiste 40 min menos que tu media de la semana \(7 h 40\)\./);
    expect(w.text).toContain('Te devolvió un 12 % de energía.');
    expect(sleepWeek(log, '2026-12-14', 8.5, -5).text).toMatch(/50 min más/);
    expect(sleepWeek(log, '2026-12-14', 8.5, -5).text).toContain('Te restó un 5 %');
  });

  it('una diferencia pequeña es «lo habitual»', () => {
    expect(sleepWeek(log, '2026-12-14', 7.7, 0).text).toMatch(/lo habitual/);
  });

  it('con pocas noches no hay frase y el recuento lo dice', () => {
    const w = sleepWeek([check('2026-12-13', 7)], '2026-12-14', 7, 3);
    expect(w.text).toBeNull();
    expect(w.count).toBe(2);
    expect(sleepWeek([], '2026-12-14', 7, 3).count).toBe(1);
  });

  it('un día sin horas en el registro queda vacío', () => {
    const w = sleepWeek([check('2026-12-13'), ...log.slice(0, 5)], '2026-12-14', 7, 0);
    expect(w.nights[5].hours).toBeNull();
  });
});
