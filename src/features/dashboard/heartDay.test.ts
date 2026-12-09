import { describe, it, expect } from 'vitest';
import type { SessionBlockResult, SessionHistoryEntry } from '../../data/athlete/types';
import { dayWodResults } from './heartDay';
import { wodLabelsOf } from '../planificacion/wodHeartLabels';

const wod = (id: string, part?: 1 | 2): SessionBlockResult => ({ block: 'wod', movementId: id, reps: '10', format: 'Al máximo — WOD real: 5 rounds for max reps', title: 'PushJerk 2020-12-29', ...(part ? { wodPart: part } : {}) }) as SessionBlockResult;
const entry = (extra: Partial<SessionHistoryEntry>): SessionHistoryEntry =>
  ({ date: '2026-12-09', rpe: 8, durationMin: 19, wodBlocks: [wod('row'), wod('front-squat')], rxOrScaled: 'rx', ...extra }) as SessionHistoryEntry;

describe('resultado del WOD para la fila del pulso', () => {
  it('«60 reps Rx» bajo el nombre del entreno', () => {
    const e = entry({ wodResult: { scoreType: 'reps', value: '60 reps' } });
    const label = Object.values(wodLabelsOf(e.wodBlocks))[0]!;
    expect(dayWodResults([e], '2026-12-09')).toEqual({ [label]: '60 reps Rx' });
  });

  it('escalado, y sin resultado no hay nada', () => {
    const e = entry({ rxOrScaled: 'scaled', wodResult: { scoreType: 'time', value: '12:30' } });
    expect(Object.values(dayWodResults([e], '2026-12-09'))).toEqual(['12:30 escalado']);
    expect(dayWodResults([entry({})], '2026-12-09')).toEqual({});
    expect(dayWodResults([], '2026-12-09')).toEqual({});
  });

  it('un resultado vacío (0 reps) no cuenta', () => {
    expect(dayWodResults([entry({ wodResult: { scoreType: 'reps', value: '0 reps' } })], '2026-12-09')).toEqual({});
  });
});
