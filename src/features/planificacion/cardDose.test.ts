import { describe, it, expect } from 'vitest';
import type { SessionBlockResult } from '../../data/athlete/types';
import { WOD_WARMUP_SUBGROUP } from '../../engine/warmupSubgroups';
import { doseLines, doseOf, repsText, warmupSections } from './cardDose';

const e = (extra: Partial<SessionBlockResult>): SessionBlockResult => ({ block: 'warmup', movementId: 'air-squat', ...extra }) as SessionBlockResult;

describe('dosis de la columna derecha', () => {
  it('series por repeticiones, complejos, olas y sueltas', () => {
    expect(doseOf({ sets: 5, reps: '8' })).toBe('5 × 8');
    expect(doseOf({ sets: 5, reps: '1+1+1', complex: { id: 'c', name: 'c', steps: [] } })).toBe('5 × (1+1+1)');
    expect(doseOf({ sets: 6, waveSize: 3, reps: '3-2-1' })).toBe('2 olas · 3-2-1');
    expect(doseOf({ sets: 3 })).toBe('3 series');
    expect(doseOf({ reps: '1' })).toBe('1 rep');
    expect(doseOf({})).toBe('');
  });

  it('solo las repeticiones peladas llevan «reps»', () => {
    expect(repsText('6 · 4')).toBe('6 · 4 reps');
    expect(repsText('30-45 s')).toBe('30-45 s');
    expect(repsText('8 ligeras')).toBe('8 ligeras');
    expect(repsText('máximo')).toBe('máximo');
  });

  it('una rampa con kilos va un escalón por línea; el resto, en una', () => {
    expect(doseLines('5 a 36 kg · 3 a 60 kg')).toEqual(['5 a 36 kg', '3 a 60 kg']);
    expect(doseLines('PVC · 3-5 reps/posición')).toEqual(['PVC · 3-5 reps/posición']);
    expect(doseLines('6 · 4 reps')).toEqual(['6 · 4 reps']);
  });
});

describe('secciones del calentamiento', () => {
  it('la rampa del WOD se separa en pulso, parecidos y los del WOD, con el consejo una sola vez al final', () => {
    const wod = { subgroup: WOD_WARMUP_SUBGROUP, notes: 'Sube el pulso y haz 3 rondas.' };
    const sections = warmupSections([
      e({ ...wod, movementId: 'row', reps: '2 min' }),
      e({ ...wod, reps: '8 ligeras' }),
      e({ ...wod, movementId: 'thruster', reps: '5 a 25 kg · 3 a 42.5 kg' }),
      e({ ...wod, movementId: 'burpee', reps: '6 · 4' }),
    ]);
    expect(sections.map((s) => [s.label, s.items.length])).toEqual([
      ['Sube el pulso', 1],
      ['Parecidos, suaves', 1],
      ['Con los del WOD', 2],
    ]);
    expect(sections.map((s) => s.note)).toEqual([undefined, undefined, 'Sube el pulso y haz 3 rondas.']);
  });

  it('el general conserva el nombre de cada subgrupo', () => {
    const sections = warmupSections([e({ subgroup: 'Activación', notes: 'A' }), e({ subgroup: 'Activación', notes: 'A' }), e({ subgroup: 'General', notes: 'B' })]);
    expect(sections.map((s) => [s.label, s.items.length, s.note])).toEqual([
      ['Activación', 2, 'A'],
      ['General', 1, 'B'],
    ]);
  });
});
