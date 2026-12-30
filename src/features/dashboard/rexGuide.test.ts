import { describe, expect, it } from 'vitest';
import { guideOptions, loadGuideSeen, pickGuide, saveGuideSeen, type GuideInput } from './rexGuide';

const base: GuideInput = { isToday: true, needCheckin: false, card: 'pending', recovery: false, started: false, hour: 16, usualHour: 17 };
const pick = (o: Partial<GuideInput>, seen: string[] = []) => pickGuide({ ...base, ...o }, seen);

describe('Rex guía', () => {
  it('primero el check-in; cuando ya lo señaló, la hora de entrenar', () => {
    expect(pick({ needCheckin: true })).toBe('checkin');
    expect(pick({ needCheckin: true }, ['checkin'])).toBe('entrenar');
    expect(pick({ needCheckin: true, hour: 9 }, ['checkin'])).toBeNull();
  });

  it('anima a entrenar desde dos horas antes de tu hora, y sin datos desde las 15', () => {
    expect(pick({ hour: 14 })).toBeNull();
    expect(pick({ hour: 15 })).toBe('entrenar');
    expect(pick({ hour: 8, usualHour: 10 })).toBe('entrenar');
    expect(pick({ hour: 14, usualHour: null })).toBeNull();
    expect(pick({ hour: 15, usualHour: null })).toBe('entrenar');
    expect(pick({ hour: 22 })).toBeNull();
  });

  it('no anima con la sesión empezada, de recuperación o en descanso', () => {
    expect(pick({ started: true })).toBeNull();
    expect(pick({ recovery: true })).toBeNull();
    expect(pick({ card: 'rest' })).toBeNull();
  });

  it('con la sesión hecha solo queda el resumen; en otro día, nada', () => {
    expect(pick({ card: 'done', needCheckin: true })).toBe('hecha');
    expect(pick({ card: 'done' }, ['hecha'])).toBeNull();
    expect(guideOptions({ ...base, isToday: false, needCheckin: true })).toEqual([]);
  });

  it('recuerda lo señalado solo durante ese día', () => {
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    saveGuideSeen(storage, '2027-01-12', ['checkin']);
    expect(loadGuideSeen(storage, '2027-01-12')).toEqual(['checkin']);
    expect(loadGuideSeen(storage, '2027-01-13')).toEqual([]);
  });
});
