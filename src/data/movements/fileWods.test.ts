import { describe, expect, it } from 'vitest';
import { SEASON_PICKS } from '../library/temporada2027Picks';
import { getCatalogWod } from '../../engine/wodCatalog';
import { fileWods } from './fileWods';

describe('los WOD del documento propio', () => {
  it('entran los 18 en el catálogo, se pueden programar y sin movimientos sueltos', () => {
    expect(fileWods).toHaveLength(18);
    for (const b of fileWods) {
      const w = getCatalogWod(`bm:${b.id}`)!;
      expect(w.usable, `${b.id} ${w.exclusions.join(',')}`).toBe(true);
      expect(w.unresolved, b.id).toEqual([]);
      expect(w.durationMin, b.id).toBeGreaterThan(0);
      expect(w.text, b.id).not.toMatch(/shuttle|\brun\b|carrera/i);
    }
  });

  it('los que cumplen las reglas tienen su día en la temporada', () => {
    const placed = Object.values(SEASON_PICKS).filter((id) => id.startsWith('bm:file-'));
    expect(placed).toHaveLength(11);
  });
});
