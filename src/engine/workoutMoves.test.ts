import { describe, expect, it } from 'vitest';
import { cleanMove, describeMove, describeMoves, searchMovements } from './workoutMoves';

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
