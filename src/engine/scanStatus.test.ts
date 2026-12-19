import { describe, expect, it } from 'vitest';
import type { AthleteProfile, WodFact } from '../data/athlete/types';
import { addDaysIso } from './periodization';
import { scanStatus } from './scanStatus';

const TODAY = '2026-12-05';
const wod = (daysAgo: number, extra: Partial<WodFact> = {}): WodFact => ({ date: addDaysIso(TODAY, -daysAgo), part: 1, movementIds: ['thruster', 'kipping-pull-up'], ...extra });
const lighter = (loadKg: number) => ({ scaled: true, scales: [{ movementId: 'thruster', kind: 'peso' as const, loadKg, rxKg: 43 }] });
const profileWith = (archive: WodFact[]) => ({ goals: [], prs: {}, painFlags: [], wodArchive: archive }) as unknown as AthleteProfile;

describe('el estado de los cinco informes del Escáner', () => {
  it('siempre da los cinco, en orden, y sin datos ninguno tiene color', () => {
    const status = scanStatus(profileWith([]), [], TODAY);
    expect(status.chips.map((c) => c.id)).toEqual(['wod', 'movimientos', 'fuerza', 'recuperacion', 'nivel']);
    expect(status.chips.filter((c) => c.tone !== 'none').map((c) => c.id)).not.toContain('movimientos');
    expect(status.headline).toBeNull();
  });

  it('un movimiento que frena pone Movimientos en rojo y lo dice en la frase', () => {
    const archive = [wod(40, lighter(31)), wod(30, lighter(35)), wod(20), wod(10, lighter(37))];
    const status = scanStatus(profileWith(archive), [], TODAY);
    expect(status.chips.find((c) => c.id === 'movimientos')).toMatchObject({ tone: 'bad' });
    expect(status.headline).toMatchObject({ chip: 'movimientos', tone: 'bad', text: 'Te frena: Thruster · bajas el peso en 3 de 4' });
  });

  it('un fallo al calcular no rompe nada', () => {
    const status = scanStatus({} as AthleteProfile, [], TODAY);
    expect(status.chips).toHaveLength(5);
    expect(status.chips.every((c) => c.tone === 'none')).toBe(true);
    expect(status.headline).toBeNull();
  });
});
