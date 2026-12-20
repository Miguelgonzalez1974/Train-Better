import { describe, expect, it } from 'vitest';
import type { AthleteProfile, ReadinessCheck, SessionHistoryEntry, WodHeartRecord } from '../data/athlete/types';
import { addDaysIso } from './periodization';
import { buildRecoveryScan, recoveryBody, recoveryDays, recoveryLearned, recoveryRest } from './recoveryScan';

const TODAY = '2026-12-05';
const ago = (days: number) => addDaysIso(TODAY, -days);
const check = (daysAgo: number, extra: Partial<ReadinessCheck> = {}): ReadinessCheck => ({ date: ago(daysAgo), sleep: 'bien', soreness: 'ninguno', stress: 'bajo', motivation: 'alta', sleepHours: 8, ...extra });
const bad = (daysAgo: number, extra: Partial<ReadinessCheck> = {}) => check(daysAgo, { sleep: 'mal', soreness: 'alto', stress: 'alto', motivation: 'baja', sleepHours: 5, ...extra });
const profileWith = (extra: Partial<AthleteProfile>) => ({ goals: [], prs: {}, painFlags: [], ...extra }) as unknown as AthleteProfile;
const trained = (daysAgo: number) => ({ date: ago(daysAgo), rpe: 7 }) as unknown as SessionHistoryEntry;
const scanOf = (profile: AthleteProfile, period: '4s' | '3m' | '1a' = '4s') => buildRecoveryScan(recoveryDays(profile, [], TODAY), recoveryBody(profile, TODAY, period), TODAY, period);

describe('el informe de recuperación', () => {
  it('sin check-ins no inventa un índice', () => {
    const scan = scanOf(profileWith({}));
    expect(scan).toMatchObject({ checkins: 0, since: null, index: null, findings: [] });
    expect(scan.buckets).toHaveLength(28);
    expect(scan.buckets.every((b) => b.value === null)).toBe(true);
  });

  it('el índice es la media de la preparación de los días con check-in, y se compara con el periodo anterior', () => {
    const profile = profileWith({ readinessLog: [...[40, 38, 36, 34].map((d) => bad(d)), ...[6, 4, 2, 0].map((d) => check(d))] });
    const scan = scanOf(profile);
    const days = recoveryDays(profile, [], TODAY);
    const own = days.filter((d) => d.date >= ago(27) && d.total !== null).map((d) => d.total as number);
    expect(scan.checkins).toBe(4);
    expect(scan.index!.value).toBe(Math.round(own.reduce((s, v) => s + v, 0) / own.length));
    expect(scan.index!.delta).toBeGreaterThan(0);
    expect(scan.high + scan.mid + scan.low).toBe(own.length);
  });

  it('señala las noches cortas y lo que llevas en contra, sin repetir el sueño', () => {
    const profile = profileWith({ readinessLog: [bad(1, { soreZones: { lumbar: 2 } }), bad(2, { soreZones: { lumbar: 1 } }), bad(3), check(4), check(5), check(6)] });
    const scan = scanOf(profile);
    expect(scan.shortNights).toBe(3);
    expect(scan.sleep).toMatchObject({ avgHours: 6.5, known: 6, short: 3 });
    expect(scan.sleep.nights).toHaveLength(6);
    expect(scan.sleep.nights.filter(Boolean)).toHaveLength(3);
    expect(scan.findings.map((f) => f.key)).toEqual(['noches', 'soreness', 'stress', 'motivation']);
    expect(scan.findings[1].text).toBe('Llegas con agujetas altas 3 de 6 días (sobre todo zona lumbar)');
    expect(scan.sore).toEqual([{ id: 'lumbar', label: 'Zona lumbar', days: 2, strong: 1 }]);
    expect(scan.factors.find((f) => f.key === 'sleep')).toMatchObject({ good: 3, mid: 0, bad: 3, of: 6 });
  });

  it('avisa del pulso en reposo cuando sube y dice cómo lo bajas tras los WOD', () => {
    const readings = [...[20, 18, 16, 14].map((d) => check(d, { restingHr: 48 })), ...[3, 2, 1].map((d) => check(d, { restingHr: 55 }))];
    const record = (d: number, recovery: number): WodHeartRecord => ({ date: ago(d), startedAt: 1000 - d, updatedAt: 1, durationSec: 600, coveredSec: 600, avg: 150, max: 175, sustainedMax: 172, zones: [0, 0, 0, 0, 0], maxRef: 180, rest: 50, recovery });
    const profile = profileWith({ readinessLog: readings, wodHeartLog: [record(15, 20), record(10, 22), record(8, 18), record(1, 32), { ...record(0, 5), deleted: true }] });
    const body = recoveryBody(profile, TODAY, '4s');
    expect(body.pulse).toEqual({ week: 55, before: 48 });
    expect(body.wod).toMatchObject({ avg: 23, band: 'buena', total: 4, vsUsual: '12 más que tu media (−20)' });
    expect(body.wod!.drops[3]).toMatchObject({ drop: 32, band: 'muy-buena' });
    expect(scanOf(profile).findings[0].key).toBe('pulso');
  });

  it('cuenta la racha más larga, la de ahora y los descansos elegidos', () => {
    const profile = profileWith({ trainingDatesLog: [ago(27), ago(12), ago(11), ago(10), ago(9), ago(2), ago(1)], restDates: [ago(3), ago(60)] });
    expect(recoveryRest(profile, [trained(0)], TODAY, '4s')).toEqual({ trained: 8, perWeek: 2, longest: 4, current: 3, chosen: 1 });
    expect(recoveryRest(profileWith({}), [], TODAY, '4s')).toEqual({ trained: 0, perWeek: null, longest: 0, current: 0, chosen: 0 });
  });

  it('de lo aprendido solo enseña lo que de verdad te sube el esfuerzo', () => {
    const insight = (key: string, delta: number) => ({ key: key as 'sleep', label: key, condition: key, nBad: 4, nOk: 8, rpeBad: 8, rpeOk: 7, delta });
    const out = recoveryLearned({ pairs: 12, needed: 12, ready: true, insights: [insight('sleep', 1.2), insight('stress', 0.2), insight('soreness', -0.5)] });
    expect(out.lines.map((l) => l.key)).toEqual(['sleep']);
  });
});
