import { describe, expect, it } from 'vitest';
import type { SessionHistoryEntry } from '../data/athlete/types';
import { seasonWodAt } from '../data/library/temporada2027Wods';
import { generateSessionForDate } from './generateSession';
import { makeProfile } from './__fixtures';
import { seasonWodLevel, seasonWodOutcome } from './seasonWodLevel';
import { activateTemporada } from './temporada2027Setup';
import { serveSeasonWod } from './temporada2027Wod';

/** Semana 2: lunes AMRAP (objetivo 4-5 rondas), martes por tiempo (14-17 min). */
const entry = (date: string, id: string, value: string, extra: Partial<SessionHistoryEntry> = {}): SessionHistoryEntry => ({
  date,
  mesocycleWeek: 1,
  movementIds: [],
  rxOrScaled: 'rx',
  rpe: 7,
  durationMin: 90,
  wodLibraryId: id,
  wodResult: { scoreType: value.includes(':') ? 'time' : 'rounds+reps', value },
  ...extra,
});

const over = [entry('2027-01-11', 't27-2-lun', '7'), entry('2027-01-12', 't27-2-mar', '12:00')];
const under = [entry('2027-01-11', 't27-2-lun', '3'), entry('2027-01-12', 't27-2-mar', '19:00')];

describe('Temporada 2027: tu nivel en los WOD', () => {
  it('compara con el objetivo, y escalar o llegar al tope cuenta como quedarse corto', () => {
    expect(seasonWodOutcome(entry('2027-01-11', 't27-2-lun', '7'))).toBe('sobrado');
    expect(seasonWodOutcome(entry('2027-01-11', 't27-2-lun', '5+10'))).toBe('justo');
    expect(seasonWodOutcome(entry('2027-01-11', 't27-2-lun', '3+2'))).toBe('corto');
    expect(seasonWodOutcome(entry('2027-01-12', 't27-2-mar', '13:30'))).toBe('sobrado');
    expect(seasonWodOutcome(entry('2027-01-11', 't27-2-lun', '7', { rxOrScaled: 'scaled' }))).toBe('corto');
    expect(seasonWodOutcome(entry('2027-01-12', 't27-2-mar', '12:00', { wodResult: { scoreType: 'time', value: 'CAP', capped: true } }))).toBe('corto');
    expect(seasonWodOutcome(entry('2027-01-14', 't27-2-jue', '7'))).toBeNull();
    // Guardado sin apuntar el resultado.
    expect(seasonWodOutcome(entry('2027-01-11', 't27-2-lun', '0'))).toBeNull();
    expect(seasonWodOutcome(entry('2027-01-12', 't27-2-mar', '0:00'))).toBeNull();
    expect(seasonWodOutcome(entry('2027-01-11', 'mayhem-x', '7'))).toBeNull();
  });

  it('hacen falta dos seguidas, y el escalón tiene tope', () => {
    expect(seasonWodLevel(over.slice(0, 1), '2027-01-20')).toBe(0);
    expect(seasonWodLevel(over, '2027-01-20')).toBe(1);
    expect(seasonWodLevel(under, '2027-01-20')).toBe(-1);
    expect(seasonWodLevel([over[0], under[1]], '2027-01-20')).toBe(0);
    const many = Array.from({ length: 20 }, (_, i) => entry(`2027-01-${String(i + 5).padStart(2, '0')}`, 't27-2-lun', '9'));
    expect(seasonWodLevel(many, '2027-02-01')).toBe(3);
    // Solo cuenta lo anterior a ese día.
    expect(seasonWodLevel(over, '2027-01-12')).toBe(0);
  });

  it('el escalón cambia las repeticiones, no el objetivo, y respeta los topes', () => {
    const serve = (id: number, weekday: number, level: number) => serveSeasonWod(seasonWodAt(id, weekday)!, { avoided: new Set(), loadOf: () => undefined, level })!;
    const reps = (level: number) => serve(2, 0, level).blocks.map((b) => b.reps);
    // El último es el GHD, que no cambia con el nivel.
    expect(reps(0)).toEqual(['500 m', '12', '8', '4']);
    expect(reps(1)).toEqual(['550 m', '13', '9', '4']);
    expect(reps(-2)).toEqual(['400 m', '10', '6', '4']);
    expect(serve(2, 0, 1).blocks[0].wodTarget?.display).toBe('4-5 rondas');
    expect(serve(2, 0, 1).blocks[0].notes).toContain('10 % más');
    // Escalera: cambia la cabecera.
    expect(serve(4, 2, 1).blocks[0].format).toBe('For Time · 23-17-10');
    // Toes-to-bar nunca pasa de 50 en la sesión.
    for (let n = 2; n <= 24; n++) {
      for (const weekday of [0, 1, 2, 4, 5]) {
        const w = seasonWodAt(n, weekday)!;
        const t2b = serve(n, weekday, 3).blocks.find((b) => b.movementId === 'toes-to-bar');
        if (!t2b || !/^\d+ rounds/.test(w.header)) continue;
        expect(Number(t2b.reps) * Number(/^(\d+)/.exec(w.header)![1]), w.id).toBeLessThanOrEqual(50);
      }
    }
  });

  it('la sesión del día sale con tu escalón', () => {
    const profile = activateTemporada(makeProfile({}), '2026-12-26');
    const wod = (history: SessionHistoryEntry[]) =>
      generateSessionForDate(profile, history, new Date('2027-01-18T12:00:00'), []).blocks.filter((b) => b.block === 'wod')[0].reps;
    expect(wod(over)).not.toBe(wod([]));
  });
});
