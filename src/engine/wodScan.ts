import type { WodFact } from '../data/athlete/types';
import { getMovementById } from '../data/movements';
import { addDaysIso } from './periodization';

/**
 * El informe de WOD del Escáner: cuánto entrenas cada tipo de WOD y en cuál bajas. Cada WOD se mide contra sí mismo (lo previsto, tu mejor
 * vez de ese mismo WOD, si lo escalaste o no lo terminaste, cómo se te hizo y cómo repartiste el ritmo), no contra otros atletas. Solo
 * informa: no cambia nada de lo que programa el coach. Puro.
 */

export type ScanPeriod = '4s' | '3m' | '1a';
export const SCAN_PERIODS: { id: ScanPeriod; label: string; days: number }[] = [
  { id: '4s', label: '4 semanas', days: 28 },
  { id: '3m', label: '3 meses', days: 91 },
  { id: '1a', label: '1 año', days: 365 },
];

export type ScanDimension = 'modality' | 'scheme' | 'duration' | 'reps' | 'load';
/** El periodo del Escáner en semanas, para las tarjetas que cuentan por semanas (zonas y ritmo). */
export const SCAN_WEEKS: Record<ScanPeriod, number> = { '4s': 4, '3m': 13, '1a': 52 };
/** Cómo se dice el periodo en una frase: «Últimos 3 meses». */
export const SCAN_PERIOD_SAYS: Record<ScanPeriod, string> = { '4s': 'Últimas 4 semanas', '3m': 'Últimos 3 meses', '1a': 'El último año' };

export const SCAN_DIMENSIONS: { id: ScanDimension; label: string }[] = [
  { id: 'modality', label: 'Modalidad' },
  { id: 'scheme', label: 'Esquema' },
  { id: 'duration', label: 'Duración' },
  { id: 'reps', label: 'Repeticiones' },
  { id: 'load', label: 'Carga' },
];

export interface ScanType {
  id: string;
  /** Como título de su detalle. */
  label: string;
  /** En la leyenda de la barra, donde hay poco sitio. */
  short: string;
  /** En una frase: «WODs largos», «Chippers». */
  name: string;
  note?: string;
}

/** Los tipos de cada clasificación, en su orden, para dibujar también los que aún no tienes. */
export const SCAN_TYPES: Record<ScanDimension, ScanType[]> = {
  modality: [
    { id: 'M', label: 'Cardio', short: 'Cardio', name: 'WODs de cardio' },
    { id: 'G', label: 'Gimnasia', short: 'Gimnasia', name: 'WODs de gimnasia' },
    { id: 'W', label: 'Peso', short: 'Peso', name: 'WODs de peso' },
    { id: 'MG', label: 'Cardio y gimnasia', short: 'Cardio+gim.', name: 'Cardio y gimnasia' },
    { id: 'MW', label: 'Cardio y peso', short: 'Cardio+peso', name: 'Cardio y peso' },
    { id: 'GW', label: 'Gimnasia y peso', short: 'Gim.+peso', name: 'Gimnasia y peso' },
    { id: 'MGW', label: 'Los tres juntos', short: 'Los tres', name: 'WODs con las tres modalidades' },
  ],
  scheme: [
    { id: '1', label: '1 movimiento', short: '1 mov.', name: 'WODs de un movimiento' },
    { id: '2', label: '2 movimientos', short: '2 mov.', name: 'Parejas de movimientos' },
    { id: '3', label: '3 movimientos', short: '3 mov.', name: 'Tripletes' },
    { id: 'chipper', label: 'Chipper', short: 'Chipper', name: 'Chippers' },
    { id: 'varios', label: '4 o más en rondas', short: '4+ en rondas', name: '4 o más movimientos en rondas' },
  ],
  duration: [
    { id: 'sprint', label: 'Sprint', short: "Sprint <5'", note: 'menos de 5 min', name: 'Sprints' },
    { id: 'corto', label: 'Corto', short: "Corto 5-10'", note: '5 a 10 min', name: 'WODs cortos' },
    { id: 'medio', label: 'Medio', short: "Medio 10-20'", note: '10 a 20 min', name: 'WODs medios' },
    { id: 'largo', label: 'Largo', short: "Largo 20'+", note: '20 min o más', name: 'WODs largos' },
  ],
  reps: [
    { id: 'bajas', label: 'Pocas', short: 'Pocas <60', note: 'menos de 60', name: 'WODs de pocas repeticiones' },
    { id: 'medias', label: 'Medias', short: 'Medias 60-150', note: '60 a 150', name: 'WODs de repeticiones medias' },
    { id: 'altas', label: 'Muchas', short: 'Muchas 150+', note: 'más de 150', name: 'WODs de muchas repeticiones' },
  ],
  load: [
    { id: 'sin', label: 'Sin peso', short: 'Sin peso', name: 'WODs sin peso' },
    { id: 'ligero', label: 'Ligero para ti', short: 'Ligero', note: 'barra por debajo del 50 %', name: 'WODs ligeros' },
    { id: 'pesado', label: 'Pesado para ti', short: 'Pesado', note: 'barra desde el 50 %', name: 'WODs pesados' },
  ],
};

export function typeOfFact(f: WodFact, dim: ScanDimension): string | null {
  if (dim === 'modality') return f.modality ?? null;
  if (dim === 'scheme') return f.scheme ?? null;
  if (dim === 'load') return f.load ?? null;
  if (dim === 'duration') {
    const m = f.minutes;
    return !m ? null : m < 5 ? 'sprint' : m < 10 ? 'corto' : m < 20 ? 'medio' : 'largo';
  }
  const r = f.reps;
  return !r ? null : r < 60 ? 'bajas' : r <= 150 ? 'medias' : 'altas';
}

/** Con menos WODs que se puedan juzgar no se da veredicto de un tipo. */
export const SCAN_MIN_JUDGED = 3;
/** Desde esta nota media (de -1 a 1) un tipo va bien; desde su opuesta, bajas. */
export const SCAN_THRESHOLD = 0.25;
/** El final desde este múltiplo del principio cuenta como hundirse. */
export const SCAN_FADE = 1.15;

export type ScanVerdict = 'bien' | 'objetivo' | 'bajas' | 'faltan';

interface Judged {
  fact: WodFact;
  /** Frente a tu mejor vez anterior de ese mismo WOD en Rx (>1 = mejor), si la hay. */
  vsBest: number | null;
  /** De -1 (mal) a 1 (bien); null si no hay con qué juzgarlo. */
  score: number | null;
}

const clamp = (v: number) => Math.max(-1, Math.min(1, v));

function vsBestOf(f: WodFact, all: WodFact[]): number | null {
  if (!f.key || !f.num || !f.scoreType || f.capped || f.scaled) return null;
  const earlier = all.filter((x) => x.key === f.key && x.date < f.date && x.scoreType === f.scoreType && x.num && !x.capped && !x.scaled).map((x) => x.num as number);
  if (earlier.length === 0) return null;
  const lower = f.scoreType === 'time';
  const best = lower ? Math.min(...earlier) : Math.max(...earlier);
  return lower ? best / f.num : f.num / best;
}

function judge(f: WodFact, all: WodFact[]): Judged {
  const vsBest = vsBestOf(f, all);
  const main = f.capped ? -1 : f.vsTarget !== undefined ? clamp((f.vsTarget - 1) / 0.1) : vsBest !== null ? clamp((vsBest - 1) / 0.08) : null;
  const extras: number[] = [];
  if (f.scaled) extras.push(-0.6);
  if (f.feel === 'duro') extras.push(-0.4);
  if (f.feel === 'facil') extras.push(0.4);
  if (f.feel === 'justo') extras.push(0);
  if (f.fade !== undefined) extras.push(f.fade >= SCAN_FADE ? -0.4 : 0);
  const score = main === null && extras.length === 0 ? null : clamp((main ?? 0) + extras.reduce((s, v) => s + v, 0));
  return { fact: f, vsBest, score };
}

/** La nota de un WOD, de -1 (mal) a 1 (bien), medido contra sí mismo; null si no hay con qué juzgarlo. */
export const judgeWod = (f: WodFact, all: WodFact[]): number | null => judge(f, all).score;

const mean = (xs: number[]) => xs.reduce((s, v) => s + v, 0) / xs.length;

function verdictOf(list: Judged[]): { verdict: ScanVerdict; judged: number; missing: number; score: number | null } {
  const scores = list.map((j) => j.score).filter((s): s is number => s !== null);
  if (scores.length < SCAN_MIN_JUDGED) return { verdict: 'faltan', judged: scores.length, missing: SCAN_MIN_JUDGED - scores.length, score: null };
  const score = mean(scores);
  return { verdict: score >= SCAN_THRESHOLD ? 'bien' : score <= -SCAN_THRESHOLD ? 'bajas' : 'objetivo', judged: scores.length, missing: 0, score };
}

interface Count {
  n: number;
  of: number;
}

interface Signals {
  /** Rendimiento medio frente a lo previsto (>1 mejor), y de cuántos WODs sale. */
  vsTarget: { ratio: number; of: number } | null;
  scaled: Count;
  /** Sin terminar, de los que iban por tiempo. */
  capped: Count;
  /** Te parecieron duros, de los que dijiste cómo fue. */
  hard: Count;
  /** Te hundiste al final, de los que tienen parciales. */
  faded: Count;
  /** Repetidos que no mejoraron tu marca. */
  noBetter: Count;
}

function signalsOf(list: Judged[]): Signals {
  const facts = list.map((j) => j.fact);
  const targets = facts.map((f) => f.vsTarget).filter((v): v is number => v !== undefined);
  const timed = facts.filter((f) => f.scoreType === 'time');
  const felt = facts.filter((f) => f.feel);
  const paced = facts.filter((f) => f.fade !== undefined);
  const repeats = list.filter((j) => j.vsBest !== null);
  return {
    vsTarget: targets.length > 0 ? { ratio: mean(targets), of: targets.length } : null,
    scaled: { n: facts.filter((f) => f.scaled).length, of: facts.length },
    capped: { n: timed.filter((f) => f.capped).length, of: timed.length },
    hard: { n: felt.filter((f) => f.feel === 'duro').length, of: felt.length },
    faded: { n: paced.filter((f) => (f.fade as number) >= SCAN_FADE).length, of: paced.length },
    noBetter: { n: repeats.filter((j) => (j.vsBest as number) < 0.99).length, of: repeats.length },
  };
}

export type ScanCause = 'hunde' | 'cap' | 'lento' | 'escala' | 'duro' | 'repite' | 'mezcla';

const share = (c: Count, min = 2) => (c.of >= min ? c.n / c.of : 0);

function causeOf(s: Signals): { cause: ScanCause; text: string } {
  if (share(s.faded) >= 0.5) return { cause: 'hunde', text: 'te hundes al final' };
  if (s.capped.n >= 2 || (s.capped.n >= 1 && share(s.capped) >= 0.34)) return { cause: 'cap', text: 'no llegas al final' };
  if (s.vsTarget && s.vsTarget.ratio <= 0.94) return { cause: 'lento', text: `vas un ${Math.round((1 - s.vsTarget.ratio) * 100)} % peor que lo previsto` };
  if (share(s.scaled) >= 0.5) return { cause: 'escala', text: 'sueles escalarlos' };
  if (share(s.hard) >= 0.5) return { cause: 'duro', text: 'se te hacen duros' };
  if (share(s.noBetter) >= 0.5) return { cause: 'repite', text: 'al repetirlos no mejoras' };
  return { cause: 'mezcla', text: 'es donde peor sales' };
}

export interface ScanRow {
  id: string;
  label: string;
  short: string;
  note?: string;
  count: number;
  /** Parte de los WODs del periodo que se pudieron clasificar así (0-100). */
  share: number;
  verdict: ScanVerdict;
  judged: number;
  /** Cuántos WODs con datos faltan para dar veredicto. */
  missing: number;
}

export interface ScanWeakness {
  dimension: ScanDimension;
  type: string;
  title: string;
}

/** La frase de cada clasificación: dónde flojeas o, si en ninguna, dónde vas bien. Null si ninguna destaca. */
export function scanReading(rows: ScanRow[]): { tone: 'bad' | 'good'; text: string } | null {
  const worst = rows.filter((r) => r.verdict === 'bajas').sort((a, b) => b.count - a.count)[0];
  if (worst) return { tone: 'bad', text: `Flojeas: ${worst.short}` };
  const best = rows.filter((r) => r.verdict === 'bien').sort((a, b) => b.count - a.count)[0];
  return best ? { tone: 'good', text: `Bien: ${best.short}` } : null;
}

/** Un movimiento en el que escalas el peso. */
export interface RxWeight {
  id: string;
  name: string;
  times: number;
  /** Los kilos de la última vez que lo escalaste, y los del Rx si se saben. */
  usedKg: number | null;
  rxKg: number | null;
  /** Lo que te faltaba para el Rx la primera vez del periodo que lo escalaste (si lo has escalado más de una). */
  gapBefore: number | null;
  /** La última vez que salió no escalaste su peso. */
  lastAsWritten: boolean;
}

/** Un movimiento que cambias por otro. */
export interface RxMove {
  id: string;
  name: string;
  times: number;
  /** De las veces que salió (con el escalado dicho), cuántas lo hiciste como estaba escrito. */
  asWritten: number;
  appearances: number;
  /** Las últimas veces, de la más antigua a la más reciente: true = como estaba escrito. */
  recent: boolean[];
  /** Por cuál sueles cambiarlo. */
  substitute: string | null;
}

export interface RxReport {
  total: number;
  rx: number;
  pct: number;
  /** Puntos de Rx más (o menos) que en el periodo anterior, si en él hubo WODs bastantes. */
  delta: number | null;
  /** Cuántos WODs de cada clase: solo peso, solo movimiento, las dos cosas o escalados sin decir qué. */
  split: { weight: number; movement: number; both: number; unknown: number };
  weights: RxWeight[];
  moves: RxMove[];
  /** Por tiempo que no terminaste, de los que iban por tiempo. */
  unfinished: Count;
}

/** Cuántos movimientos de cada clase se enseñan. */
export const RX_MOVEMENTS = 4;
const RX_RECENT = 6;

const kgGap = (s: { loadKg?: number; rxKg?: number }) => (s.loadKg && s.rxKg ? Math.max(0, Math.round((s.rxKg - s.loadKg) * 10) / 10) : null);

function rxReport(list: WodFact[], before: WodFact[]): RxReport {
  const chronological = [...list].sort((a, b) => a.date.localeCompare(b.date) || a.part - b.part);
  const rx = list.filter((f) => !f.scaled).length;
  const kinds = (f: WodFact) => new Set((f.scales ?? []).map((s) => s.kind));
  const scaled = list.filter((f) => f.scaled).map(kinds);
  const pctOf = (facts: WodFact[]) => Math.round((100 * facts.filter((f) => !f.scaled).length) / facts.length);

  const idsOfKind = (kind: 'peso' | 'movimiento') => [...new Set(list.flatMap((f) => (f.scales ?? []).filter((s) => s.kind === kind).map((s) => s.movementId)))];
  const entryOf = (f: WodFact, id: string, kind: 'peso' | 'movimiento') => f.scales?.find((s) => s.movementId === id && s.kind === kind);
  // Las veces que salió un movimiento y se sabe cómo lo hiciste: un WOD escalado sin decir qué no cuenta.
  const seen = (id: string) => chronological.filter((f) => (f.movementIds.includes(id) || f.scales?.some((s) => s.movementId === id)) && (!f.scaled || (f.scales?.length ?? 0) > 0));

  const weights = idsOfKind('peso')
    .map((id): RxWeight => {
      const times = chronological.map((f) => entryOf(f, id, 'peso')).filter((s) => s !== undefined);
      const last = times[times.length - 1];
      const measured = times.filter((s) => kgGap(s) !== null);
      const latest = measured[measured.length - 1];
      const all = seen(id);
      return {
        id,
        name: nameOf(id),
        times: times.length,
        usedKg: latest?.loadKg ?? last.loadKg ?? null,
        rxKg: latest?.rxKg ?? last.rxKg ?? null,
        gapBefore: measured.length > 1 ? kgGap(measured[0]) : null,
        lastAsWritten: !entryOf(all[all.length - 1], id, 'peso') && !entryOf(all[all.length - 1], id, 'movimiento'),
      };
    })
    .sort((a, b) => b.times - a.times || a.name.localeCompare(b.name))
    .slice(0, RX_MOVEMENTS);

  const moves = idsOfKind('movimiento')
    .map((id): RxMove => {
      const all = seen(id);
      const asWritten = all.map((f) => !entryOf(f, id, 'movimiento'));
      const subs = new Map<string, number>();
      for (const f of all) {
        const sub = entryOf(f, id, 'movimiento')?.substituteId;
        if (sub && sub !== id) subs.set(sub, (subs.get(sub) ?? 0) + 1);
      }
      const substitute = [...subs.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
      return {
        id,
        name: nameOf(id),
        times: asWritten.filter((ok) => !ok).length,
        asWritten: asWritten.filter(Boolean).length,
        appearances: all.length,
        recent: asWritten.slice(-RX_RECENT),
        substitute: substitute ? nameOf(substitute) : null,
      };
    })
    .sort((a, b) => b.times - a.times || a.name.localeCompare(b.name))
    .slice(0, RX_MOVEMENTS);

  const timed = list.filter((f) => f.scoreType === 'time');
  return {
    total: list.length,
    rx,
    pct: list.length > 0 ? pctOf(list) : 0,
    delta: list.length > 0 && before.length >= SCAN_MIN_JUDGED ? pctOf(list) - pctOf(before) : null,
    split: {
      weight: scaled.filter((k) => k.has('peso') && !k.has('movimiento')).length,
      movement: scaled.filter((k) => k.has('movimiento') && !k.has('peso')).length,
      both: scaled.filter((k) => k.has('peso') && k.has('movimiento')).length,
      unknown: scaled.filter((k) => k.size === 0).length,
    },
    weights,
    moves,
    unfinished: { n: timed.filter((f) => f.capped).length, of: timed.length },
  };
}

export interface WodScan {
  rx: RxReport;
  total: number;
  reference: number;
  repeated: number;
  records: number;
  /** El primer WOD del que se tiene ficha. */
  since: string | null;
  judged: number;
  rows: Record<ScanDimension, ScanRow[]>;
  /** Cuántos WODs del periodo no se pudieron clasificar en cada dimensión. */
  unknown: Record<ScanDimension, number>;
  weakest: ScanWeakness | null;
}

function judgedInPeriod(facts: WodFact[], todayIso: string, period: ScanPeriod): Judged[] {
  const days = SCAN_PERIODS.find((p) => p.id === period)!.days;
  const from = addDaysIso(todayIso, -days);
  return facts.filter((f) => f.date > from && f.date <= todayIso).map((f) => judge(f, facts));
}

export function buildWodScan(facts: WodFact[], todayIso: string, period: ScanPeriod): WodScan {
  const list = judgedInPeriod(facts, todayIso, period);
  const rows = {} as WodScan['rows'];
  const unknown = {} as WodScan['unknown'];
  let worst: (ScanWeakness & { score: number; count: number }) | null = null;
  for (const { id: dim } of SCAN_DIMENSIONS) {
    unknown[dim] = list.filter((j) => typeOfFact(j.fact, dim) === null).length;
    rows[dim] = [];
    for (const type of SCAN_TYPES[dim]) {
      const mine = list.filter((j) => typeOfFact(j.fact, dim) === type.id);
      if (mine.length === 0) continue;
      const v = verdictOf(mine);
      rows[dim].push({ id: type.id, label: type.label, short: type.short, ...(type.note ? { note: type.note } : {}), count: mine.length, share: Math.round((100 * mine.length) / (list.length - unknown[dim])), verdict: v.verdict, judged: v.judged, missing: v.missing });
      // Un tipo que agrupa todos tus WODs no dice dónde flojeas.
      if (v.verdict !== 'bajas' || mine.length === list.length) continue;
      const score = v.score as number;
      if (!worst || score < worst.score || (score === worst.score && mine.length > worst.count)) {
        worst = { dimension: dim, type: type.id, title: `${type.name}: ${causeOf(signalsOf(mine)).text}`, score, count: mine.length };
      }
    }
  }
  const days = SCAN_PERIODS.find((p) => p.id === period)!.days;
  const from = addDaysIso(todayIso, -days);
  const previousFrom = addDaysIso(todayIso, -2 * days);
  return {
    rx: rxReport(list.map((j) => j.fact), facts.filter((f) => f.date > previousFrom && f.date <= from)),
    total: list.length,
    reference: list.filter((j) => j.fact.reference).length,
    repeated: list.filter((j) => j.fact.key && facts.some((x) => x.key === j.fact.key && x.date < j.fact.date)).length,
    records: list.filter((j) => j.vsBest !== null && j.vsBest > 1.001).length,
    since: facts.length > 0 ? facts.reduce((min, f) => (f.date < min ? f.date : min), facts[0].date) : null,
    judged: list.filter((j) => j.score !== null).length,
    rows,
    unknown,
    weakest: worst ? { dimension: worst.dimension, type: worst.type, title: worst.title } : null,
  };
}

export interface ScanRecent {
  date: string;
  value: string | null;
  tag: 'Rx' | 'escalado' | 'sin terminar';
  movements: string;
}

export interface ScanDetail {
  label: string;
  count: number;
  verdict: ScanVerdict;
  missing: number;
  signals: Signals;
  /** Velocidad media en cada cuarto del WOD (1 = tu parte más rápida), de los WODs con parciales. */
  quarters: { speed: number[]; of: number } | null;
  /** Lo que más te frena: el movimiento que más cede en los parciales o el que más escalas. */
  brake: { name: string; why: 'cede' | 'escala'; n: number; of: number } | null;
  advice: string | null;
  recent: ScanRecent[];
}

const nameOf = (id: string) => getMovementById(id)?.name ?? id;
const scaledIdsOf = (f: WodFact) => [...new Set((f.scales ?? []).map((s) => s.movementId))];

function brakeOf(facts: WodFact[]): ScanDetail['brake'] {
  const top = (names: string[]) => {
    const counts = new Map<string, number>();
    for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  };
  const weak = top(facts.map((f) => f.weak).filter((w): w is string => Boolean(w)));
  if (weak && weak[1] >= 2) return { name: weak[0], why: 'cede', n: weak[1], of: facts.filter((f) => f.fade !== undefined).length };
  const scaled = top(facts.flatMap(scaledIdsOf));
  if (scaled && scaled[1] >= 2) return { name: nameOf(scaled[0]), why: 'escala', n: scaled[1], of: facts.filter((f) => f.movementIds.includes(scaled[0])).length };
  return null;
}

const ADVICE: Record<ScanCause, string> = {
  hunde: 'Sal más tranquilo en las primeras rondas y guarda ritmo para el final.',
  cap: 'Baja carga o repeticiones hasta terminar dentro del tiempo, y súbelas cuando lo consigas.',
  lento: 'Decide un ritmo por ronda antes de empezar y vigílalo en el reloj.',
  escala: 'Practica aparte lo que escalas, en series cortas y descansado.',
  duro: 'Parte las series antes de llegar al fallo, desde la primera ronda.',
  repite: 'Antes de repetir uno, mira dónde perdiste tiempo y cambia solo eso.',
  mezcla: 'Elige uno de estos a la semana y apunta el resultado para ver qué cambia.',
};

export function wodScanDetail(facts: WodFact[], todayIso: string, period: ScanPeriod, dimension: ScanDimension, type: string): ScanDetail | null {
  const info = SCAN_TYPES[dimension].find((t) => t.id === type);
  const mine = judgedInPeriod(facts, todayIso, period).filter((j) => typeOfFact(j.fact, dimension) === type);
  if (!info || mine.length === 0) return null;
  const v = verdictOf(mine);
  const signals = signalsOf(mine);
  const own = mine.map((j) => j.fact);
  const paced = own.filter((f) => f.quarters);
  const brake = brakeOf(own);
  const sinks = share(signals.faded) >= 0.5;
  let advice: string | null = null;
  if (v.verdict === 'bajas') {
    const { cause } = causeOf(signals);
    advice = ADVICE[cause] + (brake ? ` Y trabaja ${brake.name} por separado.` : '');
  } else if (v.verdict === 'bien') advice = sinks ? `Aquí vas bien, aunque acabas mucho más lento. ${ADVICE.hunde}` : 'Aquí vas bien: mantén uno de estos de vez en cuando.';
  else if (v.verdict === 'objetivo' && sinks) advice = ADVICE.hunde;
  return {
    label: info.label,
    count: mine.length,
    verdict: v.verdict,
    missing: v.missing,
    signals,
    quarters: paced.length > 0 ? { speed: [0, 1, 2, 3].map((q) => Math.round(mean(paced.map((f) => f.quarters![q])) * 100) / 100), of: paced.length } : null,
    brake,
    advice,
    recent: [...own]
      .sort((a, b) => b.date.localeCompare(a.date) || a.part - b.part)
      .slice(0, 5)
      .map((f) => ({ date: f.date, value: f.value ?? null, tag: f.capped ? 'sin terminar' : f.scaled ? 'escalado' : 'Rx', movements: [...new Set(f.movementIds.map(nameOf))].slice(0, 3).join(', ') })),
  };
}
