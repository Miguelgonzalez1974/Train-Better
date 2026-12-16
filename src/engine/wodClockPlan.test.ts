import { describe, expect, it } from 'vitest';
import type { AthleteProfile, DailySession } from '../data/athlete/types';
import { serveCatalogWodBlocks } from './generateSession';
import { wodTimeCapFor } from './wodCap';
import { clockPlanFor, ghostMark, planHasRest, planSeconds, planState, planTap, previousMoveTimes, recordFromPlan, type ClockEvent, type ClockPlan } from './wodClockPlan';
import { getWodProfile } from './wodProfile';

const profile = { prs: {}, trainingDaysPerWeek: 5, macrocycles: [], goals: [], strengthPrograms: [], painFlags: [], readinessLog: [] } as unknown as AthleteProfile;
const sessionOf = (id: string) => ({ date: '2026-12-16', isRestDay: false, blocks: serveCatalogWodBlocks(id, profile)! }) as unknown as DailySession;
const planOf = (id: string) => clockPlanFor(sessionOf(id), 1);
const phases = (plan: ClockPlan) => plan.phases.map((p) => (p.kind === 'rest' ? `descanso ${p.seconds}` : p.moves.map((m) => `${m.name} ${m.amount}`.trim()).join(' + ')));
const done = (at: number): ClockEvent => ({ at, type: 'done' });
const record = (plan: ClockPlan, events: ClockEvent[], totalSeconds: number, date = '2026-12-16') => recordFromPlan({ plan, events, date, part: 1, key: 'bm:x', totalSeconds, rx: true })!;

describe('la escalera de series por calorías (Invictus 27)', () => {
  const plan = planOf('bm:invictus-27')!;

  it('son nueve series de bici y remo con su descanso, sin descanso al final', () => {
    expect(plan.word).toBe('Serie');
    expect(plan.groups).toBe(9);
    expect(plan.phases.filter((p) => p.kind === 'work')).toHaveLength(9);
    expect(plan.phases.filter((p) => p.kind === 'rest').map((p) => p.seconds)).toEqual([90, 90, 60, 60, 60, 45, 45, 45]);
    expect(phases(plan)[0]).toBe('Assault/Air Bike 30 cal + Row 30 cal');
    expect(phases(plan)[phases(plan).length - 1]).toBe('Assault/Air Bike 15 cal + Row 15 cal');
    expect(planSeconds(plan)).toBeNull();
  });

  it('ya no dura 2 minutos ni lleva un tope de 4', () => {
    expect(getWodProfile('bm:invictus-27')!.expectedMin).toBeGreaterThan(25);
    expect(wodTimeCapFor(sessionOf('bm:invictus-27'), 1)).toBeNull();
  });

  it('un toque por movimiento; el descanso arranca solo y termina solo', () => {
    const events = [done(100), done(210)];
    let s = planState(plan, events, 215);
    expect([s.phase, planTap(plan, s)]).toEqual([1, 'skip']);
    expect(s.splits.map((x) => x.seconds)).toEqual([100, 110]);
    // 90 s después de acabar el remo vuelve a tocar trabajar.
    s = planState(plan, events, 300);
    expect([s.phase, s.move, s.phaseStart, planTap(plan, s)]).toEqual([2, 0, 300, 'done']);
  });

  it('el descanso se puede saltar, y lo guardado no cuenta los descansos', () => {
    const events: ClockEvent[] = [done(100), done(210), { at: 240, type: 'skip' }, done(330)];
    expect(planState(plan, events, 335).splits.map((x) => x.seconds)).toEqual([100, 110, 90]);
    const r = record(plan, events, 335);
    expect(r).toMatchObject({ mode: 'movimiento', segments: [100, 110, 90], intervals: true, capped: true });
    expect(r.labels).toEqual(['Assault/Air Bike 30 cal · S1', 'Row 30 cal · S1', 'Assault/Air Bike 30 cal · S2']);
    expect(r.moves!.map((m) => [m.name, m.amount, m.group])).toEqual([['Assault/Air Bike', '30 cal', 0], ['Row', '30 cal', 0], ['Assault/Air Bike', '30 cal', 1]]);
  });

  it('entero deja de estar «sin terminar» y sirve de referencia la próxima vez', () => {
    let at = 0;
    const events: ClockEvent[] = [];
    for (const p of plan.phases) {
      if (p.kind === 'rest') {
        at += p.seconds!;
        continue;
      }
      for (let i = 0; i < p.moves.length; i++) events.push(done((at += 60)));
    }
    expect(planState(plan, events, at).finished).toBe(true);
    const r = record(plan, events, at, '2026-12-01');
    expect(r.capped).toBeUndefined();
    expect(previousMoveTimes(plan, 'bm:x', [r], '2026-12-16')!.seconds).toHaveLength(18);
    expect(previousMoveTimes(plan, 'bm:otro', [r], '2026-12-16')).toBeNull();
  });
});

describe('la raya del fantasma', () => {
  const at = (plan: ClockPlan, events: ClockEvent[], elapsed: number, durations: number[]) => ghostMark(plan, planState(plan, events, elapsed), elapsed, durations);

  it('en un WOD por tiempo está en la tarjeta que él hacía a esa hora', () => {
    const fran = planOf('bm:fran')!;
    const before = [60, 50, 40, 40, 30, 30];
    expect(at(fran, [], 30, before)).toEqual({ card: 0, frac: 0.5, laps: 0 });
    // Tú aún en la primera; él ya va por la mitad de la segunda.
    expect(at(fran, [], 85, before)).toEqual({ card: 1, frac: 0.5, laps: 0 });
    expect(at(fran, [], 900, before)).toEqual({ card: 5, frac: 1, laps: 0 });
    // Sin un tiempo por tarjeta no hay raya.
    expect(at(fran, [], 30, [100, 100, 100])).toBeNull();
  });

  it('en los descansos espera contigo', () => {
    const plan = planOf('bm:invictus-27')!;
    const before = Array.from({ length: 18 }, () => 60);
    const events = [done(50), done(100)];
    expect(at(plan, events, 100, before)).toEqual(at(plan, events, 160, before));
  });

  it('en un AMRAP aparece al acabar tu primera ronda y dice las rondas que os separan', () => {
    const cindy = planOf('bm:cindy')!;
    const rounds = [30, 30, 30, 30];
    expect(at(cindy, [done(10)], 20, rounds)).toBeNull();
    const events = [done(10), done(25), done(45)];
    expect(at(cindy, events, 50, rounds)).toMatchObject({ laps: 0 });
    expect(at(cindy, events, 100, rounds)!.laps).toBe(2);
  });
});

describe('la recuperación activa', () => {
  const wod = (movementId: string, reps: string) => ({ block: 'wod', movementId, reps, title: 'Recuperación activa', format: 'RPE 2 · 45 min total', notes: 'Cada 2000m de bici, para y haz 40m Waiter\u2019s Carry + 20m Sled Push.' });
  const session = { date: '2026-12-17', isRestDay: false, blocks: [wod('air-bike', '45 min total'), wod('waiters-carry', '40m'), wod('sled-push', '20m')] } as unknown as DailySession;
  const plan = clockPlanFor(session, 1)!;

  it('son rondas de bici y cortes durante 45 minutos, no un movimiento de 45 minutos', () => {
    expect(phases(plan)).toEqual(['Assault/Air Bike 2000 m + Waiter\u2019s Carry 40 m + Sled Push 20 m'.replace('\u2019', "'")]);
    expect(planSeconds(plan)).toBe(45 * 60);
    const s = planState(plan, [done(300), done(340), done(380), done(700)], 710);
    expect([s.lap, s.move]).toEqual([1, 1]);
  });

  it('cada ronda se guarda como antes, con lo que tardó cada parte', () => {
    const r = record(plan, [done(300), done(340), done(380)], 2700);
    expect(r).toMatchObject({ mode: 'ronda', amrap: true, segments: [380] });
    expect(r.moves!.map((m) => m.amount)).toEqual(['2000 m', '40 m', '20 m']);
  });
});

describe('otros formatos', () => {
  it('AMRAP con descansos: el reloj cuenta los tres bloques y no solo el primero', () => {
    const plan = planOf('lib:pj-2026-02-09-117')!;
    expect(planSeconds(plan)).toBe(4 * 60 * 3 + 2 * 60 * 2);
    expect(plan.phases.map((p) => [p.kind, p.seconds])).toEqual([['work', 240], ['rest', 120], ['work', 240], ['rest', 120], ['work', 240]]);
    // Dentro del bloque los movimientos dan vueltas; al acabar su tiempo pasa solo al descanso.
    const s = planState(plan, [done(30), done(70), done(100)], 120);
    expect([s.lap, s.move]).toEqual([1, 1]);
    expect(planState(plan, [done(30)], 241).phase).toBe(1);
  });

  it('intervalos de máximas repeticiones: trabajo y descanso alternados', () => {
    const plan = planOf('lib:pj-2026-09-07-2')!;
    expect(planSeconds(plan)).toBe(19 * 60);
    expect(planHasRest(plan)).toBe(true);
    // El «máx» no se toca: dura hasta que se acaba el minuto.
    expect(planTap(plan, planState(plan, [done(20)], 30))).toBeNull();
  });

  it('rondas por tiempo con descanso entre ellas', () => {
    expect(phases(planOf('bm:barbara')!).slice(0, 2)).toEqual(['Kipping Pull-Up 20 + Push-Up 30 + AbMat Sit-Up 40 + Air Squat 50', 'descanso 180']);
  });

  it('un chipper que repite movimientos los saca todos', () => {
    expect(planOf('lib:pj-2026-08-28-8')!.phases[0].moves).toHaveLength(8);
    expect(planOf('bm:murph')!.phases[0].moves.map((m) => m.amount)).toEqual(['1609 m', '100', '200', '300', '1609 m']);
  });

  it('una escalera y un AMRAP sin descanso', () => {
    expect(phases(planOf('bm:fran')!)).toEqual(['Thruster 21 + Kipping Pull-Up 21', 'Thruster 15 + Kipping Pull-Up 15', 'Thruster 9 + Kipping Pull-Up 9']);
    const cindy = planOf('bm:cindy')!;
    expect(planSeconds(cindy)).toBe(1200);
    const r = record(cindy, [done(10), done(25), done(50), done(65)], 1200);
    expect(r).toMatchObject({ mode: 'ronda', amrap: true, segments: [50] });
    expect(r.moves).toHaveLength(4);
  });

  it('una escalera se sigue guardando por rondas (para el informe de ritmo)', () => {
    const fran = planOf('bm:fran')!;
    const r = record(fran, [done(60), done(110), done(150), done(190), done(215), done(240)], 240);
    expect(r).toMatchObject({ mode: 'movimiento', labels: ['Thruster', 'Kipping Pull-Up'], segments: [60, 50, 40, 40, 25, 25] });
    expect(r.intervals).toBeUndefined();
  });

  it('lo que no se entiende no se inventa', () => {
    // Intervalos on/off escritos de una forma que no se lee.
    expect(planOf('bm:no-shoes-no-shirt-no-problem')).toBeNull();
  });

  it('las «series» ya cuentan todas en la duración', () => {
    expect(getWodProfile('bm:mayhem-13')!.expectedMin).toBeGreaterThan(8);
  });
});
