import { describe, expect, it } from 'vitest';
import { cleanMove, describeMove, describeMoves, editRow, lastMoveRows, liftLogOf, searchMovements, withRows } from './workoutMoves';

describe('los movimientos de un entreno añadido a mano', () => {
  it('se busca en el catálogo sin acentos ni mayúsculas y con todas las palabras', () => {
    const hits = searchMovements('HIP thrust');
    expect(hits.map((h) => h.id)).toContain('hip-thrust');
    expect(searchMovements('zzzz')).toEqual([]);
    expect(searchMovements('   ')).toEqual([]);
  });

  it('los que empiezan por lo escrito van primero', () => {
    const hits = searchMovements('lunge');
    expect(hits.length).toBeGreaterThan(1);
    expect(hits[0].name.toLowerCase()).toMatch(/lunge/);
  });

  it('limpia series, reps y kilos; sin nombre no hay movimiento', () => {
    expect(cleanMove({ name: '  Puente   de glúteo ', sets: 3.4, reps: 12, kg: 20 })).toEqual({ name: 'Puente de glúteo', sets: 3, reps: 12, kg: 20 });
    expect(cleanMove({ name: 'Plancha', sets: 0, reps: -2, kg: 0 })).toEqual({ name: 'Plancha', sets: 1, reps: 1 });
    expect(cleanMove({ name: '   ', sets: 3, reps: 10 })).toBeNull();
    expect(cleanMove({ name: 'Hip thrust', movementId: 'hip-thrust', sets: 3, reps: 10, kg: 42.5 })).toMatchObject({ movementId: 'hip-thrust', kg: 42.5 });
  });

  it('se dice en una línea', () => {
    expect(describeMove({ name: 'Puente de glúteo', sets: 3, reps: 12, kg: 20 })).toBe('Puente de glúteo 3×12 · 20 kg');
    expect(describeMove({ name: 'Elevación de talones', sets: 3, reps: 15 })).toBe('Elevación de talones 3×15');
    expect(describeMove({ name: 'Hip thrust', sets: 4, reps: 8, kg: 42.5 })).toBe('Hip thrust 4×8 · 42,5 kg');
    expect(describeMoves(undefined)).toBe('');
  });
});

describe('serie a serie', () => {
  const press = withRows({ movementId: 'strict-press', name: 'Strict Press', sets: 1, reps: 10 }, [
    { reps: 10, kg: 20 },
    { reps: 10, kg: 20 },
    { reps: 10, kg: 20 },
    { reps: 8, kg: 30 },
  ]);

  it('el resumen sale de las series y se dice con los pesos de cada una', () => {
    expect(press).toMatchObject({ sets: 4, reps: 8, kg: 30 });
    expect(describeMove(press)).toBe('Strict Press 10-10-10-8 reps · 20-20-20-30 kg');
    expect(describeMove(withRows(press, [{ reps: 12, kg: 7 }, { reps: 12, kg: 7 }]))).toBe('Strict Press 2×12 · 7 kg');
    expect(cleanMove({ ...press, rows: [{ reps: 0, kg: -3 }] })).toMatchObject({ sets: 1, rows: [{ reps: 1 }] });
  });

  it('cambiar una serie arrastra las siguientes que llevaban lo mismo, no las anteriores', () => {
    const rows = [{ reps: 10, kg: 20 }, { reps: 10, kg: 20 }, { reps: 10, kg: 20 }];
    expect(editRow(rows, 1, { kg: 30 })).toEqual([{ reps: 10, kg: 20 }, { reps: 10, kg: 30 }, { reps: 10, kg: 30 }]);
    expect(editRow(rows, 2, { reps: 6 })).toEqual([{ reps: 10, kg: 20 }, { reps: 10, kg: 20 }, { reps: 6, kg: 20 }]);
    expect(editRow(rows, 0, { kg: null })).toEqual([{ reps: 10 }, { reps: 10 }, { reps: 10 }]);
  });

  it('se entiende lo que se dice en español y en gimnasio', () => {
    const first = (q: string) => searchMovements(q)[0]?.id;
    expect(first('elevaciones laterales')).toBe('lateral-raise');
    expect(first('curl martillo')).toBe('hammer-curl');
    expect(first('barbell biceps curl')).toBe('bicep-curl');
    expect(first('shoulder press')).toBe('strict-press');
  });

  const workout = (date: string, moves = [press]) => ({ id: `w-${date}`, date, time: '18:00', kind: 'fuerza' as const, minutes: 40, rpe: 6, moves });

  it('la última vez sale del entreno añadido o de las series de una sesión, lo que sea más reciente', () => {
    const profile = { workouts: [workout('2026-12-10')], workLog: [{ date: '2026-12-15', movementId: 'strict-press', block: 'strength' as const, setNumber: 1, kg: 40, reps: 5 }] };
    expect(lastMoveRows(profile, press, '2026-12-23')).toEqual({ date: '2026-12-15', rows: [{ reps: 5, kg: 40 }] });
    expect(lastMoveRows({ workouts: profile.workouts }, press, '2026-12-23')?.date).toBe('2026-12-10');
    expect(lastMoveRows(profile, press, '2026-12-23', 'w-2026-12-10')?.date).toBe('2026-12-15');
    expect(lastMoveRows(profile, { name: 'Algo mío' }, '2026-12-23')).toBeNull();
  });

  it('los levantamientos anotados entran en el historial; los accesorios no, y el registro manda si ya estaba', () => {
    const curl = withRows({ movementId: 'hammer-curl', name: 'Hammer Curl', sets: 1, reps: 10 }, [{ reps: 10, kg: 10 }]);
    const log = liftLogOf({ workouts: [workout('2026-12-23', [press, curl])] });
    expect(log.map((s) => [s.movementId, s.setNumber, s.kg])).toEqual([
      ['strict-press', 1, 20],
      ['strict-press', 2, 20],
      ['strict-press', 3, 20],
      ['strict-press', 4, 30],
    ]);
    const stored = [{ date: '2026-12-23', movementId: 'strict-press', block: 'strength' as const, setNumber: 1, kg: 50, reps: 5 }];
    expect(liftLogOf({ workLog: stored, workouts: [workout('2026-12-23')] })).toBe(stored);
  });
});
