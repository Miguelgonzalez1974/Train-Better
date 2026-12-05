import { describe, expect, it } from 'vitest';
import type { SessionHistoryEntry } from '../../data/athlete/types';
import { levelResultsOfEntry } from '../../engine/levelCategories';
import { historyWodKey } from '../../engine/wodGhost';
import { EMPTY_WOD_FORM } from '../../engine/wodScoring';
import { freeWodFrom, freeWodFromClock, freeWodResult, freeWodText, NO_FREE_WOD, withFreeWod } from './freeWod';

const entry: SessionHistoryEntry = { date: '2026-12-05', mesocycleWeek: 1, movementIds: ['back-squat'], rxOrScaled: 'rx', rpe: 8, durationMin: 60 };

describe('resultado de un WOD escrito', () => {
  it('por tiempo o por rondas; sin rellenar no es un resultado', () => {
    expect(freeWodResult({ mode: 'time', form: { ...EMPTY_WOD_FORM, minutes: 8, seconds: 40 } })).toEqual({ scoreType: 'time', value: '8:40' });
    expect(freeWodResult({ mode: 'rounds', form: { ...EMPTY_WOD_FORM, rounds: 7, extraReps: 12 } })).toEqual({ scoreType: 'rounds+reps', value: '7+12' });
    expect(freeWodResult({ mode: 'time', form: EMPTY_WOD_FORM })).toBeUndefined();
    expect(freeWodResult({ mode: 'rounds', form: EMPTY_WOD_FORM })).toBeUndefined();
    expect(freeWodResult(NO_FREE_WOD)).toBeUndefined();
  });

  it('lo guardado vuelve a salir relleno', () => {
    expect(freeWodFrom({ scoreType: 'time', value: '8:40' })).toMatchObject({ mode: 'time', form: { minutes: 8, seconds: 40 } });
    expect(freeWodFrom({ scoreType: 'rounds+reps', value: '7+12' })).toMatchObject({ mode: 'rounds', form: { rounds: 7, extraReps: 12 } });
    expect(freeWodFrom(undefined)).toBe(NO_FREE_WOD);
  });

  it('trae la última parada del cronómetro, no un arranque sin querer', () => {
    expect(freeWodFromClock([])).toBe(NO_FREE_WOD);
    expect(freeWodFromClock([{ seconds: 520, rounds: 5 }, { seconds: 4, rounds: 0 }])).toMatchObject({ mode: 'time', fromClock: true, form: { minutes: 8, seconds: 40, rounds: 5 } });
  });

  it('se lee en claro', () => {
    expect(freeWodText({ scoreType: 'time', value: '8:40' })).toEqual({ label: 'Por tiempo', value: '8:40' });
    expect(freeWodText({ scoreType: 'rounds+reps', value: '7+12' }).value).toBe('7 rondas + 12 reps');
    expect(freeWodText({ scoreType: 'rounds+reps', value: '1' }).value).toBe('1 ronda');
    expect(freeWodText({ scoreType: 'rounds+reps', value: '0+12' }).value).toBe('12 reps');
  });

  it('queda en el historial sin contar para Tu nivel ni compararse', () => {
    const saved = withFreeWod(entry, { mode: 'time', form: { ...EMPTY_WOD_FORM, minutes: 8, seconds: 40 } });
    expect(saved).toMatchObject({ freeWod: true, wodResult: { value: '8:40' } });
    expect(levelResultsOfEntry(saved, {})).toEqual([]);
    expect(historyWodKey(saved)).toBeNull();
    expect(withFreeWod(entry, NO_FREE_WOD)).toBe(entry);
  });
});
