import { describe, expect, it } from 'vitest';
import { buildStrapBlock, clockOf, splitBySession, trimpPoints, withThousands, type StrapActivity, type StrapDay } from './strapDay';

/** Lo que Intervals tenía el 2 de diciembre a las 13:00. */
const act = (id: string, startHour: number, minutes: number, avgHr: number, maxHr: number, trimp: number | null): StrapActivity => ({ id, date: '2026-12-02', startHour, minutes, avgHr, maxHr, trimp, name: 'Entrenamiento' });
const walkA = act('a', 10 + 9 / 60, 6.1, 107, 125, 5);
const lift = act('b', 10 + 24 / 60, 42.5, 122, 151, 55);
const walkB = act('c', 11 + 13 / 60, 8.2, 106, 129, 7);
const at = new Date(2026, 11, 2, 12, 58).getTime();
const day: StrapDay = { date: '2026-12-02', steps: 3099, activities: [walkA, lift, walkB], fetchedAt: at };
/** Cerrada a las 11:07 tras 42 min. */
const session = { startHour: 11 + 7 / 60 - 42 / 60, endHour: 11 + 7 / 60 };

describe('lo que mide la pulsera', () => {
  it('escribe las horas y los miles como se leen', () => {
    expect(clockOf(10.4)).toBe('10:24');
    expect(clockOf(9)).toBe('09:00');
    expect(withThousands(3099)).toBe('3.099');
    expect(withThousands(999)).toBe('999');
    expect(withThousands(1234567)).toBe('1.234.567');
    expect(trimpPoints(55)).toBe(8);
    expect(trimpPoints(12)).toBe(2);
  });

  it('lo que cae en la hora de tu sesión es tu sesión aunque Zepp la parta; lo demás, suelto', () => {
    const { inSession, loose } = splitBySession(day.activities, session);
    expect(inSession.map((a) => a.id)).toEqual(['b']);
    expect(loose.map((a) => a.id)).toEqual(['a', 'c']);
    const pieces = [act('p1', 10.4, 13, 144, 170, 22), act('p2', 10.68, 17, 134, 160, 20)];
    expect(splitBySession(pieces, { startHour: 10.4, endHour: 11 }).inSession).toHaveLength(2);
    expect(splitBySession(day.activities, null).inSession).toEqual([]);
  });

  it('el bloque dice tu sesión, lo suelto y los pasos, con las cifras de hoy', () => {
    const block = buildStrapBlock(day, session, true)!;
    expect(block.items).toEqual([
      { label: 'Tu sesión · 10:24 · 43 min', detail: 'pulso medio 122, máximo 151', value: '≈ −8', sub: 'por el pulso' },
      { label: '2 actividades sueltas · 14 min', detail: '10:09 y 11:13, pulso medio 106, máximo 129', value: '≈ −2' },
      { label: 'Pasos de hoy', value: '3.099' },
    ]);
    expect(block.foot).toBe('Zepp → Intervals · actualizado a las 12:58. Si falta algo, abre Zepp.');
    expect(block.note).toContain('fuerza y halterofilia');
  });

  it('sin una sesión anotada con su hora, cada actividad va por separado, las más largas primero', () => {
    const block = buildStrapBlock(day, null, true)!;
    expect(block.items.map((i) => i.label)).toEqual(['Actividad · 10:24 · 43 min', 'Actividad · 11:13 · 8 min', 'Actividad · 10:09 · 6 min', 'Pasos de hoy']);
    expect(block.note).toBeUndefined();
  });

  it('un día pasado lo dice, y sin actividades ni pasos no hay bloque', () => {
    expect(buildStrapBlock(day, session, false)!.foot).toBe('Zepp → Intervals · datos de ese día.');
    const past = buildStrapBlock(day, session, false)!.items;
    expect(past[past.length - 1].label).toBe('Pasos de ese día');
    expect(buildStrapBlock({ ...day, steps: null, activities: [] }, session, true)).toBeNull();
    expect(buildStrapBlock(null, session, true)).toBeNull();
  });

  it('una actividad sin carga no se inventa un gasto', () => {
    const block = buildStrapBlock({ ...day, steps: null, activities: [{ ...lift, trimp: null }] }, session, true)!;
    expect(block.items[0].value).toBe('—');
  });
});
