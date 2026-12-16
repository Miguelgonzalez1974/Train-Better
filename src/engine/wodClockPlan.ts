import type { DailySession, SessionBlockResult, WodSplitsRecord } from '../data/athlete/types';
import { benchmarkWorkouts, getMovementById } from '../data/movements';
import { isRecoveryBlock, recoveryRounds } from './energyBonus';
import { wodMovementsOfSession } from './generateSession';
import { wodCapFor } from './wodCap';
import { explainWod, originalWodTextOf } from './wodExplain';
import { ladderOf, roundsOfFormat } from './wodGhost';
import { wodIntervalsOf } from './wodIntervals';
import { getWodScoreType } from './wodScoring';
import { matchMovement, programmedBlocks, setsByCalories, structureFromBenchmark, type WodLine } from './wodStructure';

/**
 * El WOD de hoy como lo recorre el reloj: tramos de trabajo y de descanso, con los movimientos de cada uno. De aquí salen la tira de tarjetas
 * (un toque por movimiento), los descansos que arrancan solos y los tiempos que se guardan. Solo se construye cuando el texto se entiende con
 * seguridad: si no, null y el reloj queda como siempre (mejor sin tira que con un descanso o un tope inventados). Puro.
 */

export interface ClockMove {
  movementId?: string;
  name: string;
  /** Lo que hay que hacer, en corto: «30 cal», «400 m», «15», «máx»; vacío si no se sabe. */
  amount: string;
  loadKg?: number;
}

export interface ClockPhase {
  kind: 'work' | 'rest';
  /** La serie, ronda o bloque al que pertenece (desde 0). El descanso lleva el de la que acaba de terminar. */
  group: number;
  moves: ClockMove[];
  /** Duración fija: el tramo acaba solo. Sin ella (solo trabajo), acaba al tocar el último movimiento. */
  seconds?: number;
  /** Dentro del tramo se da vueltas a los movimientos hasta que se acaba el tiempo (un AMRAP). */
  loop?: boolean;
}

export interface ClockPlan {
  word: 'Serie' | 'Ronda' | 'Bloque';
  groups: number;
  phases: ClockPhase[];
  /** Trabajo suave (recuperación activa): sus minutos son lo que dura la sesión, no el límite de un AMRAP. */
  easy?: boolean;
}

export interface ClockEvent {
  /** Segundos del cronómetro. */
  at: number;
  /** Movimiento hecho, o descanso saltado. */
  type: 'done' | 'skip';
}

export interface CardSplit {
  phase: number;
  move: number;
  /** Vuelta dentro de un tramo en bucle (0 en los demás). */
  lap: number;
  seconds: number;
}

export interface PlanState {
  /** El tramo en curso (igual a `phases.length` si ya terminó). */
  phase: number;
  move: number;
  lap: number;
  phaseStart: number;
  moveStart: number;
  finished: boolean;
  splits: CardSplit[];
}

export const planTimed = (plan: ClockPlan): boolean => plan.phases.every((p) => p.seconds !== undefined);
export const planHasRest = (plan: ClockPlan): boolean => plan.phases.some((p) => p.kind === 'rest');
/** La duración entera de un plan con todos los tramos cronometrados, o null. */
export const planSeconds = (plan: ClockPlan): number | null => (planTimed(plan) ? plan.phases.reduce((s, p) => s + p.seconds!, 0) : null);
/** Un AMRAP de un solo tramo: se cuenta en rondas, como siempre. */
export const planSingleAmrap = (plan: ClockPlan): boolean => plan.phases.length === 1 && Boolean(plan.phases[0].loop);
/** Sin descansos ni tramos por tiempo: un WOD por tiempo de principio a fin. */
export const planSimple = (plan: ClockPlan): boolean => plan.phases.every((p) => p.kind === 'work' && p.seconds === undefined);

/** Dónde va el reloj a los `elapsed` segundos, con los toques dados. Los tramos con duración pasan solos. */
export function planState(plan: ClockPlan, events: ClockEvent[], elapsed: number): PlanState {
  let phase = 0;
  let move = 0;
  let lap = 0;
  let phaseStart = 0;
  let moveStart = 0;
  let e = 0;
  const splits: CardSplit[] = [];
  const advance = (at: number) => {
    phase++;
    move = 0;
    lap = 0;
    phaseStart = at;
    moveStart = at;
  };
  while (phase < plan.phases.length) {
    const p = plan.phases[phase];
    const end = p.seconds !== undefined ? phaseStart + p.seconds : Infinity;
    const event = events[e];
    const due = event && event.at <= elapsed && event.at < end;
    if (p.kind === 'rest') {
      if (due && event.type === 'skip') {
        e++;
        advance(event.at);
      } else if (due) e++;
      else if (elapsed >= end) advance(end);
      else break;
    } else if (due && event.type === 'done') {
      e++;
      splits.push({ phase, move, lap, seconds: Math.max(0, event.at - moveStart) });
      moveStart = event.at;
      if (move < p.moves.length - 1) move++;
      else if (p.loop) {
        move = 0;
        lap++;
      } else if (p.seconds === undefined) advance(event.at);
    } else if (due) e++;
    else if (elapsed >= end) advance(end);
    else break;
  }
  return { phase, move, lap, phaseStart, moveStart, finished: phase >= plan.phases.length, splits };
}

/** Si el toque vale ahora: en un tramo por tiempo sin vueltas, el último movimiento dura hasta que se acabe el tiempo. */
export function planTap(plan: ClockPlan, state: PlanState): ClockEvent['type'] | null {
  const p = plan.phases[state.phase];
  if (!p) return null;
  if (p.kind === 'rest') return 'skip';
  if (p.seconds !== undefined && !p.loop && state.move === p.moves.length - 1) return null;
  return 'done';
}

/** Por dónde va el fantasma sobre las tarjetas. */
export interface GhostMark {
  /** La tarjeta: el movimiento entre todos (WOD por tiempo) o dentro de la ronda (AMRAP). */
  card: number;
  /** Cuánto de ella lleva recorrido (0..1). */
  frac: number;
  /** En un AMRAP, las rondas que te saca (negativo: se las sacas tú); 0 si vais en la misma. */
  laps: number;
}

/**
 * Dónde estaría ahora el fantasma. `durations` son sus segundos por movimiento (WOD por tiempo) o por ronda (AMRAP). Se mide en tiempo de
 * trabajo, así que en los descansos espera contigo, igual que la diferencia en segundos. Dentro de un movimiento avanza a ritmo constante. En
 * un AMRAP el reparto de su ronda entre los movimientos sale de tu última ronda, así que aparece al acabar la primera. null si no se puede saber.
 */
export function ghostMark(plan: ClockPlan, state: PlanState, elapsed: number, durations: number[]): GhostMark | null {
  const loop = planSingleAmrap(plan);
  if (!loop && plan.phases.some((p) => p.kind === 'work' && p.seconds !== undefined)) return null;
  const moving = plan.phases[state.phase]?.kind === 'work' ? Math.max(0, elapsed - state.moveStart) : 0;
  const time = state.splits.reduce((s, x) => s + x.seconds, 0) + moving;
  let before = 0;
  let i = 0;
  while (i < durations.length && before + durations[i] <= time) before += durations[i++];
  const into = i < durations.length ? (time - before) / durations[i] : 0;

  if (!loop) {
    const cards = plan.phases.reduce((n, p) => n + p.moves.length, 0);
    if (durations.length !== cards) return null;
    return i < cards ? { card: i, frac: into, laps: 0 } : { card: cards - 1, frac: 1, laps: 0 };
  }
  const size = plan.phases[0].moves.length;
  if (state.lap === 0) return null;
  const last = state.splits.filter((x) => x.lap === state.lap - 1);
  const total = last.reduce((s, x) => s + x.seconds, 0);
  if (last.length !== size || !(total > 0)) return null;
  let left = into * total;
  let card = 0;
  while (card < size - 1 && left >= last[card].seconds) left -= last[card++].seconds;
  return { card, frac: Math.min(1, last[card].seconds > 0 ? left / last[card].seconds : 0), laps: i - state.lap };
}

// ---------------------------------------------------------------------------------------------
// Construcción del plan
// ---------------------------------------------------------------------------------------------

const REST_WORD = /\brest\b|descans|\boff\b|intervalo/i;
/** Por parejas o equipos no se toca cada movimiento: se reparte. */
const TEAM = /parejas?|equipos?|partner|\bteam\b/i;
/** Más tarjetas que estas no se tocan a mano en un WOD por tiempo. */
const MAX_CARDS = 80;
const short = (name: string) => name.replace(/\s*\([^)]*\)\s*$/, '');
const nameOf = (id: string) => short(getMovementById(id)?.name ?? id);

function partBlocks(session: DailySession, part: 1 | 2): SessionBlockResult[] {
  const all = session.blocks.filter((b) => b.block === 'wod');
  return all.some((b) => b.wodPart !== undefined) ? all.filter((b) => (b.wodPart ?? 1) === part) : part === 1 ? all : [];
}

interface Entry {
  id: string;
  /** El movimiento que pide el WOD, antes de cualquier cambio. */
  original: string;
  reps?: string;
  loadKg?: number;
}

/** Los movimientos de una parte del WOD, en orden, con las repeticiones y kilos propuestos cuando se conocen y con los cambios aplicados. */
function entriesOf(session: DailySession, part: 1 | 2): Entry[] {
  const blocks = partBlocks(session, part);
  const whole = blocks.find((b) => b.wodCatalogId || b.movementId.startsWith('benchmark:'));
  return wodMovementsOfSession(session)
    .filter((m) => m.part === part && getMovementById(m.movementId))
    .map((m) => {
      const own = blocks.find((b) => b.movementId === m.movementId);
      const id = whole?.benchmarkSwaps?.[m.movementId] ?? m.movementId;
      const loadKg = own?.loadKg ?? whole?.benchmarkLoads?.[m.movementId] ?? m.rxKg;
      return { id, original: m.movementId, ...(own?.reps ? { reps: own.reps } : {}), ...(loadKg ? { loadKg } : {}) };
    });
}

const moveOf = (e: Entry, amount = e.reps ?? ''): ClockMove => ({ movementId: e.id, name: nameOf(e.id), amount, ...(e.loadKg ? { loadKg: e.loadKg } : {}) });

const work = (group: number, moves: ClockMove[], extra: Partial<ClockPhase> = {}): ClockPhase => ({ kind: 'work', group, moves, ...extra });
const rest = (group: number, seconds: number): ClockPhase => ({ kind: 'rest', group, moves: [], seconds });

/** El plan si tiene sentido (algo que marcar o un descanso que señalar) y no es disparatado. */
function checked(word: ClockPlan['word'], phases: ClockPhase[]): ClockPlan | null {
  while (phases.length > 0 && phases[phases.length - 1].kind === 'rest') phases.pop();
  if (phases.length === 0 || phases.length > 200) return null;
  if (phases.some((p) => (p.kind === 'work' && p.moves.length === 0) || (p.seconds !== undefined && !(p.seconds > 0)))) return null;
  if (phases.length === 1 && phases[0].moves.length < 2) return null;
  const groups = new Set(phases.map((p) => p.group)).size;
  return { word, groups, phases };
}

/** La cantidad de una línea leída. «1» sin un 1 escrito es que no decía cuánto («máximo de calorías de remo»). */
const unitAmount = (l: WodLine, text = ''): string => {
  if (l.unit !== 'reps') return `${l.amount} ${l.unit}`;
  if (l.amount === 1 && /m[áa]x/i.test(l.label)) return 'máx';
  return l.amount === 1 && !/\b1\s/.test(text) ? '' : `${l.amount}`;
};
/** «4.000 m» son cuatro mil, no cuatro. */
const thousands = (text: string) => text.replace(/(\d)\.(\d{3})\b/g, '$1$2');

// --- Texto original de la biblioteca ---------------------------------------------------------

/** Un movimiento de una línea del original («30/20 Assault AirBike (calories)», «Max Power Snatches 75/35#»). */
function originalMove(text: string, entries: Entry[]): ClockMove {
  const calories = /calor|\bcals?\b/i.test(text);
  const clean = text
    .replace(/\s*\(?\d+(?:\s*\/\s*\d+)?\s*(?:#|lbs?\b)\)?/gi, '')
    .replace(/\s*\d+(?:\s*\/\s*\d+)?\s*["”]/g, '')
    .replace(/\((?:calories|meters)\)|\bcalories\b|\*/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  let amount = '';
  let label = clean;
  let m: RegExpExecArray | null;
  if (/^max\b/i.test(clean)) {
    amount = 'máx';
    label = clean.replace(/^max\s+/i, '');
  } else if ((m = /^(\d+)(?:\s*\/\s*\d+)?\s*(m|cal)\b\s*(.*)$/i.exec(clean))) {
    amount = `${m[1]} ${m[2].toLowerCase()}`;
    label = m[3];
  } else if ((m = /^(\d+)(?:\s*\/\s*\d+)?\s+(.*)$/.exec(clean))) {
    amount = calories ? `${m[1]} cal` : m[1];
    label = m[2];
  }
  const id = matchMovement(label || text, entries.map((e) => e.id));
  const entry = entries.find((e) => e.id === id);
  return { ...(id ? { movementId: id } : {}), name: id ? nameOf(id) : label || text, amount, ...(entry?.loadKg ? { loadKg: entry.loadKg } : {}) };
}

interface Segment {
  seconds?: number;
  rest: boolean;
  loop: boolean;
  moves: string[];
}

const TIMED = /^(\d+)\s*(min(?:ute)?s?|sec(?:ond)?s?)\b\s*(.*)$/i;
const toSeconds = (n: string, unit: string) => Number(n) * (/^min/i.test(unit) ? 60 : 1);

/** Los tramos cronometrados de un original («4 min AMRAP: … 2 min Rest …», «2 min: … 1 min: Rest»), o null si algo no se entiende. */
function originalSegments(lines: string[]): Segment[] | null {
  const out: Segment[] = [];
  for (const line of lines) {
    const bullet = line.startsWith('•');
    const text = line.replace(/^•\s*/, '');
    const t = TIMED.exec(text);
    if (!bullet) {
      if (t && /^(?:amrap)?\s*(?:\([^)]*\))?\s*:?\s*(?:rest)?\s*(?:\([^)]*\))?\s*:?$/i.test(t[3])) {
        out.push({ seconds: toSeconds(t[1], t[2]), rest: /rest/i.test(t[3]), loop: /amrap/i.test(t[3]), moves: [] });
      } else if (/^rest:?$/i.test(text) && out.length > 0) out[out.length - 1].rest = true;
      else if (out.length > 0) break;
      continue;
    }
    if (t) {
      const tail = t[3].replace(/^:\s*/, '');
      const isRest = /^rest\b/i.test(tail);
      out.push({ seconds: toSeconds(t[1], t[2]), rest: isRest, loop: false, moves: isRest ? [] : [tail] });
      continue;
    }
    const current = out[out.length - 1];
    if (!current) return null;
    if (/^rest\b/i.test(text)) {
      if (current.moves.length > 0) return null;
      current.rest = true;
    } else current.moves.push(text);
  }
  return out;
}

function fromOriginal(original: string, entries: Entry[]): ClockPlan | null {
  const lines = original
    .split('\n')
    .map((l) => l.replace(/­/g, '').trim())
    .filter(Boolean);
  const header = lines[0]?.toLowerCase() ?? '';
  if (/emom|e\d+mom|^every/.test(header)) return null;

  const forTime = /^(\d+) rounds? for time/.exec(header);
  if (forTime) {
    // «10 rounds for time: … • 1 min Rest»: el descanso es la última línea de la ronda. Otra forma de descanso no se interpreta.
    const bullets = lines.slice(1).filter((l) => l.startsWith('•')).map((l) => l.replace(/^•\s*/, ''));
    const last = TIMED.exec(bullets[bullets.length - 1] ?? '');
    const moves = bullets.slice(0, -1);
    if (!last || !/^rest$/i.test(last[3]) || moves.length === 0 || moves.some((m) => REST_WORD.test(m) || TIMED.test(m))) return null;
    const restSeconds = toSeconds(last[1], last[2]);
    const phases: ClockPhase[] = [];
    for (let r = 0; r < Number(forTime[1]); r++) phases.push(work(r, moves.map((m) => originalMove(m, entries))), rest(r, restSeconds));
    return checked('Ronda', phases);
  }

  const maxFor = /^(\d+) rounds? for max/.exec(header);
  const amrapBlocks = /^\d+ min(?:ute)?s? amrap/.test(header);
  if (!maxFor && !amrapBlocks) return null;
  const segments = originalSegments(lines);
  if (!segments || segments.length === 0 || segments.some((s) => !s.seconds || (!s.rest && s.moves.length === 0))) return null;
  const rounds = maxFor ? Number(maxFor[1]) : 1;
  const phases: ClockPhase[] = [];
  let block = 0;
  for (let r = 0; r < rounds; r++) {
    for (const s of segments) {
      const group = maxFor ? r : block;
      if (s.rest) {
        phases.push(rest(maxFor ? r : Math.max(0, block - 1), s.seconds!));
        continue;
      }
      phases.push(work(group, s.moves.map((m) => originalMove(m, entries)), { seconds: s.seconds, ...(s.loop ? { loop: true } : {}) }));
      if (!maxFor) block++;
    }
  }
  const total = phases.reduce((sum, p) => sum + p.seconds!, 0);
  if (total < 180 || total > 3600) return null;
  return checked(maxFor ? 'Ronda' : 'Bloque', phases);
}

// --- Benchmarks (texto en castellano) --------------------------------------------------------

const clockSeconds = (min: string, sec?: string, unit?: string) => (unit && /^s/i.test(unit) && !sec ? Number(min) : Number(min) * 60 + Number(sec ?? 0));

/** Las cantidades de una vuelta de un benchmark, si el texto se entiende entero y cuadra con sus movimientos. */
function benchmarkMoves(text: string, entries: Entry[]): ClockMove[] {
  const s = structureFromBenchmark(thousands(text), entries.map((e) => e.id), null);
  if (s.coverage === 'full' && s.work.length >= entries.length && s.work.length > 0) {
    const pass = s.work.slice(0, entries.length);
    if (pass.every((l, i) => l.movementId === entries[i].id)) return pass.map((l, i) => moveOf(entries[i], unitAmount(l, text)));
  }
  return entries.map((e) => moveOf(e));
}

/** Los elementos de un trozo de texto («10 Pull-Up, 10 GHD Sit-Up») como movimientos con su cantidad; null si alguno no se reconoce. */
function movesFromText(body: string, entries: Entry[]): ClockMove[] | null {
  const s = structureFromBenchmark(`AMRAP 1: ${thousands(body)}`, entries.map((e) => e.id), null);
  if (s.coverage !== 'full' || s.work.length === 0) return null;
  return s.work.map((l) => moveOf(entries.find((e) => e.id === l.movementId) ?? { id: l.movementId!, original: l.movementId! }, unitAmount(l, body)));
}

/** «AMRAP 10:00: …; descanso 2 min; AMRAP 10:00: …» (o «repetir AMRAP 10:00»). */
function writtenBlocks(text: string, entries: Entry[]): ClockPhase[] | null {
  const phases: ClockPhase[] = [];
  let block = 0;
  for (const raw of text.split(';')) {
    const piece = raw.trim();
    let m: RegExpExecArray | null;
    if ((m = /^amrap (\d+)(?::(\d{2}))?\s*(?:min)?\s*:\s*(.+)$/i.exec(piece))) {
      const moves = movesFromText(m[3], entries);
      if (!moves) return null;
      phases.push(work(block++, moves, { seconds: clockSeconds(m[1], m[2]), loop: true }));
    } else if ((m = /^descanso (\d+)(?::(\d{2}))?\s*(seg|min)?\.?$/i.exec(piece))) {
      phases.push(rest(Math.max(0, block - 1), clockSeconds(m[1], m[2], m[3])));
    } else if ((m = /^repetir (?:el )?amrap (\d+)(?::(\d{2}))?\.?$/i.exec(piece))) {
      const prev = [...phases].reverse().find((p) => p.kind === 'work');
      if (!prev) return null;
      phases.push(work(block++, prev.moves, { seconds: clockSeconds(m[1], m[2]), loop: true }));
    } else return null;
  }
  return phases;
}

/** AMRAPs en bloques con descanso. El total tiene que cuadrar con el que ya lee `programmedBlocks`; si no, no se interpreta. */
function benchmarkBlocks(text: string, entries: Entry[]): ClockPlan | null {
  const lower = text.toLowerCase().replace(/\s+/g, ' ');
  const read = programmedBlocks(lower);
  if (!read || read.blocks < 2) return null;
  const total = Math.round(read.minutes * 60);
  let phases = writtenBlocks(text, entries);
  if (!phases) {
    let lengths: number[] | null = null;
    const same = /(\d+)\s*(?:series|rondas|bloques|sets)(?: x| de|:)? amrap (\d+)(?::(\d{2}))?/.exec(lower);
    const listed = /bloques amrap \(?(\d+(?:-\d+)+)\)?/.exec(lower);
    if (same) lengths = Array.from({ length: Number(same[1]) }, () => clockSeconds(same[2], same[3]));
    else if (listed) lengths = listed[1].split('-').map((n) => Number(n) * 60);
    // Un texto que cambia los movimientos de un bloque a otro no se reparte a ciegas.
    if (!lengths || lengths.length !== read.blocks || /bloque \d/.test(lower)) return null;
    const gaps = lengths.length - 1;
    const between = (total - lengths.reduce((s, n) => s + n, 0)) / gaps;
    if (between < 0 || !Number.isInteger(between)) return null;
    const colon = text.indexOf(':', (same?.index ?? listed?.index ?? 0) + (same?.[0].length ?? listed?.[0].length ?? 0));
    const moves = colon > 0 ? benchmarkMoves(`AMRAP 1: ${text.slice(colon + 1)}`, entries) : entries.map((e) => moveOf(e));
    const built: ClockPhase[] = [];
    lengths.forEach((seconds, i) => {
      built.push(work(i, moves, { seconds, loop: true }));
      if (between > 0 && i < gaps) built.push(rest(i, between));
    });
    phases = built;
  }
  const sum = phases.reduce((s, p) => s + (p.seconds ?? 0), 0);
  return Math.abs(sum - total) <= 1 ? checked('Bloque', phases) : null;
}

/** «5 rondas … (descanso 2:00 entre series): …»: rondas por tiempo con el mismo descanso entre todas. */
function benchmarkRounds(text: string, entries: Entry[]): ClockPlan | null {
  const lower = text.toLowerCase().replace(/\s+/g, ' ');
  const head = /^(\d+) (series|sets|rondas|rounds)\b/.exec(lower);
  if (!head || !/entre (?:series|rondas|sets|ellas)/.test(lower)) return null;
  if (/amrap|emom|escalera|variable|bajando|subiendo|creciente|decreciente|cada vez|1:1|\bm[áa]s larga/.test(lower)) return null;
  if ((lower.match(/\d+ (?:series|sets|rondas|rounds)\b/g) ?? []).length !== 1) return null;
  const rests = [...lower.matchAll(/descanso (?:de )?(\d+)(?::(\d{2}))? ?(seg|min)?|(\d+) ?(seg|min)\w* de descanso/g)];
  if (rests.length !== 1) return null;
  const r = rests[0];
  const seconds = r[1] !== undefined ? clockSeconds(r[1], r[2], r[3]) : clockSeconds(r[4], undefined, r[5]);
  const n = Number(head[1]);
  if (n < 2 || !(seconds > 0)) return null;
  const moves = benchmarkMoves(text, entries);
  const phases: ClockPhase[] = [];
  for (let i = 0; i < n; i++) phases.push(work(i, moves), rest(i, seconds));
  return checked(/series|sets/.test(head[2]) ? 'Serie' : 'Ronda', phases);
}

/** La escalera de intervalos por calorías (Invictus 27): todas las máquinas en cada serie, con un descanso que va bajando. */
function calorieSets(text: string, entries: Entry[]): ClockPlan | null {
  const sets = setsByCalories(text);
  if (!sets || entries.length === 0) return null;
  const phases = sets.flatMap((s, i) => [work(i, entries.map((e) => moveOf(e, `${s.cal} cal`))), rest(i, s.restSeconds)]);
  return checked('Serie', phases);
}

// --- Generales -------------------------------------------------------------------------------

/** Los WOD que genera el coach por intervalos: el formato dice los bloques y el descanso. */
function generatedIntervals(format: string, entries: Entry[]): ClockPlan | null {
  const moves = entries.map((e) => moveOf(e));
  const every = /cada (\d+):(\d{2}) x (\d+)/i.exec(format);
  if (every) {
    const seconds = Number(every[1]) * 60 + Number(every[2]);
    return checked('Bloque', Array.from({ length: Number(every[3]) }, (_, i) => work(i, moves, { seconds })));
  }
  const iv = wodIntervalsOf(format);
  if (!iv) return null;
  const loop = /amrap/i.test(format);
  const phases: ClockPhase[] = [];
  iv.blocks.forEach((seconds, i) => {
    phases.push(work(i, moves, { seconds, ...(loop ? { loop: true } : {}) }));
    if (iv.restSeconds > 0 && i < iv.blocks.length - 1) phases.push(rest(i, iv.restSeconds));
  });
  return checked('Bloque', phases);
}

/** Reparte las tarjetas en rondas iguales (si cuadran) y arma el plan. */
function roundsPlan(moves: ClockMove[], rounds: number): ClockPlan | null {
  if (moves.length < 2 || moves.length > MAX_CARDS) return null;
  const n = rounds > 1 && moves.length % rounds === 0 ? rounds : 1;
  const size = moves.length / n;
  return checked('Ronda', Array.from({ length: n }, (_, r) => work(r, moves.slice(r * size, (r + 1) * size))));
}

/**
 * Por tiempo, de una programación real: todas las líneas del original en orden (un chipper repite movimientos), por rondas o por escalones. Si el
 * original tiene partes que no son una simple lista («then…», «cada minuto…»), no se interpreta.
 */
function forTimeFromOriginal(original: string, entries: Entry[]): ClockPlan | null {
  const header = (original.split('\n').find((l) => l.trim()) ?? '').toLowerCase().trim();
  const read = explainWod(original);
  if (!read || read.segments.length !== 1 || read.segments[0].rest) return null;
  const moves = read.segments[0].bullets.map((b) => originalMove(b.text, entries));
  const ladder = /^(\d+(?:[-–]\d+)+) reps?/.exec(header);
  if (ladder) {
    const steps = ladder[1].split(/[-–]/);
    const all = steps.flatMap((step) => moves.map((m) => ({ ...m, amount: m.amount || step })));
    return roundsPlan(all, steps.length);
  }
  const rounds = Number(/^(\d+) rounds? for time/.exec(header)?.[1] ?? /^for time, (\d+) rounds?/.exec(header)?.[1] ?? 1);
  return roundsPlan(Array.from({ length: rounds }, () => moves).flat(), rounds);
}

/** Por tiempo, de un benchmark: solo si el texto se entiende entero (si no, faltarían movimientos repetidos). */
function forTimeFromBenchmark(text: string, entries: Entry[], rounds: number): ClockPlan | null {
  // Los cambios de movimiento ya están en las entradas: el texto se lee con los originales y se traduce por posición.
  const s = structureFromBenchmark(thousands(text), entries.map((e) => e.original), null);
  if (s.coverage !== 'full') return null;
  const moves = s.work.map((l) => {
    const entry = entries.find((e) => e.original === l.movementId);
    return entry ? moveOf(entry, unitAmount(l, text)) : null;
  });
  return moves.every((m): m is ClockMove => m !== null) ? roundsPlan(moves as ClockMove[], rounds) : null;
}

/** Por tiempo, de los que genera el coach: una tarjeta por movimiento y ronda, con la cantidad de cada ronda. */
function forTimeGenerated(entries: Entry[], rounds: number, repsByRound: number[] | undefined): ClockPlan | null {
  const moves = Array.from({ length: rounds }, (_, r) => entries.map((e) => moveOf(e, repsByRound?.[r] ? `${repsByRound[r]}` : (e.reps ?? '')))).flat();
  return roundsPlan(moves, rounds);
}

/** El plan del reloj para una parte del WOD de la sesión, o null si no se puede saber con seguridad. */
export function clockPlanFor(session: DailySession, part: 1 | 2 = 1): ClockPlan | null {
  const blocks = partBlocks(session, part);
  const entries = entriesOf(session, part);
  if (blocks.length === 0 || entries.length === 0) return null;
  // La recuperación activa: bici hasta los metros, los cortes, y vuelta a empezar hasta que se acaba el tiempo.
  if (isRecoveryBlock(blocks[0])) {
    const recipe = recoveryRounds(blocks);
    if (!recipe) return null;
    const moves = entries.map((e, i) => moveOf(e, i === 0 ? `${recipe.meters} m` : (e.reps ?? '').replace(/(\d)m$/, '$1 m')));
    const plan = checked('Ronda', [work(0, moves, { seconds: recipe.minutes * 60, loop: true })]);
    return plan && { ...plan, easy: true };
  }
  const format = blocks[0].format ?? '';
  const bench = blocks.find((b) => b.movementId.startsWith('benchmark:'));
  const benchmark = bench ? benchmarkWorkouts.find((w) => w.id === bench.movementId.slice('benchmark:'.length)) : undefined;
  const original = originalWodTextOf(blocks[0].notes);
  const text = original ?? benchmark?.format ?? format;
  if (/emom|e\d+mom|cada minuto/i.test(text) || TEAM.test(text)) return null;

  if (original && REST_WORD.test(original)) return fromOriginal(original, entries);
  if (benchmark && !original) {
    const special = calorieSets(benchmark.format, entries) ?? benchmarkBlocks(benchmark.format, entries) ?? benchmarkRounds(benchmark.format, entries);
    if (special) return special;
  }
  if (!original && !benchmark) {
    const intervals = generatedIntervals(format, entries);
    if (intervals) return intervals;
  }
  if (REST_WORD.test(text) || /cada \d/i.test(text)) return null;

  const cap = wodCapFor(session, part);
  if (cap?.kind === 'amrap' && getWodScoreType(session, part) === 'rounds+reps') {
    const moves = benchmark && !original ? benchmarkMoves(benchmark.format, entries) : entries.map((e) => moveOf(e));
    return checked('Ronda', [work(0, moves, { seconds: cap.seconds, loop: true })]);
  }
  if (getWodScoreType(session, part) !== 'time') return null;
  if (original) return forTimeFromOriginal(original, entries);
  const rounds = roundsOfFormat(benchmark?.format ?? format);
  if (benchmark) return forTimeFromBenchmark(benchmark.format, entries, rounds);
  return forTimeGenerated(entries, rounds, ladderOf(format) ?? undefined);
}

// ---------------------------------------------------------------------------------------------
// Lo que se guarda
// ---------------------------------------------------------------------------------------------

const labelOf = (m: ClockMove) => (m.amount ? `${m.name} ${m.amount}` : m.name);

/** Los toques de hoy como registro de parciales, con lo que tardó cada movimiento (sin contar los descansos). null si no se marcó nada. */
export function recordFromPlan(args: {
  plan: ClockPlan;
  events: ClockEvent[];
  date: string;
  part: 1 | 2;
  key: string;
  totalSeconds: number;
  rx: boolean;
  family?: string | null;
  basePlan?: WodSplitsRecord['plan'];
  heart?: WodSplitsRecord['heart'];
}): WodSplitsRecord | null {
  const { plan, events, date, part, key, totalSeconds, rx, family, basePlan, heart } = args;
  const state = planState(plan, events, totalSeconds);
  if (state.splits.length === 0) return null;
  const tenth = (n: number) => Math.round(n * 10) / 10;
  const moves = state.splits.map((s) => {
    const p = plan.phases[s.phase];
    const m = p.moves[s.move];
    return {
      ...(m.movementId ? { movementId: m.movementId } : {}),
      name: m.name,
      ...(m.amount ? { amount: m.amount } : {}),
      ...(m.loadKg ? { loadKg: m.loadKg } : {}),
      group: p.group + s.lap,
      seconds: tenth(s.seconds),
    };
  });
  const base = { date, part, key, totalSeconds: Math.round(totalSeconds), rx, moves, ...(family ? { family } : {}), ...(basePlan ? { plan: basePlan } : {}), ...(heart ? { heart } : {}) };

  // Un AMRAP de un tramo se sigue guardando por rondas completas (así vale de fantasma como hasta ahora).
  if (planSingleAmrap(plan)) {
    const size = plan.phases[0].moves.length;
    const laps = Math.floor(state.splits.length / size);
    const segments = Array.from({ length: laps }, (_, i) => tenth(state.splits.slice(i * size, (i + 1) * size).reduce((s, v) => s + v.seconds, 0)));
    return { ...base, mode: 'ronda', labels: [], segments, amrap: true };
  }

  const simple = planSimple(plan);
  const names = (p: ClockPhase) => p.moves.map((m) => m.name).join('|');
  const cyclic = simple && plan.phases.every((p) => names(p) === names(plan.phases[0]));
  const labels = cyclic
    ? plan.phases[0].moves.map((m) => m.name)
    : state.splits.map((s) => `${labelOf(plan.phases[s.phase].moves[s.move])}${plan.groups > 1 ? ` · ${plan.word[0]}${plan.phases[s.phase].group + 1}` : ''}`);
  return {
    ...base,
    mode: 'movimiento',
    labels,
    segments: moves.map((m) => m.seconds),
    ...(simple ? {} : { intervals: true }),
    ...(!planTimed(plan) && !state.finished ? { capped: true } : {}),
  };
}

/** Tus tiempos por movimiento la mejor vez anterior que hiciste este mismo WOD entero (mismos movimientos y cantidades), o null. */
export function previousMoveTimes(plan: ClockPlan, key: string, records: WodSplitsRecord[], todayIso: string): { date: string; seconds: number[]; totalSeconds: number } | null {
  const expected = plan.phases.filter((p) => p.kind === 'work').flatMap((p) => p.moves.map(labelOf));
  let best: { date: string; seconds: number[]; totalSeconds: number; total: number } | null = null;
  for (const r of records) {
    if (r.key !== key || r.date >= todayIso || r.capped || !r.moves || r.moves.length !== expected.length) continue;
    if (!r.moves.every((m, i) => (m.amount ? `${m.name} ${m.amount}` : m.name) === expected[i])) continue;
    const total = r.moves.reduce((s, m) => s + m.seconds, 0);
    if (!best || total < best.total) best = { date: r.date, seconds: r.moves.map((m) => m.seconds), totalSeconds: r.totalSeconds, total };
  }
  return best && { date: best.date, seconds: best.seconds, totalSeconds: best.totalSeconds };
}
