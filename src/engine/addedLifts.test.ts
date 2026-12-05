import { describe, expect, it } from 'vitest';
import type { DailySession, PersonalRecords, WorkSetEntry } from '../data/athlete/types';
import { getMovementById } from '../data/movements';
import { addSet, changeReps, dropSet, frequentLifts, lastLift, liftChoices, liftSummary, newAddedLift, noteForLifts, searchLifts, settledLift, withAddedLifts } from './addedLifts';
import { toHistoryEntry } from './generateSession';
import { commitOf, initialEdit, liftPlanOf, setDone } from './liftSets';

const set = (date: string, movementId: string, setNumber: number, kg: number, reps: number, extra: Partial<WorkSetEntry> = {}): WorkSetEntry => ({ date, movementId, block: 'strength', setNumber, kg, reps, ...extra });
const squat = getMovementById('back-squat')!;
const prs = { backSquat: 140 } as unknown as PersonalRecords;
const log = [set('2026-11-20', 'back-squat', 1, 90, 5), set('2026-11-30', 'back-squat', 1, 95, 3), set('2026-11-30', 'back-squat', 2, 100, 3), set('2026-11-30', 'back-squat', 3, 110, 1, { quality: 'fallada' })];

describe('ejercicios añadidos', () => {
  it('solo se eligen movimientos de fuerza u halterofilia, sin repetidos', () => {
    const ids = liftChoices().map((m) => m.id);
    expect(ids).toContain('back-squat');
    expect(ids).toContain('snatch');
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('primero los que más haces, y se completa con los de siempre', () => {
    const top = frequentLifts([...log, set('2026-11-21', 'front-squat', 1, 80, 3)]).map((m) => m.id);
    expect(top[0]).toBe('back-squat');
    expect(top).toHaveLength(7);
    expect(new Set(frequentLifts([]).map((m) => m.id))).toEqual(new Set(['back-squat', 'deadlift', 'clean-and-jerk', 'snatch', 'bench-press', 'push-press', 'front-squat']));
  });

  it('se busca en inglés o en español', () => {
    expect(searchLifts('back squat')[0].id).toBe('back-squat');
    expect(searchLifts('peso muerto')[0].id).toBe('deadlift');
    expect(searchLifts('Press banca')[0].id).toBe('bench-press');
    expect(searchLifts('  ')).toEqual([]);
  });

  it('sale con las series de la última vez, sin las falladas', () => {
    expect(lastLift(log, 'back-squat', '2026-12-05')).toMatchObject({ date: '2026-11-30', topKg: 100 });
    const block = newAddedLift(squat, { workLog: log, prs, dateIso: '2026-12-05' });
    expect(block).toMatchObject({ block: 'strength', movementId: 'back-squat', sets: 2, reps: '3', loadKg: 100 });
    expect(liftPlanOf(block)!.rows.map((r) => r.plannedKg)).toEqual([95, 100]);
  });

  it('sin registro: tres triples al 60 % de la marca; sin marca, la barra', () => {
    expect(newAddedLift(squat, { workLog: [], prs, dateIso: '2026-12-05' })).toMatchObject({ sets: 3, reps: '3', loadKg: 85 });
    expect(newAddedLift(squat, { workLog: [], dateIso: '2026-12-05' }).loadKg).toBe(20);
  });

  it('se añaden y quitan series y se cambian las repeticiones, también por encima de 12', () => {
    const block = newAddedLift(squat, { workLog: [], prs, dateIso: '2026-12-05' });
    let edit = initialEdit(liftPlanOf(block)!, []);
    edit = addSet(edit);
    expect(edit.rows.map((r) => r.n)).toEqual([1, 2, 3, 4]);
    expect(edit.done).toBe(4);
    edit = changeReps(edit, 0, 12);
    expect(edit.rows.every((r) => r.reps === 15)).toBe(true);
    edit = dropSet(dropSet(dropSet(edit)));
    expect(dropSet(edit).rows).toHaveLength(1);
    const settled = settledLift(block, edit)!;
    expect(settled).toMatchObject({ sets: 1, reps: '15', loadKg: 85, logAsSingle: true });
    // Y se puede volver a abrir tal como quedó.
    expect(liftPlanOf(settled)!.rows).toEqual([{ n: 1, reps: 15, plannedKg: 85 }]);
    expect(commitOf(edit).write).toHaveLength(1);
  });

  it('sin ninguna serie hecha no se guarda', () => {
    const block = newAddedLift(squat, { workLog: [], prs, dateIso: '2026-12-05' });
    expect(settledLift(block, setDone(initialEdit(liftPlanOf(block)!, []), 0))).toBeNull();
  });

  it('el resumen dice series y kilos', () => {
    expect(liftSummary(newAddedLift(squat, { workLog: [], prs, dateIso: '2026-12-05' }))).toBe('3×3 · 85 kg');
    expect(liftSummary(newAddedLift(squat, { workLog: log, prs, dateIso: '2026-12-05' }))).toBe('2 series · hasta 100 kg');
  });

  it('con ejercicios, la nota deja de decir que no hay detalle', () => {
    expect(noteForLifts('Registrado solo con esfuerzo y minutos, sin detalle de bloques.')).toBe('');
    expect(noteForLifts('Registrado sin detalle de bloques. Resultado: 12 rondas.')).toBe('Resultado: 12 rondas.');
    expect(noteForLifts('Back squat 5x3')).toBe('Back squat 5x3');
  });

  it('la sesión escrita con sus ejercicios cuenta esos movimientos en el historial', () => {
    const own: DailySession = { date: '2026-12-05', mesocycleWeek: 0, isRestDay: false, blocks: [], source: 'custom', customNote: 'Clase', swapLabel: 'Tu sesión' };
    const done = withAddedLifts(own, [newAddedLift(squat, { workLog: [], prs, dateIso: '2026-12-05' })]);
    expect(done.customNote).toBe('Clase');
    expect(toHistoryEntry(done, 'rx', 8, 60).movementIds).toEqual(['back-squat']);
    expect(withAddedLifts(own, [])).toMatchObject({ blocks: [], customNote: 'Clase' });
  });
});
