import { describe, it, expect } from 'vitest';
import type { SessionBlockResult } from '../../data/athlete/types';
import { stripItems } from './BlockStrip';

const e = (extra: Partial<SessionBlockResult>): SessionBlockResult => ({ block: 'strength', movementId: 'back-squat', reps: '5', ...extra }) as SessionBlockResult;

describe('tira de movimientos de un bloque plegado', () => {
  it('fuerza: cada ejercicio con sus series, repeticiones y carga', () => {
    const items = stripItems('strength', [e({ sets: 4, reps: '9', loadKg: 35 }), e({ movementId: 'front-squat', sets: 3, reps: '12-15' })]);
    expect(items).toHaveLength(2);
    expect(items[0].detail).toContain('4 × 9');
    expect(items[0].detail).toContain('35');
    expect(items[1].detail).toBe('3 × 12-15');
  });

  it('un solo levantamiento no lleva tira: el resumen del bloque ya lo dice todo', () => {
    expect(stripItems('oly', [e({ block: 'oly', movementId: 'snatch', sets: 3, reps: '1+1', loadKg: 27.5 })])).toEqual([]);
    expect(stripItems('strength', [e({ sets: 5, reps: '5', loadKg: 80 })])).toEqual([]);
  });

  it('calentamiento y vuelta a la calma no llevan tira', () => {
    expect(stripItems('warmup', [e({ block: 'warmup' })])).toEqual([]);
    expect(stripItems('cooldown', [e({ block: 'cooldown' })])).toEqual([]);
  });

  it('WOD: cada movimiento una sola vez, aunque se repita', () => {
    const items = stripItems('wod', [e({ block: 'wod', movementId: 'thruster', loadKg: 42.5 }), e({ block: 'wod', movementId: 'burpee' }), e({ block: 'wod', movementId: 'thruster' })]);
    expect(items.map((i) => i.id)).toEqual(['thruster', 'burpee']);
    expect(items[0].detail).toContain('42');
  });

  it('oly: sin el calentamiento de barra ni el técnico del complejo', () => {
    const items = stripItems('oly', [e({ block: 'oly', movementId: 'muscle-snatch', reps: '2-3' }), e({ block: 'oly', movementId: 'snatch', sets: 3, reps: '1+1', loadKg: 27.5 })]);
    expect(items).toEqual([]); // un solo levantamiento de trabajo
  });
});
