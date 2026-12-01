import { describe, it, expect } from 'vitest';
import { generateSessionForDate, isCachedSessionStale, toHistoryEntry } from './generateSession';
import { resolveWeekLocks } from './weekLocks';
import { toLocalIsoDate } from './periodization';
import { historyStamp } from '../data/athlete/historyStamp';
import { makeMacro, makeProfile, makeStrengthGoal, consecutiveDates } from './__fixtures';
import { SESSION_GEN_VERSION, type AthleteProfile, type DailySession, type SessionHistoryEntry } from '../data/athlete/types';

const START = '2026-01-05'; // lunes, semana 1 del macro fixture
const [MON, TUE, WED, , FRI] = consecutiveDates(START, 5);
const iso = toLocalIsoDate;

/** Semana ya planificada el lunes y con el lunes entrenado; el martes se pierde. */
function weekWithMissedTuesday() {
  const base = makeProfile({ trainingDaysPerWeek: 6 });
  const planned = resolveWeekLocks(base, [], base.goals, iso(MON), MON);
  const monday = generateSessionForDate(planned, [], MON, base.goals);
  const history: SessionHistoryEntry[] = [toHistoryEntry(monday, 'rx', 7, 60)];
  return { base, planned, history };
}

describe('cache vs historial: un dia futuro cacheado se regenera cuando el historial cambia', () => {
  const entryOn = (date: string): SessionHistoryEntry => ({
    date,
    mesocycleWeek: 1,
    movementIds: [],
    rxOrScaled: 'rx',
    rpe: 9,
    durationMin: 60,
  });
  const base = makeProfile({ trainingDaysPerWeek: 6 });
  const cachedFor = (history: SessionHistoryEntry[]): DailySession => ({
    ...generateSessionForDate(base, history, WED, base.goals),
    genVersion: SESSION_GEN_VERSION,
    genHistoryStamp: historyStamp(history),
  });

  it('historyStamp cambia con la fecha de la ultima sesion y con el numero de sesiones', () => {
    expect(historyStamp([])).toBe('#0');
    expect(historyStamp([entryOn('2026-01-05')])).toBe('2026-01-05#1');
    expect(historyStamp([entryOn('2026-01-05'), entryOn('2026-01-06')])).toBe('2026-01-06#2');
  });

  it('con el mismo historial no esta vieja; al registrar una sesion anterior al dia, si', () => {
    const before = [entryOn(iso(MON))];
    const session = cachedFor(before);
    expect(isCachedSessionStale(session, undefined, before)).toBe(false);
    expect(isCachedSessionStale(session, undefined, [...before, entryOn(iso(TUE))])).toBe(true);
  });

  it('una sesion retroactiva (fecha anterior a la ultima) tambien la deja vieja', () => {
    const before = [entryOn(iso(TUE))];
    const session = cachedFor(before);
    expect(isCachedSessionStale(session, undefined, [entryOn(iso(MON)), ...before])).toBe(true);
  });

  it('un dia ya entrenado o anterior a la ultima sesion registrada no se regenera por esto', () => {
    const session = { ...cachedFor([]), genHistoryStamp: '#0' };
    expect(isCachedSessionStale(session, undefined, [entryOn(iso(WED))])).toBe(false);
    expect(isCachedSessionStale(session, undefined, [entryOn(iso(FRI))])).toBe(false);
  });

  it('editada a mano o sin huella (cacheada antigua) nunca se considera vieja por esto', () => {
    const hist = [entryOn(iso(MON))];
    const session = cachedFor([]);
    expect(isCachedSessionStale({ ...session, editedByAthlete: true }, undefined, hist)).toBe(false);
    const { genHistoryStamp: _omit, ...noStamp } = session;
    expect(isCachedSessionStale(noStamp as DailySession, undefined, hist)).toBe(false);
  });
});

describe('resolveWeekLocks', () => {
  it('planifica la semana entera y estampa plannedOn', () => {
    const { planned } = weekWithMissedTuesday();
    const locks = Object.entries(planned.weeklyLocks ?? {});
    expect(locks.length).toBeGreaterThan(3);
    for (const [, l] of locks) expect(l.plannedOn).toBe(iso(MON));
  });

  it('un dia perdido tras planificar re-planifica los dias que quedan, y es idempotente', () => {
    const { base, planned, history } = weekWithMissedTuesday();
    expect(planned.weeklyLocks?.[iso(TUE)], 'el martes deberia estar bloqueado').toBeDefined();

    const replanned = resolveWeekLocks(planned, history, base.goals, iso(WED), WED);
    expect(replanned).not.toBe(planned);
    expect(replanned.weeklyLocks?.[iso(WED)]?.plannedOn).toBe(iso(WED));
    expect(replanned.weeklyLocks?.[iso(FRI)]?.plannedOn).toBe(iso(WED));
    // Lo pasado no se toca.
    expect(replanned.weeklyLocks?.[iso(MON)]).toEqual(planned.weeklyLocks?.[iso(MON)]);
    expect(replanned.weeklyLocks?.[iso(TUE)]).toEqual(planned.weeklyLocks?.[iso(TUE)]);

    // Segunda llamada el mismo dia: nada que hacer.
    expect(resolveWeekLocks(replanned, history, base.goals, iso(WED), WED)).toBe(replanned);
  });

  it('sin dias perdidos no re-planifica', () => {
    const { base, planned, history } = weekWithMissedTuesday();
    const tuesday = generateSessionForDate(planned, history, TUE, base.goals);
    const both = [...history, toHistoryEntry(tuesday, 'rx', 7, 60)];
    expect(resolveWeekLocks(planned, both, base.goals, iso(WED), WED)).toBe(planned);
  });

  it('los dias editados a mano no se re-deciden ni pierden su bloqueo', () => {
    const { base, planned, history } = weekWithMissedTuesday();
    const friday = generateSessionForDate(planned, history, FRI, base.goals);
    const edited: DailySession = { ...friday, editedByAthlete: true };
    const withEdit: AthleteProfile = { ...planned, sessionCache: { [iso(FRI)]: edited } };

    const replanned = resolveWeekLocks(withEdit, history, base.goals, iso(WED), WED);
    expect(replanned.weeklyLocks?.[iso(FRI)]).toEqual(planned.weeklyLocks?.[iso(FRI)]);
    expect(replanned.weeklyLocks?.[iso(FRI)]?.plannedOn).toBe(iso(MON));
  });

  it('solo re-planifica la semana en curso: mirar una semana pasada no la toca', () => {
    const { base, planned, history } = weekWithMissedTuesday();
    const nextWeekToday = consecutiveDates(START, 9)[8];
    expect(resolveWeekLocks(planned, history, base.goals, iso(WED), nextWeekToday)).toBe(planned);
  });

  it('la cache que contradice al bloqueo vigente se considera vieja; la editada o coincidente, no', () => {
    const { base, planned } = weekWithMissedTuesday();
    // `saveCachedSession` estampa la version del motor al cachear; aqui se hace a mano.
    const session = { ...generateSessionForDate(planned, [], FRI, base.goals), genVersion: SESSION_GEN_VERSION };
    const lock = planned.weeklyLocks![iso(FRI)];
    expect(isCachedSessionStale(session, lock)).toBe(false);

    const other = { ...lock, strengthMovementId: 'definitely-not-the-cached-one' };
    expect(isCachedSessionStale(session, other)).toBe(true);
    expect(isCachedSessionStale({ ...session, editedByAthlete: true }, other)).toBe(false);
  });
});

describe('semana con un objetivo de snatch y bloqueos de un motor anterior', () => {
  const macro = makeMacro({ id: 'real', startDate: '2026-11-09', endDate: '2027-04-04' });
  const base = makeProfile({ trainingDaysPerWeek: 6, macrocycles: [macro], goals: [makeStrengthGoal('snatch')] });
  const [L, M, X, J, V] = consecutiveDates('2026-11-30', 5);
  /** La familia del oly del día: la del levantamiento principal o, en un día de complejo, la del complejo. */
  const mainOly = (s: DailySession) => s.blocks.find((b) => b.block === 'oly' && !b.subgroup && b.reps !== '2-3' && !b.complex)?.movementId ?? s.blocks.find((b) => b.block === 'oly' && b.complex)?.complex?.id;
  const family = (id: string | undefined) => (!id ? '-' : id.includes('snatch') || id.startsWith('sn') ? 'S' : 'C');

  /** La semana como la dejó el motor con el fallo: martes, miércoles y viernes con snatch, y sin sello de versión. */
  const staleWeek = () => {
    const planned = resolveWeekLocks(base, [], base.goals, iso(L), L);
    const weeklyLocks = Object.fromEntries(
      Object.entries(planned.weeklyLocks ?? {}).map(([date, lock]) => {
        const { gen: _gen, ...rest } = lock;
        const leaked = [iso(M), iso(X), iso(V)].includes(date);
        return [date, leaked ? { ...rest, olyMovementId: 'snatch', olyComplexId: undefined } : rest];
      }),
    );
    return { ...planned, weeklyLocks } as AthleteProfile;
  };
  const today = new Date('2026-12-01T21:00:00');

  it('con el objetivo de snatch, la semana alterna y nunca repite familia dos días seguidos', () => {
    for (const n of [5, 6] as const) {
      const profile = makeProfile({ trainingDaysPerWeek: n, macrocycles: [macro], goals: base.goals });
      for (let w = 0; w < 8; w++) {
        const monday = new Date(2026, 10, 30 + 7 * w, 12);
        const locked = resolveWeekLocks(profile, [], profile.goals, iso(monday), monday);
        const days = consecutiveDates(iso(monday), 5).map((d) => family(mainOly(generateSessionForDate(locked, [], d, profile.goals))));
        days.forEach((f, i) => {
          if (i > 0 && f !== '-') expect(f, `${n} días, semana ${w}: ${days.join(' ')}`).not.toBe(days[i - 1]);
        });
      }
    }
  });

  it('replanifica desde hoy: lo de hoy se queda y el miércoles pasa a clean porque hoy fue snatch', () => {
    const stale = staleWeek();
    // Lo que hizo: el martes, snatch (por el fallo).
    const entry = (date: string): SessionHistoryEntry => ({ date, mesocycleWeek: 4, movementIds: ['snatch', 'back-squat'], rxOrScaled: 'rx', rpe: 7, durationMin: 60 });
    const history = [entry(iso(L)), entry(iso(M))];
    const next = resolveWeekLocks(stale, history, base.goals, iso(M), today);
    expect(next).not.toBe(stale);
    // Lo de hoy no se toca.
    expect(next.weeklyLocks?.[iso(M)]).toEqual(stale.weeklyLocks?.[iso(M)]);
    // Lo que queda: clean el miércoles, recuperación el jueves, clean el viernes.
    const week = [X, J, V].map((d) => family(mainOly(generateSessionForDate(next, history, d, base.goals))));
    expect(week).toEqual(['C', '-', 'C']);
    for (const d of [X, V]) expect(next.weeklyLocks?.[iso(d)]?.gen).toBe(SESSION_GEN_VERSION);
    // Y no vuelve a replanificar.
    expect(resolveWeekLocks(next, history, base.goals, iso(M), today)).toBe(next);
  });

  it('un día que aún no está anotado también se replanifica, con el plan ya sin el fallo', () => {
    const stale = staleWeek();
    const next = resolveWeekLocks(stale, [], base.goals, iso(M), today);
    const week = [M, X, J, V].map((d) => family(mainOly(generateSessionForDate(next, [], d, base.goals))));
    expect(week).toEqual(['C', 'S', '-', 'C']);
  });
});
