import { describe, expect, it } from 'vitest';
import type { SessionHistoryEntry } from '../data/athlete/types';
import { avoidOlyFamilyRepeat } from './movementBalance';

const entry = (date: string, movementIds: string[]): SessionHistoryEntry => ({ date, mesocycleWeek: 4, movementIds, rxOrScaled: 'rx', rpe: 7, durationMin: 60 });
const at = (iso: string) => new Date(`${iso}T12:00:00`);

describe('la familia de oly no se repite dos días seguidos, pero sí el día de por medio', () => {
  it('ayer snatch: hoy no vuelve a ser snatch', () => {
    expect(avoidOlyFamilyRepeat('snatch', [entry('2026-12-01', ['snatch'])], at('2026-12-02'))).toBe('clean');
  });

  it('hace dos días clean: hoy puede ser clean otra vez (miércoles y viernes)', () => {
    expect(avoidOlyFamilyRepeat('clean', [entry('2026-12-02', ['clean-and-jerk'])], at('2026-12-04'))).toBe('clean');
  });

  it('si ayer fue de una y de otra, se queda como estaba', () => {
    expect(avoidOlyFamilyRepeat('snatch', [entry('2026-12-01', ['snatch', 'clean-and-jerk'])], at('2026-12-02'))).toBe('snatch');
  });
});
