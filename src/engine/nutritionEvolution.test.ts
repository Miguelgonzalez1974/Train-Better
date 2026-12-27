import { describe, expect, it } from 'vitest';
import type { AthleteProfile, BodyweightEntry, ProgressionRecord } from '../data/athlete/types';
import { mergeProfile } from '../data/athlete/mergeProfile';
import { makeProfile } from './__fixtures';
import { dayMark, evolutionFrom, evolutionVerdict, liftEvolution, planBand, shiftIso, weekStart, weeklyRate, weeklyWeights } from './nutritionEvolution';

/** Un pesaje cada lunes desde el 4 de enero. */
const mondays = (...kgs: number[]): BodyweightEntry[] => kgs.map((kg, i) => ({ date: shiftIso('2027-01-04', 7 * i), kg }));
const lift = (date: string, key: string, topKg: number, verdict: ProgressionRecord['verdict'] = 'limpia'): ProgressionRecord => ({ date, movementId: key, key, verdict, prescribedKg: topKg, topKg, prescribedSets: 5, prescribedReps: 3 });
const athlete = (patch: Partial<AthleteProfile> = {}) => makeProfile(patch);
const verdict = (patch: Partial<AthleteProfile>, date = '2027-02-07') => evolutionVerdict(athlete(patch), date);

describe('Evolución: el peso por semanas', () => {
  it('la semana empieza en lunes y se hace la media', () => {
    expect([weekStart('2027-01-04'), weekStart('2027-01-10'), weekStart('2027-01-11')]).toEqual(['2027-01-04', '2027-01-04', '2027-01-11']);
    const weeks = weeklyWeights([{ date: '2027-01-05', kg: 83 }, { date: '2027-01-09', kg: 82 }, { date: '2027-01-12', kg: 82 }, { date: '2026-12-30', kg: 90 }], '2027-01-04', '2027-01-31');
    expect(weeks).toEqual([{ monday: '2027-01-04', kg: 82.5, count: 2 }, { monday: '2027-01-11', kg: 82, count: 1 }]);
  });

  it('el ritmo pide tres semanas y la franja es la del plan', () => {
    const w = (kgs: number[]) => weeklyWeights(mondays(...kgs), '2027-01-04', '2027-06-30');
    expect(weeklyRate(w([83, 82.7]))).toBeNull();
    expect(weeklyRate(w([83, 82.7, 82.4, 82.1]))).toBeCloseTo(-0.3, 5);
    const band = planBand(w([83])[0], '2027-01-25');
    expect([band.high, band.low]).toEqual([expect.closeTo(82.4, 5), expect.closeTo(81.8, 5)]);
  });

  it('en la temporada se mira desde el 4 de enero; antes, las últimas ocho semanas', () => {
    expect(evolutionFrom('2027-03-10')).toBe('2027-01-04');
    expect(evolutionFrom('2026-12-27')).toBe('2026-11-02');
  });
});

describe('Evolución: la frase', () => {
  it('antes de empezar, en semana de test y sin pesajes no juzga', () => {
    expect(verdict({}, '2026-12-27').title).toBe('El plan empieza el 4 de enero');
    expect(verdict({}, '2027-01-06').title).toBe('Semana de test');
    expect(verdict({ bodyweightLog: mondays(83, 82.7) }).title).toBe('Todavía no puedo decirlo');
  });

  it('bien, demasiado rápido y rindiendo menos', () => {
    expect(verdict({ bodyweightLog: mondays(83, 82.7, 82.4, 82.1, 81.8) })).toMatchObject({ tone: 'good', title: 'Vas bien' });
    expect(verdict({ bodyweightLog: mondays(83, 82.2, 81.4, 80.6, 79.8) }).title).toBe('Bajas demasiado rápido');
    const tired = ['2027-01-27', '2027-01-29', '2027-02-02', '2027-02-05'].map((d, i) => lift(d, 'backSquat', 100, i < 2 ? 'dura' : 'limpia'));
    expect(verdict({ bodyweightLog: mondays(83, 82.7, 82.4, 82.1, 81.8), progressionLog: tired }).title).toBe('Estás rindiendo menos');
  });

  it('parado: primero apuntar, luego recortar; si baja la cintura, no se toca', () => {
    const flat = mondays(83, 83, 83, 83, 83);
    expect(verdict({ bodyweightLog: flat }).text).toContain('apunta las comidas');
    const foods = Object.fromEntries(Array.from({ length: 14 }, (_, i) => [shiftIso('2027-02-07', -(i + 1)), [{ id: `e${i}`, hour: 12, items: [] }]]));
    expect(verdict({ bodyweightLog: flat, nutritionPrefs: { extraFoods: foods } }).text).toContain('jueves y el domingo');
    expect(verdict({ bodyweightLog: flat, waistLog: [{ date: '2027-01-10', cm: 93 }, { date: '2027-02-07', cm: 91 }] })).toMatchObject({ tone: 'good' });
    expect(verdict({ bodyweightLog: mondays(83, 83, 83) }, '2027-01-24').title).toBe('Bajas poco todavía');
  });
});

describe('Evolución: comidas, levantamientos y sincronizar', () => {
  it('marca cada día según proteína e hidratos', () => {
    const target = { protein: 160, carbs: 300 };
    expect(dayMark({ count: 0, protein: 0, carbs: 0 }, target)).toBe('sin-datos');
    expect(dayMark({ count: 3, protein: 150, carbs: 300 }, target)).toBe('plan');
    expect(dayMark({ count: 3, protein: 120, carbs: 400 }, target)).toBe('corto');
    expect(dayMark({ count: 3, protein: 170, carbs: 360 }, target)).toBe('pasado');
  });

  it('del primer al último peso de cada levantamiento y cuántos salieron', () => {
    const out = liftEvolution([lift('2027-01-11', 'snatch', 45), lift('2027-01-11', 'backSquat', 90), lift('2027-02-01', 'backSquat', 102.5, 'fallo'), lift('2027-01-12', 'deadlift', 120)], '2027-01-04', '2027-02-07');
    expect(out.rows).toEqual([{ key: 'backSquat', label: 'Back Squat', first: 90, last: 102.5 }]);
    expect(out).toMatchObject({ total: 4, ok: 3 });
  });

  it('la cintura de los dos dispositivos se junta', () => {
    const merged = mergeProfile(athlete({ waistLog: [{ date: '2027-01-10', cm: 93 }] }), athlete({ waistLog: [{ date: '2027-01-24', cm: 92 }] }));
    expect(merged.waistLog).toEqual([{ date: '2027-01-10', cm: 93 }, { date: '2027-01-24', cm: 92 }]);
  });
});
