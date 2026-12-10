import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import {
  adoptAdditiveEngineFields,
  bestAffinityPartner,
  generateSessionForDate,
  isRealWodSelectionEnabled,
  setRealWodSelectionEnabled,
  isCachedSessionOrphaned,
  isCachedSessionStale,
  planWeekLocks,
  toHistoryEntry,
  WOD_SYNONYM_GROUPS,
} from './generateSession';
import { getWodLoadFactor, WOD_LOAD_FLOOR } from './autoregulation';
import { hasAccessoryLoadModel } from './accessoryLoads';
import { getWodDomain, WOD_PAIR_AFFINITY } from './wodDomains';
import { toLocalIsoDate } from './periodization';
import type { AthleteProfile, DailySession, Goal, SessionHistoryEntry } from '../data/athlete/types';
import {
  makeMacro,
  makeProfile,
  makeStrengthGoal,
  consecutiveDates,
  simulateSessions,
  sessionsOver,
  loadsAreFinite,
  allIdsResolve,
} from './__fixtures';
import { getMovementById } from '../data/movements';

// Este archivo prueba el motor periodizado con el GENERADOR de WODs (que desde que el coach elige WODs reales del
// catálogo —ver `wodSelection.ts`— es el último recurso): se apaga la selección real para ejercitarlo entero. La
// selección real tiene su propio archivo (`realWod.test.ts`).
const REAL_WOD_INITIAL = isRealWodSelectionEnabled();
beforeAll(() => setRealWodSelectionEnabled(false));
afterAll(() => setRealWodSelectionEnabled(REAL_WOD_INITIAL));

const START = '2026-01-05'; // lunes, semana 1 del macro fixture
const THREE_WEEKS = consecutiveDates(START, 21);

describe('generateSessionForDate — macrociclo', () => {
  it('es determinista: la misma fecha produce sesiones identicas', () => {
    const profile = makeProfile();
    for (const d of consecutiveDates(START, 10)) {
      const a = generateSessionForDate(profile, [], d, profile.goals);
      const b = generateSessionForDate(profile, [], d, profile.goals);
      expect(a).toEqual(b);
    }
  });

  it('nunca produce loadKg NaN o negativo', () => {
    const profile = makeProfile();
    const bad: string[] = [];
    for (const d of THREE_WEEKS) {
      const s = generateSessionForDate(profile, [], d, profile.goals);
      if (!loadsAreFinite(s)) bad.push(s.date);
    }
    expect(bad).toEqual([]);
  });

  it('todos los ids de movimiento existen en el catalogo', () => {
    const profile = makeProfile();
    const missing = new Set<string>();
    for (const d of THREE_WEEKS) {
      const res = allIdsResolve(generateSessionForDate(profile, [], d, profile.goals));
      res.missing.forEach((m) => missing.add(m));
    }
    expect([...missing]).toEqual([]);
  });

  it('el WOD no mezcla cuasi-sinonimos (box jump + box jump over, dos variantes de dominada, etc.)', () => {
    const profile = makeProfile({ trainingDaysPerWeek: 6 });
    const violations: string[] = [];
    for (const d of consecutiveDates(START, 42)) {
      const s = generateSessionForDate(profile, [], d, profile.goals);
      // Un WOD real de la biblioteca es programacion de otro coach, tal cual: puede mezclar variantes.
      if (s.blocks.some((b) => b.block === 'wod' && b.wodLibraryId)) continue;
      // Un formato multironda lista un movimiento por ronda a proposito -> comparamos ids distintos.
      const wodIds = new Set(
        s.blocks.filter((b) => b.block === 'wod' && !b.movementId.startsWith('benchmark:')).map((b) => b.movementId),
      );
      for (const group of WOD_SYNONYM_GROUPS) {
        const clash = group.filter((id) => wodIds.has(id));
        if (clash.length > 1) violations.push(`${s.date}: ${clash.join(' + ')}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('cuando el WOD necesita 2 monoestructurales y hay alternativa sin máquina disponible, no deja las 2 como máquina de cardio (remo/bici/ski erg)', () => {
    // No es un invariante estricto de "nunca 2 máquinas": hay días (accesorio ya carga
    // sentadilla/zancada/salto, o formatos como sandwich/chipper que arman el WOD por otro camino)
    // donde 2 máquinas es lo correcto o donde este mecanismo en concreto no interviene. Lo que sí se
    // puede afirmar con seguridad: el mecanismo actúa de verdad (no es letra muerta) con la
    // frecuencia suficiente para notarse.
    const CARDIO_MACHINE_IDS = new Set(['row', 'air-bike', 'ski-erg']);
    const NON_MACHINE_MONO_IDS = new Set(['run', 'double-under', 'single-under', 'shuttle-run']);
    const profile = makeProfile({ trainingDaysPerWeek: 6 });
    let doubleMachine = 0;
    let mixed = 0;
    // 200 dias (no 140): el sabado de 6 dias ya no lleva WOD, asi que hay un dia menos por semana donde medir.
    for (const d of consecutiveDates(START, 200)) {
      const s = generateSessionForDate(profile, [], d, profile.goals);
      if (s.blocks.some((b) => b.block === 'wod' && b.wodLibraryId)) continue;
      const wodIds = s.blocks
        .filter((b) => b.block === 'wod' && !b.movementId.startsWith('benchmark:'))
        .map((b) => b.movementId);
      const machineCount = new Set(wodIds.filter((id) => CARDIO_MACHINE_IDS.has(id))).size;
      const hasNonMachine = wodIds.some((id) => NON_MACHINE_MONO_IDS.has(id));
      if (machineCount >= 2) doubleMachine++;
      if (machineCount === 1 && hasNonMachine) mixed++;
    }
    expect(doubleMachine + mixed, 'muestra demasiado pequeña').toBeGreaterThan(20);
    // El mecanismo de variedad (máquina + carrera/comba/lanzadera en vez de 2 máquinas) tiene que
    // verse en una parte real de los días, no ser anecdótico.
    expect(mixed, 'el mecanismo de variedad nunca actuó').toBeGreaterThan(doubleMachine * 0.15);
  });

  it('el primer del complejo de oly nunca es un drill de jerk', () => {
    const profile = makeProfile();
    const bad: string[] = [];
    for (const d of consecutiveDates(START, 42)) {
      const s = generateSessionForDate(profile, [], d, profile.goals);
      const primer = s.blocks.find((b) => b.block === 'oly' && !b.subgroup);
      if (primer && /jerk/.test(primer.movementId)) bad.push(`${s.date}: ${primer.movementId}`);
    }
    expect(bad).toEqual([]);
  });

  it('no programa el mismo patron de fuerza dos dias de entreno seguidos', () => {
    const profile = makeProfile();
    const patterns = simulateSessions(profile, consecutiveDates(START, 28))
      .map((s) => s.blocks.find((b) => b.block === 'strength'))
      .filter((b): b is NonNullable<typeof b> => Boolean(b))
      .map((b) => getMovementById(b.movementId)?.pattern ?? b.movementId);
    let backToBack = 0;
    for (let i = 1; i < patterns.length; i++) if (patterns[i] === patterns[i - 1]) backToBack++;
    expect(backToBack, `${patterns.join(' ')}`).toBe(0);
  });

  it('con objetivo intensivo de peso muerto, la bisagra NO monopoliza el mes', () => {
    const profile = makeProfile({ goals: [makeStrengthGoal('deadlift', 'intensivo')] });
    const patterns = simulateSessions(profile, consecutiveDates(START, 28))
      .flatMap((s) => s.blocks.filter((b) => b.block === 'strength'))
      .map((b) => getMovementById(b.movementId)?.pattern);
    expect(patterns.length).toBeGreaterThan(0);
    const hinge = patterns.filter((p) => p === 'hinge').length;
    // Mas frecuencia por el objetivo, pero no toda la programacion.
    expect(hinge / patterns.length).toBeLessThan(0.7);
    expect(patterns).toContain('squat');
    expect(patterns.some((p) => p === 'verticalPush' || p === 'horizontalPush')).toBe(true);
  });

  it('con objetivo intensivo de clean, snatch no desaparece de la semana (nunca 3 días seguidos con la misma familia de oly)', () => {
    const profile = makeProfile({ trainingDaysPerWeek: 6, goals: [makeStrengthGoal('clean', 'intensivo')] });
    const families = simulateSessions(profile, consecutiveDates(START, 28))
      .map((s) => s.blocks.find((b) => b.block === 'oly' && !b.subgroup))
      .filter((b): b is NonNullable<typeof b> => Boolean(b))
      .map((b) => (b.movementId.includes('snatch') ? 'snatch' : 'clean'));
    expect(families.length).toBeGreaterThan(0);
    for (let i = 2; i < families.length; i++) {
      expect(families[i] === families[i - 1] && families[i] === families[i - 2], `${families.join(' ')}`).toBe(false);
    }
    // Mas frecuencia por el objetivo, pero snatch no desaparece del todo.
    expect(families).toContain('snatch');
  });

  it('objetivo intensivo de oly visto en vista previa (dias futuros, sin entrenar todavia): la otra familia no desaparece', () => {
    // `sessionsOver` genera cada dia con historial vacio — como cuando el atleta mira la semana que
    // viene antes de entrenar ningun dia de ella. Ahi el cortafuegos anti-repeticion no tiene nada
    // real que comparar, asi que la unica defensa contra "toda la semana snatch" es no tirar el
    // sesgo del objetivo con demasiada fuerza dia a dia.
    const profile = makeProfile({ trainingDaysPerWeek: 6, goals: [makeStrengthGoal('snatch', 'intensivo')] });
    const families = sessionsOver(profile, consecutiveDates(START, 42))
      .map((s) => s.blocks.find((b) => b.block === 'oly' && !b.subgroup))
      .filter((b): b is NonNullable<typeof b> => Boolean(b))
      .map((b) => (b.movementId.includes('snatch') ? 'snatch' : 'clean'));
    expect(families.length).toBeGreaterThan(0);
    const cleanShare = families.filter((f) => f === 'clean').length / families.length;
    expect(cleanShare, `${families.join(' ')}`).toBeGreaterThan(0.25);
  });

  it('con macro activo, ni la vista previa de una semana futura ni el entreno real monopolizan una familia de oly', () => {
    // Este es justo el bug que reportó el usuario, reproducido con sus datos reales: al mirar
    // varias semanas futuras en el WeekStrip (vista previa, con el historial real de HOY fijo para
    // todos esos días), si los últimos 2 días REALES de historial compartían familia, el cortafuegos
    // anti-repetición (`avoidOlyFamilyRepeat`) lo veía como "recién repetido" en TODOS los días
    // futuros por igual (esas 2 entradas nunca cambian en una vista previa) y forzaba la familia
    // contraria sin límite — semanas enteras de solo snatch. El cortafuegos ahora exige que esas
    // entradas sean REALMENTE recientes en días de calendario respecto al día que se genera
    // (`wasOlyFamilyRecentlyDominant` con `referenceDate`), así que deja de pesar sobre un futuro
    // lejano. Por eso la vista previa y el entreno real ya no tienen por qué coincidir día a día
    // (el entreno real sí puede corregirse por un choque real de últimos días, la vista previa no
    // tiene ese historial que mirar) — lo que nunca debe pasar en NINGUNO de los dos caminos es que
    // una familia se coma la vista, así que se comprueba eso en vez de la igualdad exacta.
    // El viernes de doble WOD entrena las dos familias el mismo día (`buildFridayOlyBlock`, a petición
    // del usuario), y el cierre "Day 5 de Mayhem" de un día normal (`olyCombined`) también toca las
    // dos — ninguno de los dos "domina" snatch ni clean, así que ambos cuentan como neutros ('-') para
    // la racha (`maxRun`, un día mixto no puede ser el enésimo seguido de una sola familia), pero SÍ
    // cuentan como presencia de ambas para la cuota (`minorityShare`, el toque ligero de la familia
    // minoritaria en un día mixto es exposición real, no debe descontarse). Mismo criterio de "mixto"
    // que `dominantOlyFamily` en movementBalance.ts.
    const presenceOfSession = (s: DailySession) => {
      const olyIds = s.blocks.filter((b) => b.block === 'oly' && !b.subgroup).map((b) => b.movementId);
      return { snatch: olyIds.some((id) => id.includes('snatch')), clean: olyIds.some((id) => id.includes('clean') || id.includes('jerk')) };
    };
    const familyOfSession = (s: DailySession) => {
      const { snatch, clean } = presenceOfSession(s);
      return snatch && clean ? '-' : snatch ? 'S' : clean ? 'C' : '-';
    };
    const maxRun = (fams: string[]) => {
      let best = 1;
      let cur = 1;
      for (let i = 1; i < fams.length; i++) {
        if (fams[i] === '-') continue;
        cur = fams[i] === fams[i - 1] ? cur + 1 : 1;
        if (cur > best) best = cur;
      }
      return best;
    };
    for (const goals of [[], [makeStrengthGoal('clean', 'intensivo')], [makeStrengthGoal('snatch', 'intensivo')]]) {
      const profile = makeProfile({ trainingDaysPerWeek: 6, goals });
      const dates = consecutiveDates(START, 56);
      for (const [label, sessions] of [
        ['preview', sessionsOver(profile, dates)],
        ['real', simulateSessions(profile, dates)],
      ] as const) {
        const fams = sessions.map(familyOfSession);
        const ctx = `${label} ${JSON.stringify(goals)}: ${fams.join('')}`;
        expect(maxRun(fams), ctx).toBeLessThanOrEqual(2);
        const presence = sessions.map(presenceOfSession).filter((p) => p.snatch || p.clean);
        const snatchDays = presence.filter((p) => p.snatch).length;
        const cleanDays = presence.filter((p) => p.clean).length;
        const minorityShare = Math.min(snatchDays, cleanDays) / presence.length;
        expect(minorityShare, ctx).toBeGreaterThan(0.2);
      }
    }
  });

  it('caso real reportado: historial real de un usuario congelado hace dias, vista previa de un mes futuro no se va todo a snatch', () => {
    // Reproduccion exacta del reporte real (no un caso inventado): objetivo "Subir PR" en Power
    // Clean moderado + macro de fases custom 7/5/2/2 + historial real de las 2 primeras semanas de
    // esa persona, tal cual salio de su perfil guardado. Los ultimos 2 dias reales de ese historial
    // (7 y 11 sept.) resultaron ser AMBOS de familia clean por pura coincidencia del entreno real —
    // y antes del arreglo, el cortafuegos anti-repeticion leia esos mismos 2 dias como "recien
    // repetido" para CUALQUIER dia futuro que se mirase (semanas y meses despues, sin que ese
    // historial creciera nunca en una vista previa) y forzaba snatch sin excepcion el resto del mes.
    const goals: Goal[] = [
      { id: 'g1', type: 'mejorar-gimnasticos', emphasis: 'moderado', createdAt: '2026-08-30', movementId: 'bar-muscle-up', targetDate: '2026-12-20' },
      { id: 'g2', type: 'subir-pr', emphasis: 'moderado', createdAt: '2026-08-30', movementId: 'power-clean', targetDate: '2026-12-20' },
      { id: 'g3', type: 'elevar-fuerza', emphasis: 'moderado', createdAt: '2026-08-30', movementId: 'strict-press', targetDate: '2026-12-20' },
    ];
    const profile: AthleteProfile = {
      prs: { clean: 85, snatch: 50, deadlift: 160, backSquat: 120, benchPress: 100, frontSquat: 95, strictPress: 60, cleanAndJerk: 70 },
      variantPrs: { pushPress: 65, splitJerk: 60, powerClean: 80, powerSnatch: 60, sumoDeadlift: 130, overheadSquat: 35 },
      trainingDaysPerWeek: 6,
      onboardedAt: '2026-08-30T00:00:00.000Z',
      macrocycles: [
        { id: 'm1', label: 'Otoño', endDate: '2026-12-20', startDate: '2026-08-31', phaseWeeks: [7, 5, 2, 2] },
        { id: 'm2', label: 'Invierno-Primavera', endDate: '2027-06-30', startDate: '2027-01-04', phaseWeeks: [10, 8, 4, 3] },
      ],
      goals,
      strengthPrograms: [],
      painFlags: [],
    };
    // Los ultimos 2 dias reales antes de la fecha en que esta persona miro la vista previa — ambos
    // clean, el disparador exacto del bug (ver `dominantOlyFamily` en movementBalance.ts).
    const history: SessionHistoryEntry[] = [
      {
        date: '2026-09-09',
        mesocycleWeek: 4,
        rxOrScaled: 'rx',
        rpe: 7,
        durationMin: 75,
        movementIds: ['burgener-warmup-clean', 'barbell-warmup-complex', 'movement-specific-primer', 'tall-clean', 'clean-and-jerk'],
      },
      {
        date: '2026-09-11',
        mesocycleWeek: 4,
        rxOrScaled: 'scaled',
        rpe: 7,
        durationMin: 75,
        movementIds: ['burgener-warmup-clean', 'barbell-warmup-complex', 'movement-specific-primer', 'muscle-clean', 'power-clean'],
      },
    ];
    const familyOf = (id: string | undefined) => (id ? (id.includes('snatch') ? 'S' : 'C') : '-');
    const dates = consecutiveDates('2026-10-01', 31); // vista previa de octubre entero, historial congelado en el 11 de sept.
    const families = dates
      .map((d) => generateSessionForDate(profile, history, d, goals))
      .map((s) => s.blocks.find((b) => b.block === 'oly' && !b.subgroup)?.movementId)
      .map(familyOf)
      .filter((f) => f !== '-');
    expect(families, families.join('')).toContain('C');
    expect(families, families.join('')).toContain('S');
  });

  it('con 3 objetivos activos a la vez (gimnasticos + subir-pr + elevar-fuerza, ambos intensivos) el WOD nunca se cuelga', () => {
    // Bug real encontrado investigando el reporte anterior: `buildWodBlock` rellenaba movimientos con
    // un `while (picks.length < movementCount)` que reintentaba sin fin si el pool de candidatos se
    // agotaba (todo excluido por patron evitado/fatigado + sinonimos ya elegidos) — colgaba la
    // pestana entera. Con 3 objetivos intensivos a la vez (el patron de fuerza forzado + los patrones
    // ya excluidos) el pool se queda corto justo el dia 12 de esta combinacion exacta. Si el bug
    // reaparece, este test se queda colgado y falla por timeout (no hace falta un timeout explicito
    // mas largo: el default de vitest ya lo detecta).
    const makeGoal = (type: Goal['type'], movementId: string, emphasis: Goal['emphasis'], id: string): Goal => ({
      id,
      type,
      movementId,
      targetDate: '2026-06-01',
      emphasis,
      createdAt: '2026-01-01',
    });
    for (const [olyId, strengthId] of [
      ['snatch', 'back-squat'],
      ['clean', 'deadlift'],
    ] as const) {
      const goals: Goal[] = [
        makeGoal('mejorar-gimnasticos', 'bar-muscle-up', 'intensivo', 'g1'),
        makeGoal('subir-pr', olyId, 'intensivo', 'g2'),
        makeGoal('elevar-fuerza', strengthId, 'intensivo', 'g3'),
      ];
      const profile = makeProfile({ trainingDaysPerWeek: 6, goals });
      const dates = consecutiveDates(START, 42);
      const sessions = simulateSessions(profile, dates);
      expect(sessions.length).toBeGreaterThan(0);
      // Degrada con menos movimientos si el pool se agota, pero nunca se queda sin ninguno.
      for (const s of sessions) {
        const wodCount = s.blocks.filter((b) => b.block === 'wod').length;
        // El sabado de 6 dias es de solo fuerza (sin WOD a proposito) — ver `isStrengthOnlyDay`.
        const isSaturday = new Date(`${s.date}T12:00:00`).getDay() === 6;
        if (!s.isRestDay && !isSaturday) expect(wodCount, s.date).toBeGreaterThan(0);
      }
    }
  });

  it('todo WOD trae un objetivo de esfuerzo (RPE) y una pista de ritmo, y el RPE sigue la onda del meso', () => {
    const profile = makeProfile({ trainingDaysPerWeek: 5 });
    const rpeByWeek: Record<number, Set<string>> = { 1: new Set(), 2: new Set(), 3: new Set(), 4: new Set() };
    for (const d of consecutiveDates(START, 28)) {
      const s = generateSessionForDate(profile, [], d, profile.goals);
      const wod = s.blocks.find((b) => b.block === 'wod');
      if (!wod || s.isRestDay) continue;
      const note = wod.notes ?? '';
      expect(note, `${s.date} WOD sin objetivo de RPE`).toMatch(/RPE ~\S/);
      // benchmark del día 0 no lleva "Ritmo:" (no tiene formato generado); el resto sí.
      if (!wod.movementId.startsWith('benchmark:')) expect(note, `${s.date} sin pista de ritmo`).toContain('Ritmo:');
      const m = note.match(/RPE ~([\d-]+)/);
      if (m && s.mesocycleWeek >= 1 && s.mesocycleWeek <= 4) rpeByWeek[s.mesocycleWeek].add(m[1]);
    }
    // La onda: semana 1 apunta a 7, semana 3 a 9, semana 4 a descarga (5-6).
    if (rpeByWeek[1].size) expect([...rpeByWeek[1]]).toEqual(['7']);
    if (rpeByWeek[3].size) expect([...rpeByWeek[3]]).toEqual(['9']);
    if (rpeByWeek[4].size) expect([...rpeByWeek[4]]).toEqual(['5-6']);
  });

  it('todo lift con carga es registrable: si no tiene series marcables, trae logAsSingle', () => {
    // 42 dias con objetivo de PR -> incluye dias de test de 1RM (fuerza y oly) y semanas pico.
    const profile = makeProfile({ trainingDaysPerWeek: 6, goals: [makeStrengthGoal('clean', 'intensivo')] });
    const bad: string[] = [];
    for (const d of consecutiveDates(START, 42)) {
      const s = generateSessionForDate(profile, [], d, profile.goals);
      for (const b of s.blocks) {
        // Solo el trabajo real de fuerza/oly: los `subgroup` son calentamiento de barra (no se registran).
        if ((b.block !== 'oly' && b.block !== 'strength') || b.subgroup || !b.loadKg) continue;
        if (b.movementId.startsWith('benchmark:')) continue;
        const markable = (b.sets ?? 0) >= 2;
        if (!markable && !b.logAsSingle) bad.push(`${s.date}: ${b.movementId} (${b.reps}) sets=${b.sets ?? 'undef'}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('adoptAdditiveEngineFields: una sesión registrada adopta logAsSingle sin tocar la prescripción', () => {
    const profile = makeProfile({ trainingDaysPerWeek: 6, goals: [makeStrengthGoal('clean', 'intensivo')] });
    const dates = consecutiveDates(START, 42);
    // Primer día cuyo entreno trae un lift de serie única (single del día, EMOM o test de 1RM).
    const dayWithSingle = dates.find((d) =>
      generateSessionForDate(profile, [], d, profile.goals).blocks.some((b) => b.logAsSingle),
    );
    expect(dayWithSingle, 'no se generó ningún lift de serie única en 42 días').toBeTruthy();

    const fresh = generateSessionForDate(profile, [], dayWithSingle!, profile.goals);
    const singleIdx = fresh.blocks.findIndex((b) => b.logAsSingle);
    // Simula lo cacheado por una versión vieja: sin el flag y con una carga editada a mano.
    const stale: DailySession = {
      ...fresh,
      genVersion: 1,
      blocks: fresh.blocks.map((b, i) => {
        const rest = { ...b };
        delete rest.logAsSingle;
        return i === singleIdx ? { ...rest, loadKg: (rest.loadKg ?? 0) + 7 } : rest;
      }),
    };

    const adopted = adoptAdditiveEngineFields(stale, profile, [], dayWithSingle!, profile.goals);
    expect(adopted).not.toBe(stale);
    expect(adopted.blocks[singleIdx].logAsSingle).toBe(true);
    // La carga (y el resto de la prescripción) del bloque editado se conserva, no se pisa con la fresca.
    expect(adopted.blocks[singleIdx].loadKg).toBe((fresh.blocks[singleIdx].loadKg ?? 0) + 7);
    expect(adopted.blocks[singleIdx].reps).toBe(fresh.blocks[singleIdx].reps);

    // Idempotente: una vez adoptado, no hay nada más que añadir -> misma referencia.
    const again = adoptAdditiveEngineFields(
      { ...adopted, genVersion: 1 },
      profile,
      [],
      dayWithSingle!,
      profile.goals,
    );
    expect(again.blocks[singleIdx].logAsSingle).toBe(true);
  });

  it('adoptAdditiveEngineFields: si la estructura de bloques no coincide, no toca nada', () => {
    const profile = makeProfile();
    const d = consecutiveDates(START, 1)[0];
    const fresh = generateSessionForDate(profile, [], d, profile.goals);
    const scrambled: DailySession = {
      ...fresh,
      genVersion: 1,
      blocks: fresh.blocks.map((b) => ({ ...b, movementId: `${b.movementId}-x` })),
    };
    expect(adoptAdditiveEngineFields(scrambled, profile, [], d, profile.goals)).toBe(scrambled);
  });

  it('una sesion corregida a mano (editedByAthlete) nunca se considera vieja, huerfana, ni se regenera al adoptar campos nuevos', () => {
    // Bug real: cambiar un movimiento en modo edicion (p.ej. floor press -> bench press) no marcaba
    // la sesion de ninguna forma especial, asi que la siguiente carga la descartaba como "vieja" (el
    // sello de motor no coincidia) y la regeneraba desde cero, perdiendo el cambio del atleta.
    const profile = makeProfile();
    const d = consecutiveDates(START, 1)[0];
    const fresh = generateSessionForDate(profile, [], d, profile.goals);
    const edited: DailySession = { ...fresh, genVersion: 1, editedByAthlete: true };

    expect(isCachedSessionStale(edited)).toBe(false);
    expect(isCachedSessionOrphaned(edited, makeProfile({ macrocycles: [], strengthPrograms: [] }), toLocalIsoDate(d))).toBe(false);
    expect(adoptAdditiveEngineFields(edited, profile, [], d, profile.goals)).toBe(edited);
  });

  it('planWeekLocks: el movimiento de fuerza/oly de cada dia de la semana no cambia aunque el historial real sea distinto al usado para planificarla', () => {
    const profile = makeProfile({ trainingDaysPerWeek: 6 });
    const monday = consecutiveDates(START, 1)[0]; // START es lunes, semana 1 del macro fixture
    const locks = planWeekLocks(profile, [], monday, profile.goals);
    const weekDates = consecutiveDates(START, 7);
    const lockedProfile: AthleteProfile = { ...profile, weeklyLocks: locks };

    // Historial real "distinto al planificado" -- perturba autorregulacion/RPE sin tocar que
    // movimiento toca, que es justo lo que debe quedarse fijo.
    const perturbedHistory: SessionHistoryEntry[] = [
      {
        date: toLocalIsoDate(new Date(monday.getTime() - 86400000)),
        mesocycleWeek: 1,
        movementIds: ['deadlift'],
        rxOrScaled: 'rx',
        rpe: 9,
        durationMin: 70,
        strengthPattern: 'hinge',
      },
    ];

    let checkedAny = false;
    for (const d of weekDates) {
      const dateIso = toLocalIsoDate(d);
      const lock = locks[dateIso];
      if (!lock) continue;

      const sessionA = generateSessionForDate(lockedProfile, [], d, profile.goals);
      const sessionB = generateSessionForDate(lockedProfile, perturbedHistory, d, profile.goals);

      if (lock.strengthMovementId) {
        checkedAny = true;
        const idA = sessionA.blocks.find((b) => b.block === 'strength')?.movementId;
        const idB = sessionB.blocks.find((b) => b.block === 'strength')?.movementId;
        expect(idA).toBe(lock.strengthMovementId);
        expect(idB).toBe(lock.strengthMovementId);
      }
      if (lock.olyMovementId) {
        checkedAny = true;
        const idA = sessionA.blocks.find((b) => b.block === 'oly' && !b.subgroup && b.reps !== '2-3')?.movementId;
        const idB = sessionB.blocks.find((b) => b.block === 'oly' && !b.subgroup && b.reps !== '2-3')?.movementId;
        expect(idA).toBe(lock.olyMovementId);
        expect(idB).toBe(lock.olyMovementId);
      }
    }
    expect(checkedAny, 'no se bloqueo ningun movimiento de fuerza/oly en toda la semana').toBe(true);
  });

  it('planWeekLocks: el movimiento de accesorio bloqueado por rol no cambia aunque el historial real sea distinto', () => {
    const profile = makeProfile({ trainingDaysPerWeek: 6 });
    const monday = consecutiveDates(START, 1)[0];
    const locks = planWeekLocks(profile, [], monday, profile.goals);
    const weekDates = consecutiveDates(START, 7);
    const lockedProfile: AthleteProfile = { ...profile, weeklyLocks: locks };

    const perturbedHistory: SessionHistoryEntry[] = [
      {
        date: toLocalIsoDate(new Date(monday.getTime() - 86400000)),
        mesocycleWeek: 1,
        movementIds: ['deadlift'],
        rxOrScaled: 'rx',
        rpe: 9,
        durationMin: 70,
        strengthPattern: 'hinge',
      },
    ];

    let checkedAny = false;
    for (const d of weekDates) {
      const dateIso = toLocalIsoDate(d);
      const lock = locks[dateIso];
      if (!lock?.accessoryMovements) continue;

      const sessionA = generateSessionForDate(lockedProfile, [], d, profile.goals);
      const sessionB = generateSessionForDate(lockedProfile, perturbedHistory, d, profile.goals);
      for (const [role, movementId] of Object.entries(lock.accessoryMovements)) {
        checkedAny = true;
        const idA = sessionA.blocks.find((b) => b.block === 'accessory' && b.accessoryRole === role)?.movementId;
        const idB = sessionB.blocks.find((b) => b.block === 'accessory' && b.accessoryRole === role)?.movementId;
        // Un rol bloqueado puede no salir ese dia (menos superseries por dosis) -- si sale, tiene que
        // ser el movimiento bloqueado; si no sale, no rompe nada.
        if (idA !== undefined) expect(idA).toBe(movementId);
        if (idB !== undefined) expect(idB).toBe(movementId);
      }
    }
    expect(checkedAny, 'no se bloqueo ningun rol de accesorio en toda la semana').toBe(true);
  });

  it('planWeekLocks: el benchmark de un dia de test bloqueado no cambia aunque el historial real sea distinto', () => {
    const profile = makeProfile({ trainingDaysPerWeek: 6 });
    const monday = consecutiveDates(START, 1)[0];
    const locks = planWeekLocks(profile, [], monday, profile.goals);
    const weekDates = consecutiveDates(START, 7);
    const lockedProfile: AthleteProfile = { ...profile, weeklyLocks: locks };

    const perturbedHistory: SessionHistoryEntry[] = [
      {
        date: toLocalIsoDate(new Date(monday.getTime() - 86400000)),
        mesocycleWeek: 1,
        movementIds: ['benchmark:fran'],
        rxOrScaled: 'rx',
        rpe: 9,
        durationMin: 20,
        wodResult: { scoreType: 'time', value: '3:45' },
      },
    ];

    let checkedAny = false;
    for (const d of weekDates) {
      const dateIso = toLocalIsoDate(d);
      const lock = locks[dateIso];
      if (!lock?.wodBenchmarkId) continue;
      checkedAny = true;

      const sessionA = generateSessionForDate(lockedProfile, [], d, profile.goals);
      const sessionB = generateSessionForDate(lockedProfile, perturbedHistory, d, profile.goals);
      const wodA = sessionA.blocks.find((b) => b.block === 'wod')?.movementId;
      const wodB = sessionB.blocks.find((b) => b.block === 'wod')?.movementId;
      expect(wodA).toBe(`benchmark:${lock.wodBenchmarkId}`);
      expect(wodB).toBe(`benchmark:${lock.wodBenchmarkId}`);
    }
    expect(checkedAny, 'ningun dia de la semana salio como dia de test').toBe(true);
  });

  it('getWodLoadFactor: solo baja (nunca sube el Rx) y respeta el suelo', () => {
    expect(getWodLoadFactor(1.05)).toBe(1);
    expect(getWodLoadFactor(1)).toBe(1);
    expect(getWodLoadFactor(0.9)).toBeCloseTo(0.9);
    expect(getWodLoadFactor(0.7)).toBe(WOD_LOAD_FLOOR);
    expect(getWodLoadFactor(0.95, 0.8)).toBe(WOD_LOAD_FLOOR);
  });

  it('WOD autorregulado: con un check-in de poca energia las cargas del WOD nunca suben y en algun dia bajan', () => {
    // Con peso corporal registrado casi todos los movimientos de WOD llevan carga; sin el, la mayoria salen
    // sin kilos y la comparacion depende de que caiga un dia con barra.
    const profile = makeProfile({ trainingDaysPerWeek: 6, bodyweightLog: [{ date: '2026-01-01', kg: 82 }] });
    let lowered = 0;
    // Ventana amplia: con check-in malo el formato puede cambiar y entonces no hay pares comparables;
    // 14 dias dependia de la semilla (dejo de bastar al añadir un formato al sorteo).
    for (const d of consecutiveDates(START, 42)) {
      const dateIso = toLocalIsoDate(d);
      const tired: AthleteProfile = {
        ...profile,
        readinessLog: [{ date: dateIso, sleep: 'mal', soreness: 'alto', stress: 'alto', motivation: 'baja' }],
      };
      const neutral = generateSessionForDate(profile, [], d, profile.goals).blocks.filter((b) => b.block === 'wod');
      const low = generateSessionForDate(tired, [], d, profile.goals).blocks.filter((b) => b.block === 'wod');
      if (neutral.length !== low.length) continue;
      neutral.forEach((n, i) => {
        if (n.movementId !== low[i].movementId || n.loadKg == null || low[i].loadKg == null) return;
        expect(low[i].loadKg!).toBeLessThanOrEqual(n.loadKg);
        if (low[i].loadKg! < n.loadKg) lowered++;
      });
    }
    expect(lowered, 'ninguna carga de WOD bajo con el check-in malo').toBeGreaterThan(0);
  });

  it('memoria de formato: un formato de WOD no reaparece dentro de los 2 WODs siguientes', () => {
    const profile = makeProfile({ trainingDaysPerWeek: 5 });
    let history: SessionHistoryEntry[] = [];
    const kinds: string[] = [];
    for (const d of consecutiveDates(START, 70)) {
      const s = generateSessionForDate(profile, history, d, profile.goals);
      if (s.isRestDay) continue;
      history = [...history, toHistoryEntry(s, 'rx', 7, 60)];
      const kind = s.blocks.find((b) => b.block === 'wod')?.wodKind;
      if (kind) kinds.push(kind);
    }
    expect(kinds.length).toBeGreaterThan(20);
    // Sin memoria salen ~6 de 38; con ella 0 (se tolera 1 por el reset a forTime cuando un formato especial no se llega a construir).
    const inWindow = kinds.filter((k, i) => (i > 0 && k === kinds[i - 1]) || (i > 1 && k === kinds[i - 2])).length;
    expect(inWindow, `formatos repetidos dentro de la ventana: ${inWindow}/${kinds.length}`).toBeLessThanOrEqual(1);
  });

  it('dominio planificado del WOD: el dominio que manda aporta al menos 2 movimientos, y la semana reparte los tres', () => {
    const leadByLabel: [string, 'weighted' | 'gymnastics' | 'monostructural'][] = [
      ['manda la barra', 'weighted'],
      ['mandan los gimnásticos', 'gymnastics'],
      ['manda el cardio', 'monostructural'],
    ];
    const seen = new Set<string>();
    // Varios macros (otra semilla de semana cada uno): el WOD de barra esquiva el patron de fuerza del dia, asi que
    // con un patron fijo por dia solo cae en algunos dias y una muestra corta puede no verlo.
    for (const id of ['a', 'b', 'c', 'd']) {
      const profile = makeProfile({ trainingDaysPerWeek: 5, macrocycles: [makeMacro({ id })] });
      for (const d of consecutiveDates(START, 84)) {
        const s = generateSessionForDate(profile, [], d, profile.goals);
        const wod = s.blocks.filter((b) => b.block === 'wod' && !b.movementId.startsWith('benchmark:'));
        const note = wod[0]?.notes ?? '';
        const hit = leadByLabel.find(([label]) => note.includes(`Foco de la semana: hoy ${label}`));
        if (!hit) continue;
        seen.add(hit[1]);
        const inLead = wod.filter((b) => getWodDomain(b.movementId) === hit[1]).length;
        expect(inLead, `${s.date}: ${wod.map((b) => b.movementId).join(', ')}`).toBeGreaterThanOrEqual(2);
      }
    }
    expect(seen.size, 'la semana no reparte los tres dominios').toBe(3);
  });

  it('calibracion del objetivo del WOD: con resultados Rx mas flojos que lo estimado el objetivo se relaja, y el historial guarda la estimacion base (no oscila)', () => {
    const profile = makeProfile({ trainingDaysPerWeek: 5 });
    // 4 WODs Rx antiguos (fuera de la ventana de ACWR) donde el atleta tardo 20:00 frente a una base de 10:00.
    const past: SessionHistoryEntry[] = Array.from({ length: 4 }, (_, i) => ({
      date: `2025-11-${String(10 + i).padStart(2, '0')}`,
      mesocycleWeek: 1,
      movementIds: [],
      rxOrScaled: 'rx',
      rpe: 7,
      durationMin: 60,
      wodResult: { scoreType: 'time', value: '20:00' },
      wodTargetBase: { kind: 'forTime', unit: 'seconds', mid: 600 },
    }));

    let compared = 0;
    for (const d of consecutiveDates(START, 42)) {
      const base = generateSessionForDate(profile, [], d, profile.goals);
      const cal = generateSessionForDate(profile, past, d, profile.goals);
      const wb = base.blocks.find((b) => b.block === 'wod' && b.wodTarget && b.wodTarget.high > 0);
      const wc = cal.blocks.find((b) => b.block === 'wod' && b.wodTarget && b.wodTarget.high > 0);
      if (!wb?.wodTarget || !wc?.wodTarget || wb.movementId !== wc.movementId) continue;
      // El objetivo de un WOD real es el publicado por la fuente: no es una estimacion del motor, no se calibra.
      if (wb.wodLibraryId || wc.wodLibraryId) continue;
      compared++;
      expect(wc.wodTarget.calibration, `${base.date}: sin calibracion`).toBeDefined();
      if (wb.wodTarget.unit === 'seconds') expect(wc.wodTarget.high).toBeGreaterThan(wb.wodTarget.high);
      else expect(wc.wodTarget.high).toBeLessThanOrEqual(wb.wodTarget.high);
      expect(wc.notes ?? '').toMatch(/Ajustado a tus últimos WODs/);

      if (wb.wodTarget.unit === 'seconds') {
        const baseMid = toHistoryEntry(base, 'rx', 7, 60).wodTargetBase!.mid;
        const calMid = toHistoryEntry(cal, 'rx', 7, 60).wodTargetBase!.mid;
        expect(Math.abs(calMid - baseMid) / baseMid, `${base.date}: la base guardada oscila`).toBeLessThan(0.03);
      }
    }
    expect(compared, 'ningun WOD con objetivo numerico comparable').toBeGreaterThan(3);
  });

  it('interferencia entre bloques: el WOD no repite el tiron/empuje/pierna que ya carga el accesorio de hoy (sin la regla solapa ~22% de los dias)', () => {
    const groups = [
      ['verticalPull', 'horizontalPull'],
      ['horizontalPush', 'verticalPush'],
      ['squat', 'lunge', 'jump'],
      ['hinge'],
    ];
    const groupOf = (id: string) => {
      const p = getMovementById(id)?.pattern;
      return groups.findIndex((g) => p && g.includes(p));
    };
    let days = 0;
    let noted = 0;
    const overlaps: string[] = [];
    // Con el split semanal el bloque de accesorios solo cae el ultimo dia de entreno: varios macros para tener muestra.
    for (const trainingDaysPerWeek of [4, 5, 6] as const) {
      for (const id of ['a', 'b', 'c', 'd']) {
        const profile = makeProfile({ trainingDaysPerWeek, macrocycles: [makeMacro({ id })] });
        for (const d of consecutiveDates(START, 168)) {
          const s = generateSessionForDate(profile, [], d, profile.goals);
          const wod = s.blocks.filter((b) => b.block === 'wod' && !b.movementId.startsWith('benchmark:'));
          const acc = s.blocks.filter((b) => b.block === 'accessory' && b.accessoryRole);
          if (wod.length === 0 || acc.length === 0) continue;
          days++;
          if ((wod[0].notes ?? '').includes('esquiva el patrón')) noted++;
          const accGroups = new Set(acc.map((b) => groupOf(b.movementId)).filter((g) => g >= 0));
          if (wod.some((b) => accGroups.has(groupOf(b.movementId)))) {
            overlaps.push(`${s.date}: wod=${wod.map((b) => b.movementId).join(',')} acc=${acc.map((b) => b.movementId).join(',')}`);
          }
        }
      }
    }
    expect(days, 'muestra demasiado pequeña').toBeGreaterThan(60);
    expect(overlaps, 'WOD y accesorio solapan patron').toEqual([]);
    expect(noted, 'la regla nunca llego a actuar').toBeGreaterThan(0);
  });

  it('resumen "por que tu sesion es asi hoy": recoge las decisiones nuevas del coach, sin duplicados', () => {
    const profile = makeProfile({ trainingDaysPerWeek: 5 });
    const monday = consecutiveDates(START, 1)[0];
    const locked: AthleteProfile = { ...profile, weeklyLocks: planWeekLocks(profile, [], monday, profile.goals) };
    const seen = { lock: 0, focus: 0, overlap: 0, accessory: 0 };
    for (const d of consecutiveDates(START, 70)) {
      const s = generateSessionForDate(locked, [], d, profile.goals);
      const reasons = s.coachReasons ?? [];
      expect(new Set(reasons).size, `${s.date}: motivos duplicados`).toBe(reasons.length);
      const wodNote = s.blocks.find((b) => b.block === 'wod')?.notes ?? '';
      // Cada frase visible en el WOD que explica una decision tambien esta en el resumen.
      if (wodNote.includes('Foco de la semana')) {
        seen.focus++;
        expect(reasons.some((r) => r.startsWith('Foco de la semana')), `${s.date}: falta el foco`).toBe(true);
      }
      if (wodNote.includes('esquiva el patrón')) {
        seen.overlap++;
        expect(reasons.some((r) => r.includes('esquiva el patrón')), `${s.date}: falta la esquiva`).toBe(true);
      }
      if (reasons.some((r) => r.startsWith('Tu semana está planificada'))) seen.lock++;
      if (s.blocks.some((b) => b.block === 'accessory' && b.accessoryRole)) {
        seen.accessory++;
        expect(reasons.some((r) => r.startsWith('El accesorio complementa')), `${s.date}: falta el accesorio`).toBe(true);
      }
    }
    for (const [k, v] of Object.entries(seen)) expect(v, `nunca aparecio el motivo "${k}"`).toBeGreaterThan(0);
  });

  it('el resumen explica el recorte de cargas del WOD (check-in malo) y la calibracion del objetivo', () => {
    const profile = makeProfile({ trainingDaysPerWeek: 5 });
    const past: SessionHistoryEntry[] = Array.from({ length: 4 }, (_, i) => ({
      date: `2025-11-${String(10 + i).padStart(2, '0')}`,
      mesocycleWeek: 1,
      movementIds: [],
      rxOrScaled: 'rx',
      rpe: 7,
      durationMin: 60,
      wodResult: { scoreType: 'time', value: '20:00' },
      wodTargetBase: { kind: 'forTime', unit: 'seconds', mid: 600 },
    }));
    let loadReason = 0;
    let calibReason = 0;
    for (const d of consecutiveDates(START, 28)) {
      const dateIso = toLocalIsoDate(d);
      const tired: AthleteProfile = {
        ...profile,
        readinessLog: [{ date: dateIso, sleep: 'mal', soreness: 'alto', stress: 'alto', motivation: 'baja' }],
      };
      const s = generateSessionForDate(tired, past, d, profile.goals);
      const reasons = s.coachReasons ?? [];
      const wod = s.blocks.find((b) => b.block === 'wod');
      if (!wod || wod.movementId.startsWith('benchmark:')) continue;
      expect(reasons.some((r) => r.startsWith('Cargas del WOD')), `${s.date}: falta el recorte`).toBe(true);
      loadReason++;
      if (wod.wodTarget?.calibration !== undefined) {
        calibReason++;
        expect(reasons.some((r) => r.includes('calibrado con tus últimos WODs')), `${s.date}: falta la calibracion`).toBe(true);
      }
    }
    expect(loadReason).toBeGreaterThan(0);
    expect(calibReason).toBeGreaterThan(0);
  });

  it('accesorio con carga sugerida: los movimientos con peso la llevan (finita, positiva), los de peso corporal no, y se recorta con fatiga', () => {
    const profile = makeProfile({ trainingDaysPerWeek: 5 });
    let loaded = 0;
    let lowered = 0;
    for (const d of consecutiveDates(START, 42)) {
      const dateIso = toLocalIsoDate(d);
      const tired: AthleteProfile = {
        ...profile,
        readinessLog: [{ date: dateIso, sleep: 'mal', soreness: 'alto', stress: 'alto', motivation: 'baja' }],
      };
      const fresh = generateSessionForDate(profile, [], d, profile.goals);
      const low = generateSessionForDate(tired, [], d, profile.goals);
      const accFresh = fresh.blocks.filter((b) => b.block === 'accessory' && b.accessoryRole);
      const accLow = low.blocks.filter((b) => b.block === 'accessory' && b.accessoryRole);
      for (const b of accFresh) {
        if (hasAccessoryLoadModel(b.movementId)) {
          expect(b.loadKg, `${fresh.date}: ${b.movementId} sin carga`).toBeGreaterThan(0);
          expect(Number.isFinite(b.loadKg!)).toBe(true);
          loaded++;
        } else {
          expect(b.loadKg, `${fresh.date}: ${b.movementId} no deberia llevar carga`).toBeUndefined();
        }
      }
      accFresh.forEach((b, i) => {
        const other = accLow[i];
        if (other && other.movementId === b.movementId && b.loadKg && other.loadKg) {
          expect(other.loadKg).toBeLessThanOrEqual(b.loadKg);
          if (other.loadKg < b.loadKg) lowered++;
        }
      });
    }
    expect(loaded, 'ningun accesorio con carga en 6 semanas').toBeGreaterThan(0);
    expect(lowered, 'la fatiga nunca recorto una carga de accesorio').toBeGreaterThan(0);
  });

  it('el core no repite ningun movimiento del WOD del mismo dia', () => {
    const profile = makeProfile({ trainingDaysPerWeek: 5 });
    const clashes: string[] = [];
    for (const d of consecutiveDates(START, 140)) {
      const s = generateSessionForDate(profile, [], d, profile.goals);
      const wodIds = new Set(s.blocks.filter((b) => b.block === 'wod').map((b) => b.movementId));
      for (const b of s.blocks.filter((x) => x.block === 'accessory')) {
        if (wodIds.has(b.movementId)) clashes.push(`${s.date}: ${b.movementId}`);
      }
    }
    expect(clashes).toEqual([]);
  });

  it('la tabla de afinidad de WOD solo referencia movimientos reales', () => {
    const bad: string[] = [];
    for (const [key, partners] of Object.entries(WOD_PAIR_AFFINITY)) {
      if (!getMovementById(key)) bad.push(`clave ${key}`);
      for (const p of partners) if (!getMovementById(p)) bad.push(`${key} -> ${p}`);
    }
    expect(bad).toEqual([]);
  });

  it('bestAffinityPartner elige la pareja mejor valorada presente en el pool', () => {
    const pool = ['kipping-pull-up', 'run', 'deadlift', 'abmat-situp']
      .map((id) => getMovementById(id))
      .filter((m): m is NonNullable<typeof m> => Boolean(m));
    // thruster -> [bar-facing-burpee, chest-to-bar-pull-up, kipping-pull-up, ...]; de los del pool, gana kipping-pull-up.
    expect(bestAffinityPartner(['thruster'], pool)).toBe('kipping-pull-up');
    // Nada afín en el pool -> undefined.
    expect(bestAffinityPartner(['rope-climb'], [getMovementById('abmat-situp')!])).toBeUndefined();
    // Una pareja que encaja con DOS movimientos ya elegidos gana a otra que encaja con uno.
    const pool2 = ['double-under', 'row'].map((id) => getMovementById(id)!);
    expect(bestAffinityPartner(['deadlift', 'thruster'], pool2)).toBe('double-under');
  });

  it('el sesgo de afinidad NO mata la variedad: ninguna combinación domina', () => {
    const profile = makeProfile({ trainingDaysPerWeek: 5 });
    const combos = new Map<string, number>();
    let total = 0;
    for (const d of consecutiveDates(START, 140)) {
      const s = generateSessionForDate(profile, [], d, profile.goals);
      const wod = s.blocks.filter((b) => b.block === 'wod' && !b.movementId.startsWith('benchmark:'));
      if (wod.length < 2) continue;
      total++;
      const key = [...new Set(wod.map((b) => b.movementId))].sort().join('+');
      combos.set(key, (combos.get(key) ?? 0) + 1);
    }
    const max = Math.max(...combos.values());
    expect(max / total, 'una combinación de WOD se repite demasiado').toBeLessThan(0.15);
  });

  it('todas las sesiones de 3 semanas traen al menos un bloque', () => {
    const profile = makeProfile();
    const empty: string[] = [];
    for (const d of THREE_WEEKS) {
      const s: DailySession = generateSessionForDate(profile, [], d, profile.goals);
      if (!s.isRestDay && s.blocks.length === 0) empty.push(s.date);
    }
    expect(empty).toEqual([]);
  });
});

describe('generateSessionForDate — composición de la sesión (esqueleto fijo)', () => {
  const hasBlock = (s: DailySession, block: string) => s.blocks.some((b) => b.block === block);
  const hasFormat = (s: DailySession, prefix: string) =>
    s.blocks.some((b) => (b.format ?? '').startsWith(prefix));

  it('todo día de entreno (salvo recuperación) lleva warm up + fuerza + WOD + oly + cool down', () => {
    const profile = makeProfile({ trainingDaysPerWeek: 5 });
    const missing: string[] = [];
    for (const d of consecutiveDates(START, 28)) {
      const s = generateSessionForDate(profile, [], d, profile.goals);
      if (s.isRestDay) continue;
      for (const blk of ['warmup', 'strength', 'wod', 'oly', 'cooldown']) {
        if (!hasBlock(s, blk)) missing.push(`${s.date}: falta ${blk}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('skill cae en 3 días del microciclo (foco de handstand walk y muscle-up), uno de ellos el jueves', () => {
    const profile = makeProfile({ trainingDaysPerWeek: 5 });
    // trainingDayIndex 0..4 = lunes..viernes del fixture.
    const skillDays: number[] = [];
    consecutiveDates(START, 5).forEach((d, i) => {
      const s = generateSessionForDate(profile, [], d, profile.goals);
      if (s.blocks.some((b) => b.block === 'skill')) skillDays.push(i);
    });
    // Lunes, jueves y viernes: el jueves siempre lleva skill (pedido por el atleta), y viernes toca la otra habilidad.
    expect(skillDays).toEqual([0, 3, 4]);
  });

  it('el skill alterna: una semana 2 de muscle-up y 1 de handstand walk, y la siguiente al revés', () => {
    const profile = makeProfile({ trainingDaysPerWeek: 5 });
    const muscleUp = new Set(['chest-to-bar-pull-up', 'muscle-up-transition-drill', 'banded-muscle-up', 'bar-muscle-up', 'ring-muscle-up', 'false-grip-hang', 'ring-support-hold']);
    const split: { mu: number; hsw: number }[] = [];
    for (const weekStart of ['2026-01-05', '2026-01-12', '2026-01-19', '2026-01-26']) {
      let mu = 0;
      let hsw = 0;
      for (const d of consecutiveDates(weekStart, 5)) {
        const s = generateSessionForDate(profile, [], d, profile.goals);
        const main = s.blocks.filter((b) => b.block === 'skill').slice(-1)[0];
        if (!main) continue;
        if (muscleUp.has(main.movementId)) mu++;
        else hsw++;
      }
      split.push({ mu, hsw });
    }
    expect(split.map((w) => w.mu + w.hsw)).toEqual([3, 3, 3, 3]);
    // Semanas consecutivas: el reparto 2+1 se invierte.
    expect(split[0].mu).not.toBe(split[1].mu);
    expect(split[0].mu).toBe(split[2].mu);
    expect(Math.abs(split[0].mu - split[0].hsw)).toBe(1);
  });

  it('accesorios en ≤ 2 días por semana; core en ≤ 3 y no consecutivos', () => {
    const profile = makeProfile({ trainingDaysPerWeek: 5 });
    for (const weekStart of ['2026-01-05', '2026-01-12', '2026-01-19', '2026-01-26']) {
      const accDays: number[] = [];
      const coreDays: number[] = [];
      consecutiveDates(weekStart, 5).forEach((d, i) => {
        const s = generateSessionForDate(profile, [], d, profile.goals);
        if (hasFormat(s, 'Superserie')) accDays.push(i);
        if (hasFormat(s, 'Core')) coreDays.push(i);
      });
      expect(accDays.length, `${weekStart} accesorios`).toBeLessThanOrEqual(2);
      expect(coreDays.length, `${weekStart} core`).toBeLessThanOrEqual(3);
      for (let i = 1; i < coreDays.length; i++) {
        expect(coreDays[i] - coreDays[i - 1], `${weekStart} core consecutivo`).toBeGreaterThan(1);
      }
    }
  });

  it('los días de afinar de semana pico llevan fuerza y oly pero en técnico-ligero (menos series + nota del coach)', () => {
    const profile = makeProfile({ trainingDaysPerWeek: 5 });
    const setsOf = (s: DailySession) =>
      s.blocks.filter((b) => b.block === 'strength' && b.sets).reduce((n, b) => n + (b.sets ?? 0), 0);
    const baselineSets = setsOf(generateSessionForDate(profile, [], consecutiveDates(START, 1)[0], profile.goals));

    let lightDays = 0;
    for (const d of consecutiveDates(START, 84)) {
      const s = generateSessionForDate(profile, [], d, profile.goals);
      if (s.isRestDay) continue;
      const isLight = (s.coachReasons ?? []).some((r) => /técnico-ligero/i.test(r));
      if (!isLight) continue;
      lightDays++;
      // Sigue llevando los 4 principales, solo que la barra va ligera.
      expect(s.blocks.some((b) => b.block === 'strength'), `${s.date} sin fuerza`).toBe(true);
      expect(s.blocks.some((b) => b.block === 'oly'), `${s.date} sin oly`).toBe(true);
      expect(s.blocks.some((b) => b.block === 'wod'), `${s.date} sin WOD`).toBe(true);
      expect(setsOf(s), `${s.date} no recorta series`).toBeLessThan(baselineSets);
    }
    expect(lightDays, 'no se generó ningún día técnico-ligero en 12 semanas').toBeGreaterThan(0);
  });

  it('el core alterna entre circuito de reps y formato en intervalo Tabata, y el Tabata está bien formado', () => {
    const profile = makeProfile({ trainingDaysPerWeek: 5 });
    let circuits = 0;
    let tabatas = 0;
    for (const d of consecutiveDates(START, 56)) {
      const s = generateSessionForDate(profile, [], d, profile.goals);
      const core = s.blocks.filter((b) => (b.format ?? '').startsWith('Core'));
      if (core.length === 0) continue;
      const fmt = core[0].format ?? '';
      if (fmt.startsWith('Core · Tabata')) {
        tabatas++;
        expect(new Set(core.map((b) => b.movementId)).size, `${s.date}: Tabata no son 2 movimientos`).toBe(2);
        for (const b of core) {
          expect(b.reps).toBe('20 s');
          expect([4, 6]).toContain(b.sets);
          expect(getMovementById(b.movementId), `${s.date}: ${b.movementId} no existe`).toBeTruthy();
        }
      } else {
        circuits++;
        expect(fmt).toBe('Core · 3 rondas');
      }
    }
    expect(circuits, 'ningún circuito de core en 8 semanas').toBeGreaterThan(0);
    expect(tabatas, 'ningún core en formato Tabata en 8 semanas').toBeGreaterThan(0);
  });

  it('todo WOD generado (no benchmark) trae un objetivo orientativo en la nota', () => {
    const profile = makeProfile({ trainingDaysPerWeek: 5 });
    const missing: string[] = [];
    for (const d of consecutiveDates(START, 42)) {
      const s = generateSessionForDate(profile, [], d, profile.goals);
      const wod = s.blocks.find((b) => b.block === 'wod');
      if (!wod || s.isRestDay || wod.movementId.startsWith('benchmark:')) continue;
      // Un WOD real de la biblioteca lleva su texto original (y el objetivo publicado si la fuente lo da), no una estimacion del motor.
      if (wod.wodLibraryId) continue;
      if (!/Objetivo orientativo/.test(wod.notes ?? '')) missing.push(`${s.date}: ${wod.format}`);
    }
    expect(missing).toEqual([]);
  });

  it('aparecen los formatos nuevos: "al máximo" (puntúa reps) y cardio chipper (base aeróbica)', () => {
    // Varios calendarios semanales: los formatos raros salen de un sorteo sembrado por fecha, y con un
    // solo perfil un cambio inocuo del orden de generacion puede dejar 0 apariciones por puro azar.
    let maxReps = 0;
    let cardioChipper = 0;
    for (const trainingDaysPerWeek of [4, 5, 6] as const) {
    const profile = makeProfile({ trainingDaysPerWeek });
    for (const d of consecutiveDates(START, 168)) {
      const s = generateSessionForDate(profile, [], d, profile.goals);
      const wod = s.blocks.filter((b) => b.block === 'wod');
      if (wod.length === 0 || wod[0].movementId.startsWith('benchmark:')) continue;
      const fmt = wod[0].format ?? '';
      // Los WODs reales de la biblioteca tambien puntuan "Al máximo", pero sin estimacion del motor.
      if (fmt.startsWith('Al máximo') && !wod[0].wodLibraryId) {
        maxReps++;
        expect(wod[0].wodTarget?.scoreType, `${s.date} maxReps sin objetivo de reps`).toBe('reps');
        expect(wod[0].notes).toMatch(/Objetivo orientativo: ~\d+-\d+ reps/);
      }
      if (fmt.startsWith('Cardio chipper')) {
        cardioChipper++;
        expect(wod.length).toBeGreaterThanOrEqual(2);
        expect(wod[0].wodTarget?.scoreType).toBe('time');
        // 3 tramos descendentes en cada entrada.
        for (const b of wod) expect((b.reps ?? '').match(/\d+/g)?.length).toBe(3);
        // Nunca single + double under en el mismo chipper.
        const ids = wod.map((b) => b.movementId);
        expect(ids.includes('single-under') && ids.includes('double-under')).toBe(false);
      }
    }
    }
    expect(maxReps, 'ningún WOD "al máximo" en 24 semanas').toBeGreaterThan(0);
    expect(cardioChipper, 'ningún cardio chipper en 24 semanas').toBeGreaterThan(0);
  });

  it('con peso corporal registrado, los movimientos de WOD sin PR propio (thruster, KB, DB…) llevan carga', () => {
    const withBw = makeProfile({ trainingDaysPerWeek: 5, bodyweightLog: [{ date: '2026-01-01', kg: 82 }] });
    const noBw = makeProfile({ trainingDaysPerWeek: 5 });
    const BW_MOVES = new Set([
      'thruster',
      'shoulder-to-overhead',
      'sumo-deadlift-high-pull',
      'kettlebell-swing-russian',
      'kettlebell-swing-american',
      'dumbbell-snatch',
      'dumbbell-clean-and-jerk',
      'dumbbell-push-jerk',
      'devils-press',
    ]);
    let loadedWithBw = 0;
    let loadedWithoutBw = 0;
    for (const d of consecutiveDates(START, 84)) {
      for (const [profile, bump] of [
        [withBw, (n: number) => (loadedWithBw += n)] as const,
        [noBw, (n: number) => (loadedWithoutBw += n)] as const,
      ]) {
        const s = generateSessionForDate(profile, [], d, profile.goals);
        for (const b of s.blocks) {
          if (b.block !== 'wod' || b.movementId.startsWith('benchmark:')) continue;
          if (BW_MOVES.has(b.movementId) && b.loadKg && b.loadKg > 0) bump(1);
        }
      }
    }
    expect(loadedWithBw, 'con peso corporal, ningún movimiento sin-PR recibió carga').toBeGreaterThan(0);
    expect(loadedWithoutBw, 'sin peso corporal no debería derivarse carga de esos movimientos').toBe(0);
  });

  it('el día de recuperación activa (6 días/semana) lleva un remate de brazos', () => {
    const profile = makeProfile({ trainingDaysPerWeek: 6 });
    // 2026-01-08 es jueves = día de recuperación en el calendario de 6 días.
    const thursday = generateSessionForDate(profile, [], new Date('2026-01-08T12:00:00'), profile.goals);
    expect(thursday.isRestDay).toBe(false);
    expect(thursday.blocks.some((b) => (b.format ?? '').startsWith('Brazos'))).toBe(true);
    expect(thursday.blocks.some((b) => b.block === 'strength')).toBe(false);
  });
});
