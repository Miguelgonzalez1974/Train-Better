import { describe, it, expect } from 'vitest';
import type { PersonalRecords } from '../data/athlete/types';
import { temporadaStrengthBlock } from './temporada2027Blocks';
import { temporadaDay } from './temporada2027';
import { seasonBars, seasonStretches, seasonWeekDays } from './temporada2027View';

const prs = { backSquat: 140, frontSquat: 115, benchPress: 100, deadlift: 180, strictPress: 60, clean: 100, snatch: 70, cleanAndJerk: 95 } as PersonalRecords;
const text = (n: number, weekday: number): string => seasonWeekDays(n, prs)[weekday].lines.map((l) => `${l.label}: ${l.text}`).join(' | ');

describe('la temporada de un vistazo', () => {
  it('26 barras: los tests a tope, las semanas suaves más bajas que sus vecinas y el cierre a ras', () => {
    const bars = seasonBars();
    expect(bars).toHaveLength(26);
    expect(bars[0].height).toBe(1);
    expect(bars[6].height).toBeLessThan(bars[5].height); // semana 7, suave
    expect(bars[25].height).toBeLessThan(0.2);
    expect(bars.every((b) => b.height > 0 && b.height <= 1)).toBe(true);
  });

  it('los tramos cubren las 26 semanas seguidas, con sus fechas', () => {
    const stretches = seasonStretches();
    expect(stretches.map((s) => s.block)).toEqual(['tests', 'base', 'tecnica', 'santa', 'fuerza', 'pico', 'tests', 'cierre']);
    expect(stretches[0]).toMatchObject({ from: 1, to: 1, start: '2027-01-04', end: '2027-01-09' });
    expect(stretches[1]).toMatchObject({ from: 2, to: 7, start: '2027-01-11' });
    expect(stretches[stretches.length - 1].end).toBe('2027-06-30');
    expect(stretches.reduce((n, s) => n + s.to - s.from + 1, 0)).toBe(26);
  });

  it('la semana 2 trae la fuerza, el complejo y la gimnasia de cada día', () => {
    expect(text(2, 0)).toContain('Gimnasia: Handstand walk');
    expect(text(2, 0)).toContain('Fuerza: Back Squat 5×8 · 65 %');
    expect(text(2, 0)).toContain('Snatch a tres alturas 5×(1+1+1)');
    expect(text(2, 3)).toContain('suave');
    expect(text(2, 5)).not.toContain('Gimnasia');
  });

  it('los kilos son los mismos que pondrá la sesión', () => {
    const lift = temporadaDay('2027-01-11')!.strength[0];
    const block = temporadaStrengthBlock(lift, { prs, loadFactor: 1, setsDelta: 0 });
    expect(text(2, 0)).toContain(`${String(block.loadKg).replace('.', ',')} kg`);
  });

  it('semana de tests, festivo y cierre se dicen tal cual', () => {
    expect(text(1, 0)).toContain('Back Squat · máximo');
    expect(text(1, 1)).toContain('Test: Fran');
    expect(text(1, 2)).toContain('Festivo (Reyes)');
    expect(text(26, 0)).toContain('Cierre de temporada');
  });

  it('sin marcas no se inventan kilos', () => {
    // El WOD es un texto real y puede traer su carga de origen; lo que no se inventa son los kilos de la fuerza y el oly.
    expect(seasonWeekDays(2, {} as PersonalRecords)[0].lines.filter((l) => l.label !== 'WOD').map((l) => l.text).join(' ')).not.toContain('kg');
  });
});
