import { describe, expect, it } from 'vitest';
import type { AthleteProfile } from '../data/athlete/types';
import { isStrapMuted, muteStrap, saveIntervals } from '../lib/intervals';
import { usedStrap } from './strapNights';

const profile = (p: Partial<AthleteProfile>) => p as AthleteProfile;

describe('la pulsera que se usaba y ya no está', () => {
  it('se sabe que la usaba por sus check-ins o por el historial de HRV', () => {
    expect(usedStrap(profile({}))).toBe(false);
    expect(usedStrap(profile({ readinessLog: [{ date: '2026-12-10', sleep: 'bien', soreness: 'ninguno', stress: 'bajo', motivation: 'alta', hrv: 44, hrvSource: 'pulsera' }] }))).toBe(true);
    expect(usedStrap(profile({ hrvHistory: [{ date: '2026-12-10', hrv: 44, source: 'pulsera' }] }))).toBe(true);
    expect(usedStrap(profile({ hrvHistory: [{ date: '2026-12-10', hrv: 44 }] }))).toBe(false);
  });

  it('silenciar el aviso se recuerda, y volver a conectar lo quita', () => {
    const data = new Map<string, string>();
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
    expect(isStrapMuted(store)).toBe(false);
    muteStrap(store);
    expect(isStrapMuted(store)).toBe(true);
    saveIntervals({ athleteId: 'i1', apiKey: 'x' }, store);
    expect(isStrapMuted(store)).toBe(false);
  });
});
