import { describe, expect, it } from 'vitest';
import { getMovementById } from '../data/movements';
import { getLibraryWod, libraryWods } from '../data/library/libraryWods';
import { SEASON_PICKS } from '../data/library/temporada2027Picks';
import { SEASON_WODS, seasonEasyAt } from '../data/library/temporada2027Wods';
import { adaptLines } from './temporada2027Wod';
import { explainWod } from './wodExplain';
import { getCatalogWod, getWodCatalog } from './wodCatalog';
import { generateSessionForDate, toHistoryEntry } from './generateSession';
import { activateTemporada } from './temporada2027Setup';
import { makeProfile } from './__fixtures';
import { wodCapFor } from './wodCap';
import type { MovementPattern } from '../data/movements/types';

describe('Temporada 2027: el jueves suave', () => {
  it('hay uno cada semana de la 2 a la 24, sin carrera, y la explicación lo lee entero', () => {
    expect(SEASON_WODS).toHaveLength(23);
    expect(seasonEasyAt(1)).toBeNull();
    expect(seasonEasyAt(25)).toBeNull();
    for (const w of SEASON_WODS) {
      for (const [id] of w.lines) expect(getMovementById(id), `${w.id}: ${id}`).toBeDefined();
      expect(w.lines.map(([id]) => id), w.id).not.toContain('run');
      expect(explainWod(w.original)!.untranslated, w.id).toEqual([]);
    }
  });

  it('el catálogo lo encuentra pero no lo sortea', () => {
    expect(getCatalogWod('lib:t27-2-jue')?.name).toBe('Temporada 2027 · semana 2');
    expect(getLibraryWod('t27-2-jue')?.header).toBe('45 min AMRAP');
    expect(libraryWods.some((w) => w.id.startsWith('t27'))).toBe(false);
    expect(getWodCatalog().some((w) => w.id.startsWith('lib:t27'))).toBe(false);
  });

  it('con la rodilla mal cambia solo lo que la toca', () => {
    const knee = new Set<MovementPattern>(['squat', 'lunge', 'jump', 'impact']);
    for (const w of SEASON_WODS) {
      const out = adaptLines(w.lines, knee);
      expect(out, w.id).not.toBeNull();
      for (const [id] of out!.lines) expect(['double-under', 'run'], w.id).not.toContain(id);
    }
  });
});

describe('Temporada 2027: el WOD en la sesión', () => {
  const profile = activateTemporada(makeProfile({ bodyweightLog: [{ date: '2026-12-20', kg: 80 }] } as never), '2026-12-26');
  const at = (iso: string, p = profile) => generateSessionForDate(p, [], new Date(`${iso}T12:00:00`), []);
  const idOf = (iso: string, p = profile) => {
    const b = at(iso, p).blocks.find((x) => x.block === 'wod')!;
    return b.wodCatalogId ?? `lib:${b.wodLibraryId}`;
  };

  it('sale el WOD real fijado para cada día y el jueves el suave', () => {
    for (const date of ['2027-01-11', '2027-01-12', '2027-01-13', '2027-01-15', '2027-01-16', '2027-04-21', '2027-06-09']) expect(idOf(date), date).toBe(SEASON_PICKS[date]);
    expect(idOf('2027-01-14')).toBe('lib:t27-2-jue');
    expect(wodCapFor(at('2027-01-14'))).toEqual({ seconds: 45 * 60, kind: 'amrap' });
  });

  it('el GHD los lunes y los muscle-ups los martes van en una pieza aparte, no en las descargas', () => {
    const piece = (iso: string) => at(iso).blocks.filter((b) => b.block === 'accessory' && /ghd-situp|bar-muscle-up/.test(b.movementId));
    expect(piece('2027-01-11')).toMatchObject([{ movementId: 'ghd-situp', sets: 4, reps: '5' }]);
    expect(piece('2027-01-12')).toMatchObject([{ movementId: 'bar-muscle-up', sets: 5, reps: '1' }]);
    expect(piece('2027-01-13')).toEqual([]);
    expect(piece('2027-02-15')).toEqual([]);
    expect(at('2027-01-11').blocks.filter((b) => b.block === 'wod').map((b) => b.movementId)).not.toContain('ghd-situp');
  });

  it('al cerrar se guardan las repeticiones hechas de la pieza', () => {
    const monday = at('2027-01-11');
    expect(toHistoryEntry(monday, 'rx', 7, 100).gymDone).toEqual({ 'ghd-situp': 20 });
    const fewer = { ...monday, blocks: monday.blocks.map((b) => (b.movementId === 'ghd-situp' ? { ...b, loggedSets: 3 } : b)) };
    expect(toHistoryEntry(fewer, 'rx', 7, 100).gymDone).toEqual({ 'ghd-situp': 15 });
  });

  it('con molestia de rodilla se cambia por otro que no la toque', () => {
    const sore = { ...profile, painFlags: [{ id: 'p', area: 'rodilla' as const, createdDate: '2027-01-10', until: '2027-01-20' }] };
    const blocks = at('2027-01-12', sore).blocks.filter((b) => b.block === 'wod');
    expect(blocks.length).toBeGreaterThan(0);
    expect(idOf('2027-01-12', sore)).not.toBe(SEASON_PICKS['2027-01-12']);
  });
});
