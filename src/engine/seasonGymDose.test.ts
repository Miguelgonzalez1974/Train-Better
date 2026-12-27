import { describe, expect, it } from 'vitest';
import type { SessionHistoryEntry } from '../data/athlete/types';
import { gymPiece, seasonGymDose } from './seasonGymDose';
import { scalingAlternatives } from './wodMovements';

/** Un día cerrado con `reps` hechas en la pieza corta. */
const done = (date: string, id: string, reps: number): SessionHistoryEntry => ({ date, mesocycleWeek: 1, movementIds: [id], rxOrScaled: 'rx', rpe: 7, durationMin: 90, gymDone: { [id]: reps } });
const mondays = [done('2027-01-11', 'ghd-situp', 20), done('2027-01-18', 'ghd-situp', 24)];

describe('Temporada 2027: la dosis de GHD y muscle-up', () => {
  it('empieza por abajo y sube un escalón cada vez que haces lo pedido', () => {
    expect(seasonGymDose([], 'ghd-situp', '2027-01-11')).toBe(20);
    expect(seasonGymDose([], 'bar-muscle-up', '2027-01-12')).toBe(5);
    expect(seasonGymDose(mondays, 'ghd-situp', '2027-01-25')).toBe(28);
    // Los lunes no llevan muscle-up: no cuentan para él.
    expect(seasonGymDose(mondays, 'bar-muscle-up', '2027-01-26')).toBe(5);
  });

  it('hacer menos baja un escalón; quitarlo o cambiarlo lo deja igual', () => {
    expect(seasonGymDose([...mondays, done('2027-01-25', 'ghd-situp', 21)], 'ghd-situp', '2027-02-01')).toBe(24);
    expect(seasonGymDose([...mondays, { ...done('2027-01-25', 'ghd-situp', 0), gymDone: undefined }], 'ghd-situp', '2027-02-01')).toBe(28);
  });

  it('tras tres semanas sin GHD se vuelve atrás', () => {
    expect(seasonGymDose(mondays, 'ghd-situp', '2027-02-15')).toBe(20);
  });

  it('la pieza reparte la dosis y se puede cambiar el muscle-up por dominadas', () => {
    expect(gymPiece('ghd-situp', 40)).toMatchObject({ sets: 4, reps: '10' });
    expect(gymPiece('bar-muscle-up', 8)).toMatchObject({ sets: 8, reps: '1' });
    expect(scalingAlternatives('bar-muscle-up').map((a) => a.id)).toContain('chest-to-bar-pull-up');
  });
});
