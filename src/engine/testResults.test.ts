import { describe, it, expect } from 'vitest';
import type { PersonalRecords } from '../data/athlete/types';
import type { LiftEdit } from './liftSets';
import { temporadaDay } from './temporada2027';
import { temporadaStrengthBlock, temporadaOlyBlock } from './temporada2027Blocks';
import { testMarksOf } from './testMarks';
import { applyTestResults, loggableTests, seasonTestMessage, testBlocksOf, testKgOf, type TestResult } from './testResults';

const prs = { backSquat: 140, frontSquat: 115, benchPress: 100, deadlift: 180, strictPress: 60, clean: 100, snatch: 70, cleanAndJerk: 95 } as PersonalRecords;
const season = { season: true, evidence: false, date: '2027-01-04' };
const squat = (kg: number): TestResult => ({ movementId: 'back-squat', block: 'strength', kg });
const snatch = (kg: number): TestResult => ({ movementId: 'snatch', block: 'oly', kg });

const row = (kg: number, quality?: 'fallada') => ({ n: 1, reps: 1, plannedKg: 140, kg, manual: true, ...(quality ? { quality } : {}) });

describe('las marcas que salen de un test', () => {
  it('en la temporada se guardan todos los levantamientos del día, suban o bajen', () => {
    const out = applyTestResults(prs, [squat(132.5), snatch(72.5)], season);
    expect(out.prs.backSquat).toBe(132.5);
    expect(out.prs.snatch).toBe(72.5);
    expect(out.changes).toHaveLength(2);
    expect(seasonTestMessage(out)).toContain('Back Squat 140 → 132,5 kg');
  });

  it('cada día de máximos de la semana 1 actualiza sus marcas, también con dos por día', () => {
    const ctx = { prs, loadFactor: 1, setsDelta: 0 };
    const keys: string[] = [];
    for (const date of ['2027-01-04', '2027-01-05', '2027-01-08', '2027-01-09']) {
      const day = temporadaDay(date)!;
      const blocks = [...day.oly.map((o) => temporadaOlyBlock(o, ctx)), ...day.strength.map((l) => temporadaStrengthBlock(l, ctx))];
      const results = testBlocksOf({ blocks }).map(({ entry }) => ({ movementId: entry.movementId, block: entry.block as 'strength' | 'oly', kg: entry.loadKg! - 2.5 }));
      keys.push(...applyTestResults(prs, results, { ...season, date }).changes.map((c) => c.key));
    }
    expect(keys.sort()).toEqual(['backSquat', 'benchPress', 'cleanAndJerk', 'deadlift', 'frontSquat', 'snatch', 'strictPress']);
  });

  it('la misma cifra no cambia nada y una disparatada no se guarda', () => {
    expect(applyTestResults(prs, [squat(140)], season).changes).toEqual([]);
    const typo = applyTestResults(prs, [squat(14)], season);
    expect(typo.prs.backSquat).toBe(140);
    expect(seasonTestMessage(typo)).toContain('No he guardado');
  });

  it('apuntar tarde un test viejo no pisa una marca posterior', () => {
    const out = applyTestResults(prs, [squat(130)], { ...season, prLog: [{ date: '2027-03-01', key: 'backSquat', kg: 140 }] });
    expect(out.prs.backSquat).toBe(140);
  });

  it('si baja el clean & jerk, se avisa de que el clean no se testea', () => {
    const out = applyTestResults(prs, [{ movementId: 'clean-and-jerk', block: 'oly', kg: 90 }], season);
    expect(seasonTestMessage(out)).toContain('Tu clean sigue en 100 kg');
  });

  it('fuera de la temporada solo sube, y con evidencia', () => {
    const other = { season: false, evidence: true, date: '2026-12-01' };
    expect(applyTestResults(prs, [squat(130)], other).prs.backSquat).toBe(140);
    expect(applyTestResults(prs, [squat(145)], other).prs.backSquat).toBe(145);
    const weak = applyTestResults(prs, [squat(145)], { ...other, evidence: false });
    expect(weak.prs.backSquat).toBe(140);
    expect(weak.noEvidence).toHaveLength(1);
  });

  it('cada máximo llega al historial con su marca, y el peso suelto de antes se reparte como siempre', () => {
    const movementIds = ['snatch', 'back-squat'];
    const two = { movementIds, testLoadKg: 67.5, tests: [{ movementId: 'snatch', kg: 67.5 }, { movementId: 'back-squat', kg: 132.5 }] };
    expect(testMarksOf(two).map((t) => [t.key, t.kg])).toEqual([['snatch', 67.5], ['backSquat', 132.5]]);
    expect(testMarksOf({ movementIds, testLoadKg: 70 }).map((t) => t.kg)).toEqual([70, 70]);
    expect(testMarksOf({ movementIds })).toEqual([]);
  });

  it('un error al teclear no llega al historial', () => {
    expect(loggableTests(prs, [squat(14), snatch(72.5)], true).map((t) => t.kg)).toEqual([72.5]);
  });

  it('el máximo es la serie hecha más pesada que no se falló', () => {
    const edit = (rows: ReturnType<typeof row>[], done = rows.length): LiftEdit => ({ rows, done });
    expect(testKgOf(edit([row(120), row(135), row(140, 'fallada')]))).toBe(135);
    expect(testKgOf(edit([row(120), row(135)], 1))).toBe(120);
    expect(testKgOf(edit([row(140)], 0))).toBeNull();
  });
});
