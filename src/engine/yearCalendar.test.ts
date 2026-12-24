import { describe, expect, it } from 'vitest';
import { DEFAULT_PROFILE, type AthleteProfile, type LevelResult } from '../data/athlete/types';
import { bestWeekStreak, buildYearData } from './yearCalendar';

const profile = (patch: Partial<AthleteProfile> = {}): AthleteProfile => ({ ...DEFAULT_PROFILE, ...patch });
const TODAY = '2026-12-24';

const result = (date: string, value: number, patch: Partial<LevelResult> = {}): LevelResult => ({ date, part: 1, category: 'velocidad', key: 'bm:helen', scoreType: 'time', value, ...patch });

describe('el calendario del año', () => {
  it('junta los días entrenados de los registros largos, sin los que aún no han llegado', () => {
    const data = buildYearData(profile({ trainingDatesLog: ['2026-03-02', '2026-12-30'], workouts: [{ id: 'w', date: '2026-03-04', time: '13:00', kind: 'running', minutes: 30, rpe: 5 }] }), [], [{ date: '2026-03-06', movementId: 'back-squat', block: 'strength', reps: 3, kg: 80 } as never], TODAY);
    expect([...data.trained].sort()).toEqual(['2026-03-02', '2026-03-04', '2026-03-06']);
  });

  it('una marca de barra es récord solo si supera a la anterior; la primera no', () => {
    const prLog = [
      { date: '2026-01-05', key: 'backSquat', kg: 100 },
      { date: '2026-02-06', key: 'backSquat', kg: 102.5 },
      { date: '2026-03-01', key: 'backSquat', kg: 95 },
      { date: '2026-04-01', key: 'backSquat', kg: 102.5 },
      { date: '2026-04-02', key: 'snatch', kg: 60 },
      { date: '2026-05-02', key: 'snatch', kg: 62.5 },
    ];
    const data = buildYearData(profile({ prLog }), [], [], TODAY);
    expect([...data.prs.keys()].sort()).toEqual(['2026-02-06', '2026-05-02']);
    expect(data.prs.get('2026-02-06')).toEqual([{ date: '2026-02-06', type: 'fuerza', title: 'Back Squat 102,5 kg', gain: '2,5 kg más' }]);
    expect(data.prs.get('2026-05-02')?.[0].type).toBe('oly');
  });

  it('un WOD es récord solo al repetirlo y mejorarlo; parado en el cap no', () => {
    const levelLog = [result('2026-02-01', 600), result('2026-03-01', 620), result('2026-04-01', 582)];
    const data = buildYearData(profile({ levelLog }), [], [], TODAY);
    expect([...data.prs.keys()]).toEqual(['2026-04-01']);
    expect(data.prs.get('2026-04-01')?.[0]).toMatchObject({ type: 'wod', gain: '18 s menos' });

    const cappedEntry = { date: '2026-04-01', wodResult: { scoreType: 'time', value: 'CAP · 3+7', capped: true, capSeconds: 582 }, movementIds: [], rxOrScaled: 'rx' };
    expect(buildYearData(profile({ levelLog }), [cappedEntry as never], [], TODAY).prs.size).toBe(0);
  });

  it('el test de Fran y el WOD Fran se comparan entre sí', () => {
    const data = buildYearData(profile({ levelTests: [{ date: '2026-01-10', key: 'fran', seconds: 360 }], levelLog: [result('2026-06-10', 342, { key: 'benchmark:fran' })] }), [], [], TODAY);
    expect(data.prs.get('2026-06-10')?.[0].title).toBe('Fran en 5:42');
  });

  it('la racha cuenta semanas seguidas con tres días o más', () => {
    const week = (monday: number) => [0, 1, 2].map((d) => `2026-03-${String(monday + d).padStart(2, '0')}`);
    expect(bestWeekStreak(new Set([...week(2), ...week(9), '2026-03-16', ...week(23)]), 2026)).toBe(2);
  });
});
