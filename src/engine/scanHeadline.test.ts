import { describe, expect, it } from 'vitest';
import type { AthleteProfile, WodFact } from '../data/athlete/types';
import { addDaysIso } from './periodization';
import { scanHeadline } from './scanHeadline';

const TODAY = '2026-12-05';
const wod = (daysAgo: number, extra: Partial<WodFact> = {}): WodFact => ({ date: addDaysIso(TODAY, -daysAgo), part: 1, movementIds: ['thruster', 'kipping-pull-up'], ...extra });
const lighter = (loadKg: number) => ({ scaled: true, scales: [{ movementId: 'thruster', kind: 'peso' as const, loadKg, rxKg: 43 }] });
const profileWith = (archive: WodFact[]) => ({ goals: [], prs: {}, painFlags: [], wodArchive: archive }) as unknown as AthleteProfile;

describe('la frase de la tarjeta del Escáner', () => {
  it('sin nada que decir devuelve null y la tarjeta enseña qué mira', () => {
    expect(scanHeadline(profileWith([]), [], TODAY)).toBeNull();
  });

  it('lo primero que dice es el movimiento que más te frena', () => {
    const archive = [wod(40, lighter(31)), wod(30, lighter(35)), wod(20), wod(10, lighter(37))];
    expect(scanHeadline(profileWith(archive), [], TODAY)).toBe('Te frena: Thruster · bajas el peso en 3 de 4');
  });

  it('un fallo al calcular no rompe nada', () => {
    expect(scanHeadline({} as AthleteProfile, [], TODAY)).toBeNull();
  });
});
