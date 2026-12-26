import { describe, expect, it } from 'vitest';
import { isTeamWod } from '../data/movements/excluded';
import { getWodCatalog } from './wodCatalog';

describe('WODs en equipo: el atleta entrena solo', () => {
  it('reconoce parejas y equipos, y no los WODs individuales', () => {
    expect(isTeamWod('Parejas, for time: 150 Thruster (75/55 lb)')).toBe(true);
    expect(isTeamWod('AMRAP 15 min (parejas): 2 Rope Climb')).toBe(true);
    expect(isTeamWod('Equipos de 3, for time: 6000m Row')).toBe(true);
    expect(isTeamWod('Rotacion de 3 personas, 6 rondas cada uno')).toBe(true);
    expect(isTeamWod('Tabata (8 rondas cada uno, 20 seg on/10 seg off): Pull-Up')).toBe(false);
    expect(isTeamWod('21-15-9: Thruster, Pull-Up')).toBe(false);
  });

  it('ninguno queda como programable', () => {
    const usable = getWodCatalog().filter((w) => w.usable && isTeamWod(w.text));
    expect(usable.map((w) => w.id)).toEqual([]);
  });
});
