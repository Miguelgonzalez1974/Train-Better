import { describe, expect, it } from 'vitest';
import { OTHER_KINDS, otherDaySession, otherKindInfo, otherNote, otherTitle } from './otherActivity';

describe('otherActivity', () => {
  it('cada tipo tiene nombre y minutos razonables', () => {
    expect(OTHER_KINDS.map((k) => k.id)).toEqual(['clase', 'running', 'bici', 'fuerza', 'equipo', 'otro']);
    for (const k of OTHER_KINDS) {
      expect(k.title.length).toBeGreaterThan(2);
      expect(k.minutes).toBeGreaterThanOrEqual(30);
    }
    expect(otherKindInfo('running').minutes).toBe(45);
  });

  it('el nombre propio sustituye al del tipo y se limpia', () => {
    expect(otherTitle({ kind: 'clase' })).toBe('Clase de CrossFit');
    expect(otherTitle({ kind: 'bici', name: '  Spinning   de   tarde ' })).toBe('Spinning de tarde');
    expect(otherTitle({ kind: 'otro', name: '   ' })).toBe('Otra actividad');
  });

  it('la nota es lo que se escribió, con sus líneas', () => {
    expect(otherNote({ kind: 'clase' })).toContain('sin detalle de bloques');
    expect(otherNote({ kind: 'clase', wod: '  21-15-9  \n thrusters   43 kg \n\n\n\npull-ups  ' })).toBe('21-15-9\nthrusters 43 kg\n\npull-ups');
    // Con resultado no se dice que solo hay esfuerzo y minutos.
    expect(otherNote({ kind: 'clase', scored: true })).toBe('');
  });

  it('la sesión guardada es un día propio, sin bloques ni series y editado por el atleta', () => {
    const s = otherDaySession('2026-11-21', 2, { kind: 'running', wod: '8 km' });
    expect(s).toMatchObject({ date: '2026-11-21', isRestDay: false, source: 'custom', swapLabel: 'Otra cosa', editedByAthlete: true, customTitle: 'Running' });
    expect(s.blocks).toEqual([]);
    expect(s.customNote).toContain('8 km');
  });
});
