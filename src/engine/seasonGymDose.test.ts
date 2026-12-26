import { describe, expect, it } from 'vitest';
import type { SessionHistoryEntry } from '../data/athlete/types';
import { GYM_DOSES, SEASON_WODS, seasonWodAt } from '../data/library/temporada2027Wods';
import { seasonGymDose } from './seasonGymDose';
import { seasonWodOutcome } from './seasonWodLevel';
import { serveSeasonWod } from './temporada2027Wod';
import { scalingAlternatives } from './wodMovements';

/** Un lunes (GHD) o un martes (muscle-up) cerrado. */
const done = (date: string, id: string, extra: Partial<SessionHistoryEntry> = {}): SessionHistoryEntry => ({
  date,
  mesocycleWeek: 1,
  movementIds: [],
  rxOrScaled: 'rx',
  rpe: 7,
  durationMin: 90,
  wodLibraryId: id,
  wodMovementIds: ['ghd-situp', 'bar-muscle-up', 'row'],
  ...extra,
});
const scaled = (movementId: string, substituteId: string): Partial<SessionHistoryEntry> => ({ rxOrScaled: 'scaled', wodScaling: [{ movementId, kind: 'movimiento', substituteId }] });

const mondays = [done('2027-01-11', 't27-2-lun'), done('2027-01-18', 't27-3-lun')];

describe('Temporada 2027: la dosis de GHD y muscle-up', () => {
  it('empieza por abajo y sube un escalón cada vez que se hacen', () => {
    expect(seasonGymDose([], 'ghd-situp', '2027-01-11')).toBe(20);
    expect(seasonGymDose([], 'bar-muscle-up', '2027-01-12')).toBe(5);
    expect(seasonGymDose(mondays, 'ghd-situp', '2027-01-25')).toBe(28);
    // Los lunes no llevan muscle-up: no cuentan para él.
    expect(seasonGymDose(mondays, 'bar-muscle-up', '2027-01-26')).toBe(5);
  });

  it('hacer menos baja; cambiar el muscle-up por otra cosa lo deja igual', () => {
    const lower = [...mondays, done('2027-01-25', 't27-4-lun', scaled('ghd-situp', 'ghd-situp'))];
    expect(seasonGymDose(lower, 'ghd-situp', '2027-02-01')).toBe(24);
    expect(seasonGymDose([...mondays, done('2027-01-25', 't27-4-lun', scaled('ghd-situp', 'abmat-situp'))], 'ghd-situp', '2027-02-01')).toBe(24);
    const tue = [done('2027-01-12', 't27-2-mar'), done('2027-01-19', 't27-3-mar', scaled('bar-muscle-up', 'chest-to-bar-pull-up'))];
    expect(seasonGymDose(tue, 'bar-muscle-up', '2027-01-26')).toBe(6);
    // Cambiado desde la tarjeta: tampoco sube.
    expect(seasonGymDose([done('2027-01-12', 't27-2-mar', { wodMovementIds: ['row'] })], 'bar-muscle-up', '2027-01-19')).toBe(5);
  });

  it('tras tres semanas sin GHD se vuelve atrás', () => {
    expect(seasonGymDose(mondays, 'ghd-situp', '2027-02-15')).toBe(20);
  });

  it('escalarlos no baja las repeticiones del resto del WOD', () => {
    expect(seasonWodOutcome(done('2027-01-11', 't27-2-lun', scaled('ghd-situp', 'ghd-situp')))).toBeNull();
    expect(seasonWodOutcome(done('2027-01-11', 't27-2-lun', scaled('row', 'run')))).toBe('corto');
  });

  it('ni con la dosis más alta se pasan los topes', () => {
    for (const w of SEASON_WODS) {
      for (const id of Object.keys(GYM_DOSES)) {
        if (!w.lines.some(([m]) => m === id)) continue;
        const served = serveSeasonWod(w, { avoided: new Set(), loadOf: () => undefined, doseOf: (m) => Math.max(...GYM_DOSES[m]) })!;
        const per = Number(served.blocks.find((b) => b.movementId === id)!.reps);
        const rounds = /AMRAP/.test(w.header) ? Number(/-(\d+) rounds/.exec(w.goal!)![1]) : /EMOM/.test(w.header) ? Number(/^(\d+)/.exec(w.header)![1]) / w.lines.length : Number(/^(\d+) rounds/.exec(w.header)![1]);
        expect(per * rounds, `${w.id} ${id}`).toBeLessThanOrEqual(id === 'ghd-situp' ? 45 : 10);
      }
    }
  });

  it('el WOD del día lleva la dosis y lo avisa, y se puede anotar dominadas en vez de muscle-up', () => {
    const served = serveSeasonWod(seasonWodAt(2, 1)!, { avoided: new Set(), loadOf: () => undefined, doseOf: () => 10 })!;
    const mu = served.blocks.find((b) => b.movementId === 'bar-muscle-up')!;
    expect(mu.reps).toBe('2');
    expect(mu.notes).toContain('unos 10 en total');
    expect(scalingAlternatives('bar-muscle-up').map((a) => a.id)).toContain('chest-to-bar-pull-up');
  });
});
