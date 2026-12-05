import { describe, expect, it } from 'vitest';
import type { AthleteProfile, LiftFact, SessionHistoryEntry, WorkSetEntry } from '../data/athlete/types';
import { DEFAULT_PROFILE } from '../data/athlete/types';
import { allLiftFacts, updatedLiftArchive, WORK_LOG_LIMIT } from './liftFacts';
import { buildLiftScan, liftScanDetail } from './liftScan';
import { addDaysIso } from './periodization';

const TODAY = '2026-12-05';
const ago = (days: number) => addDaysIso(TODAY, -days);
const profile = (extra: Partial<AthleteProfile> = {}): AthleteProfile => ({ ...DEFAULT_PROFILE, ...extra });

const set = (daysAgo: number, setNumber: number, kg: number, reps: number, extra: Partial<WorkSetEntry> = {}): WorkSetEntry => ({ date: ago(daysAgo), movementId: 'deadlift', block: 'strength', setNumber, kg, reps, ...extra });
const fact = (daysAgo: number, est: number, extra: Partial<LiftFact> = {}): LiftFact => ({ date: ago(daysAgo), movementId: 'deadlift', block: 'strength', sets: 5, est, topKg: Math.round(est * 0.85), topReps: 3, ...extra });
const sources = (workLog: WorkSetEntry[], history: SessionHistoryEntry[] = []) => ({ workLog, progressionLog: [], history });

describe('el resumen diario de cada levantamiento', () => {
  it('cuenta las series, cómo salieron y el 1RM sin lo fallado ni lo dado por previsto', () => {
    const [f] = updatedLiftArchive(undefined, {
      workLog: [set(1, 1, 100, 5), set(1, 2, 110, 3, { quality: 'justa' }), set(1, 3, 150, 1, { quality: 'fallada' }), set(1, 4, 130, 3, { asPlanned: true })],
      progressionLog: [{ date: ago(1), movementId: 'deadlift', key: 'deadlift', verdict: 'dura', prescribedKg: 110, topKg: 110, prescribedSets: 4, prescribedReps: 3, rpe: 9 }],
      history: [],
    });
    expect(f).toMatchObject({ sets: 4, justas: 1, falladas: 1, planned: 1, topKg: 130, topReps: 3, est: 121, rpe: 9 });
  });

  it('un día que ya salió del registro se conserva y uno vaciado desaparece', () => {
    const old = fact(60, 140);
    const kept = updatedLiftArchive([old], sources([set(1, 1, 100, 5)]));
    expect(kept.map((f) => f.date)).toEqual([ago(60), ago(1)]);
    expect(updatedLiftArchive(kept, sources([]), [ago(1)]).map((f) => f.date)).toEqual([ago(60)]);
  });

  it('con el registro lleno, el día a medias no pisa lo archivado', () => {
    const workLog = [set(40, 1, 60, 5), ...Array.from({ length: WORK_LOG_LIMIT - 1 }, (_, i) => set(2, i + 1, 100, 5))];
    const facts = allLiftFacts(profile({ workLog, liftArchive: [fact(40, 150)] }), []);
    expect(facts[0]).toMatchObject({ date: ago(40), sets: 5, est: 150 });
  });

  it('un test de máximos entra aunque ese día no haya series', () => {
    const entry = { date: ago(3), mesocycleWeek: 1, movementIds: ['deadlift'], rxOrScaled: 'rx', rpe: 9, durationMin: 60, testLoadKg: 155 } as SessionHistoryEntry;
    expect(updatedLiftArchive(undefined, sources([], [entry]))).toEqual([expect.objectContaining({ sets: 0, test: 155 })]);
  });
});

describe('el informe de fuerza', () => {
  const scan = (facts: LiftFact[], extra: Partial<AthleteProfile> = {}) => buildLiftScan(facts, profile(extra), [], TODAY, '3m');

  it('con menos de tres días no opina', () => {
    expect(scan([fact(10, 140), fact(3, 150)]).lifts[0]).toMatchObject({ verdict: 'faltan', missing: 1, current: 150 });
  });

  it('distingue la barra que sube, la parada y la que baja', () => {
    expect(scan([fact(60, 140), fact(45, 141), fact(7, 148)]).lifts[0]).toMatchObject({ verdict: 'sube', current: 148, delta: 7 });
    const flat = scan([fact(63, 150), fact(45, 149), fact(7, 149)]);
    expect(flat.lifts[0]).toMatchObject({ verdict: 'parado', weeksFlat: 9 });
    expect(flat.stalled).toEqual({ key: 'deadlift', title: 'Peso muerto: 9 semanas sin subir' });
    // Un 4 % menos todavía no es bajar: puede ser una semana ligera.
    expect(scan([fact(60, 150), fact(45, 150), fact(7, 144)]).lifts[0].verdict).toBe('parado');
    expect(scan([fact(60, 150), fact(45, 150), fact(7, 140)]).stalled?.title).toBe('Peso muerto: va a la baja');
  });

  it('el porcentaje de series limpias deja fuera las dadas por previstas', () => {
    const { quality, sessions, sets, groups } = scan([fact(10, 140, { justas: 1, falladas: 1 }), fact(3, 150, { planned: 5 })]);
    expect(quality).toMatchObject({ clean: 3, annotated: 5, planned: 5, pct: 60, delta: null });
    expect([sessions, sets]).toEqual([2, 10]);
    expect(groups).toEqual([expect.objectContaining({ id: 'hinge', share: 100, lift: 'deadlift' })]);
  });

  it('cuenta como récord solo una marca que supera otra anterior', () => {
    const prLog = [{ date: ago(200), key: 'deadlift', kg: 140 }, { date: ago(10), key: 'deadlift', kg: 150 }, { date: ago(5), key: 'snatch', kg: 60 }];
    expect(scan([fact(3, 150)], { prLog }).records).toBe(1);
  });

  it('dice dónde cojeas con las proporciones de tus marcas', () => {
    const prs = { ...DEFAULT_PROFILE.prs, snatch: 60, cleanAndJerk: 100, clean: 104, backSquat: 130 };
    const row = scan([], { prs, onboardedAt: '2026-01-01T00:00:00Z' }).balance.find((r) => r.id === 'snatch');
    expect(row).toMatchObject({ value: '0,60', missingKg: 20, lift: 'snatch' });
  });

  it('el detalle aconseja según cómo salen las series', () => {
    const facts = [fact(60, 150, { rpe: 7.5 }), fact(45, 150, { rpe: 8 }), fact(7, 149, { rpe: 9, justas: 1 })];
    const detail = liftScanDetail(facts, profile(), TODAY, '3m', 'deadlift')!;
    expect(detail).toMatchObject({ verdict: 'parado', days: 3, rpe: { recent: 9, before: 7.8 } });
    expect(detail.advice).toMatch(/cada vez más duros/);
    expect(detail.recent[0]).toMatchObject({ tag: '1 justa', tone: 'warn' });
    expect(liftScanDetail(facts, profile(), TODAY, '3m', 'snatch')).toBeNull();
  });
});
