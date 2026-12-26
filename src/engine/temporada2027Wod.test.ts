import { describe, expect, it } from 'vitest';
import { getMovementById } from '../data/movements';
import { getLibraryWod, libraryWods } from '../data/library/libraryWods';
import { SEASON_WODS, seasonWodAt, type SeasonWod } from '../data/library/temporada2027Wods';
import { adaptLines, serveSeasonWod } from './temporada2027Wod';
import { TEMPORADA_WEEKS } from './temporada2027';
import { explainWod } from './wodExplain';
import { getCatalogWod, getWodCatalog } from './wodCatalog';
import { generateSessionForDate } from './generateSession';
import { activateTemporada } from './temporada2027Setup';
import { makeProfile } from './__fixtures';
import { getWodScoreType } from './wodScoring';
import { wodCapFor } from './wodCap';
import type { MovementPattern } from '../data/movements/types';

const main = SEASON_WODS.filter((w) => !w.id.endsWith('-jue'));
const day = (w: SeasonWod) => w.id.slice(-3);

/** Repeticiones de una escalera o una cantidad suelta. */
const reps = (qty: string) => qty.split('-').reduce((n, x) => n + Number.parseFloat(x), 0);

/** Cuántas repeticiones de esos movimientos salen en el WOD entero (en un AMRAP, haciendo las rondas del objetivo alto). */
function volume(w: SeasonWod, ids: string[]): number {
  const perRound = w.lines.filter(([id]) => ids.includes(id)).reduce((n, [, q]) => n + reps(q), 0);
  if (perRound === 0) return 0;
  if (/AMRAP/.test(w.header)) return perRound * Number(/-(\d+) rounds/.exec(w.goal ?? '')![1]);
  if (/EMOM/.test(w.header)) return perRound * Math.round(Number(/^(\d+)/.exec(w.header)![1]) / w.lines.length);
  return perRound * Number(/^(\d+) rounds/.exec(w.header)?.[1] ?? 1);
}

const has = (w: SeasonWod, ids: string[]) => w.lines.some(([id]) => ids.includes(id));

describe('Temporada 2027: los WOD escritos', () => {
  it('hay uno cada día de entreno de las semanas 2 a 24', () => {
    for (const w of TEMPORADA_WEEKS.filter((x) => x.n >= 2 && x.n <= 24)) {
      for (const weekday of [0, 1, 2, 3, 4, 5]) expect(seasonWodAt(w.n, weekday), `semana ${w.n} día ${weekday}`).not.toBeNull();
    }
    expect(seasonWodAt(1, 0)).toBeNull();
    expect(seasonWodAt(25, 0)).toBeNull();
    expect(main).toHaveLength(115);
  });

  it('usan movimientos que existen y la explicación los lee enteros', () => {
    for (const w of SEASON_WODS) {
      for (const [id] of w.lines) expect(getMovementById(id), `${w.id}: ${id}`).toBeDefined();
      const explained = explainWod(w.original);
      expect(explained, w.id).not.toBeNull();
      expect(explained!.untranslated, w.id).toEqual([]);
    }
  });

  it('GHD los lunes y muscle-ups los martes de cada semana de carga, y tope de toes-to-bar y dominadas', () => {
    for (const w of main) {
      // La 24 es la puesta a punto antes de los tests: lleva WOD de descarga.
      const loaded = !TEMPORADA_WEEKS[w.week - 1].soft && w.week !== 24;
      expect(has(w, ['ghd-situp']), `${w.id} GHD`).toBe(loaded && day(w) === 'lun');
      expect(has(w, ['bar-muscle-up']), `${w.id} muscle-up`).toBe(loaded && day(w) === 'mar');
    }
    for (const w of SEASON_WODS) {
      expect(volume(w, ['toes-to-bar']), `${w.id} T2B`).toBeLessThanOrEqual(50);
      expect(volume(w, ['chest-to-bar-pull-up']), `${w.id} C2B`).toBeLessThanOrEqual(60);
    }
  });

  it('cada día respeta lo que lleva de fuerza y oly', () => {
    for (const w of main) {
      const d = day(w);
      // Sentadilla el lunes y el sábado: sin más sentadilla en el WOD (salvo el aire libre de una descarga).
      if (d === 'lun' || d === 'sab') expect(has(w, ['wall-ball', 'thruster', 'dumbbell-thruster', 'air-squat']), w.id).toBe(false);
      // Peso muerto el viernes: sin bisagra.
      if (d === 'vie') expect(has(w, ['kettlebell-swing-russian', 'kettlebell-swing-american', 'dumbbell-snatch', 'deadlift']), w.id).toBe(false);
      expect(has(w, ['deadlift', 'snatch', 'clean-and-jerk', 'power-snatch', 'power-clean', 'shoulder-to-overhead']), w.id).toBe(false);
      // Antes del clean & jerk del martes: sin empujes ni cargadas.
      if (d === 'mar') expect(has(w, ['push-up', 'hand-release-push-up', 'wall-walk', 'dumbbell-hang-clean', 'thruster']), w.id).toBe(false);
    }
  });

  it('no se repite ningún WOD fuera de las descargas', () => {
    const loaded = main.filter((w) => !TEMPORADA_WEEKS[w.week - 1].soft);
    expect(new Set(loaded.map((w) => w.original)).size).toBe(loaded.length);
  });

  it('el catálogo los encuentra pero no los sortea', () => {
    expect(getLibraryWod('t27-2-lun')?.header).toBe('18 min AMRAP');
    expect(getCatalogWod('lib:t27-2-lun')?.name).toBe('Temporada 2027 · semana 2');
    expect(libraryWods.some((w) => w.id.startsWith('t27'))).toBe(false);
    expect(getWodCatalog().some((w) => w.id.startsWith('lib:t27'))).toBe(false);
  });

  it('con la rodilla mal cambia solo lo que la toca', () => {
    const knee = new Set<MovementPattern>(['squat', 'lunge', 'jump', 'impact']);
    for (const w of SEASON_WODS) {
      const out = adaptLines(w.lines, knee);
      expect(out, w.id).not.toBeNull();
      for (const [id] of out!.lines) expect(['run', 'wall-ball', 'thruster', 'burpee', 'box-jump-over', 'double-under'], w.id).not.toContain(id);
    }
    const served = serveSeasonWod(seasonWodAt(2, 1)!, { avoided: knee, loadOf: () => undefined })!;
    expect(served.blocks[0]).toMatchObject({ movementId: 'row', reps: '500 m' });
    expect(served.swaps.length).toBeGreaterThan(0);
  });
});

describe('Temporada 2027: el WOD en la sesión', () => {
  const profile = activateTemporada(makeProfile({ bodyweightLog: [{ date: '2026-12-20', kg: 80 }] } as never), '2026-12-26');
  const at = (iso: string, p = profile) => generateSessionForDate(p, [], new Date(`${iso}T12:00:00`), []);
  const wod = (iso: string, p = profile) => at(iso, p).blocks.filter((b) => b.block === 'wod');

  it('sale el escrito, con su tope, su puntuación y el jueves suave', () => {
    const tuesday = at('2027-01-12');
    expect(wod('2027-01-12')[0].wodLibraryId).toBe('t27-2-mar');
    expect(getWodScoreType(tuesday)).toBe('time');
    expect(wodCapFor(tuesday)).toEqual({ seconds: 21 * 60, kind: 'cap' });
    expect(wodCapFor(at('2027-01-11'))).toEqual({ seconds: 18 * 60, kind: 'amrap' });
    const thursday = at('2027-01-14');
    expect(wod('2027-01-14')[0].wodLibraryId).toBe('t27-2-jue');
    expect(wodCapFor(thursday)).toEqual({ seconds: 45 * 60, kind: 'amrap' });
    expect(wod('2027-04-16').map((b) => b.movementId)).toEqual(seasonWodAt(15, 4)!.lines.map(([id]) => id));
  });

  it('con molestia de rodilla se sigue haciendo el de la temporada, adaptado', () => {
    const sore = { ...profile, painFlags: [{ id: 'p', area: 'rodilla' as const, createdDate: '2027-01-10', until: '2027-01-20' }] };
    const blocks = wod('2027-01-12', sore);
    expect(blocks[0].wodLibraryId).toBe('t27-2-mar');
    expect(blocks.map((b) => b.movementId)).not.toContain('run');
  });
});
