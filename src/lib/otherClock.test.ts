import { beforeEach, describe, expect, it, vi } from 'vitest';
import { otherClockMinutes, readOtherClock, saveOtherClock } from './otherClock';

describe('lo cronometrado como otra cosa', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
  });

  it('se recoge el mismo día y no al siguiente', () => {
    saveOtherClock('2026-12-12', 'Carrera', 1450);
    expect(readOtherClock('2026-12-12')).toEqual({ date: '2026-12-12', name: 'Carrera', seconds: 1450 });
    expect(readOtherClock('2026-12-13')).toBeNull();
  });

  it('menos de un minuto no cuenta', () => {
    saveOtherClock('2026-12-12', 'Libre', 40);
    expect(readOtherClock('2026-12-12')).toBeNull();
  });

  it('los minutos salen redondeados a 5', () => {
    expect(otherClockMinutes({ date: 'x', name: 'Carrera', seconds: 1450 })).toBe(25);
    expect(otherClockMinutes({ date: 'x', name: 'Carrera', seconds: 70 })).toBe(5);
    expect(otherClockMinutes(null)).toBeNull();
  });
});
