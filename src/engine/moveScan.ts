import type { WodFact, WodScalingEntry } from '../data/athlete/types';
import { getMovementById } from '../data/movements';
import { addDaysIso, isoDiffDays } from './periodization';
import { getWodDomain, type WodDomain } from './wodDomains';
import { judgeWod, SCAN_PERIODS, SCAN_THRESHOLD, type ScanPeriod } from './wodScan';

/**
 * El informe de movimientos del Escáner: qué movimiento te frena en los WOD. Mira cuánto lo escalas (peso o cambiándolo), si es lo que más cede
 * en los parciales y si los WOD donde sale te van peor que el resto (eso último es una coincidencia, no una causa). Solo informa: no cambia nada
 * de lo que programa el coach. Puro.
 */

/** Con menos veces que se sepa cómo lo hiciste no se opina de un movimiento. */
export const MOVE_MIN_KNOWN = 3;
/** Desde esta parte de las veces escalado, frena; desde la menor, a vigilar. */
export const MOVE_BRAKE_SHARE = 0.4;
export const MOVE_WATCH_SHARE = 0.2;
/** Cuántos días sin aparecer para decir que hace tiempo que no lo tocas, y cuántas veces tiene que haber salido antes. */
export const MOVE_STALE_DAYS = 28;
const MOVE_STALE_SEEN = 2;
/** Cuántos movimientos se nombran en cada barra; el resto va junto. */
export const MOVE_BAR_ITEMS = 5;
const RECENT_MARKS = 6;

export type MoveVerdict = 'frena' | 'vigilar' | 'bien' | 'faltan';

export const MOVE_DOMAINS: { id: WodDomain; label: string }[] = [
  { id: 'gymnastics', label: 'Gimnasia y peso corporal' },
  { id: 'weighted', label: 'Con peso' },
  { id: 'monostructural', label: 'Cardio' },
];

interface Count {
  n: number;
  of: number;
}

export interface MoveRow {
  id: string;
  name: string;
  domain: WodDomain;
  /** Veces que salió en un WOD del periodo. */
  times: number;
  verdict: MoveVerdict;
  /** Veces con el escalado dicho que faltan para opinar. */
  missing: number;
  /** El porqué en pocas palabras. */
  reason: string;
  /** De las veces en que se sabe cómo lo hiciste: escalado (de las cuales bajando peso y cambiándolo). */
  scaled: Count;
  weight: number;
  swapped: number;
  /** Veces que fue lo que más cedió, de los WOD con parciales donde salió. */
  weak: Count;
  /** WOD donde salió y fueron flojos, de los que se pueden juzgar. */
  bad: Count;
  /** Los WOD donde sale te van claramente peor que el resto. */
  badLinked: boolean;
  /** Para ordenar lo que más frena. */
  weightOfBrake: number;
  /** Las últimas veces en que se sabe cómo lo hiciste, de la más antigua a la más reciente: true = como estaba escrito. */
  marks: boolean[];
  /** Tus kilos la última vez que bajaste su peso y los del Rx; null si nunca lo escalaste con kilos. */
  load: { usedKg: number; rxKg: number | null } | null;
}

export interface MoveBar {
  domain: WodDomain;
  label: string;
  items: (MoveRow & { share: number })[];
  /** Los demás movimientos de ese grupo, juntos. */
  others: { count: number; times: number; share: number } | null;
}

export interface MoveScan {
  wods: number;
  movements: number;
  brakes: number;
  watch: number;
  since: string | null;
  top: MoveRow | null;
  bars: MoveBar[];
  /** Lo que frena y lo que hay que vigilar, de más a menos. */
  attention: MoveRow[];
  /** Los que hace tiempo que no salen. */
  stale: { id: string; name: string; days: number }[];
}

export interface MoveRecent {
  date: string;
  value: string | null;
  tag: string;
  tone: 'ok' | 'warn' | 'none';
}

export interface MoveDetail extends MoveRow {
  /** Lo mismo, con lo que usabas la primera vez del periodo. */
  load: { usedKg: number; rxKg: number | null; firstKg: number | null } | null;
  substitute: string | null;
  advice: string | null;
  recent: MoveRecent[];
}

const nameOf = (id: string) => getMovementById(id)?.name ?? id;

const appears = (f: WodFact, id: string) => f.movementIds.includes(id) || Boolean(f.scales?.some((s) => s.movementId === id));
/** Un WOD escalado sin decir qué no dice nada de cada movimiento. */
const isKnown = (f: WodFact) => !f.scaled || (f.scales?.length ?? 0) > 0;
const scalesOf = (f: WodFact, id: string): Omit<WodScalingEntry, 'part'>[] => (f.scales ?? []).filter((s) => s.movementId === id);

const chronological = (list: WodFact[]) => [...list].sort((a, b) => a.date.localeCompare(b.date) || a.part - b.part);

function inPeriod(facts: WodFact[], todayIso: string, period: ScanPeriod): WodFact[] {
  const from = addDaysIso(todayIso, -SCAN_PERIODS.find((p) => p.id === period)!.days);
  return chronological(facts.filter((f) => f.date > from && f.date <= todayIso));
}

interface Judgement {
  scores: Map<WodFact, number | null>;
  /** Parte de los WOD juzgables del periodo que fueron flojos. */
  badShare: number;
}

function judgePeriod(list: WodFact[], all: WodFact[]): Judgement {
  const scores = new Map(list.map((f) => [f, judgeWod(f, all)] as const));
  const judged = [...scores.values()].filter((s): s is number => s !== null);
  return { scores, badShare: judged.length > 0 ? judged.filter((s) => s <= -SCAN_THRESHOLD).length / judged.length : 0 };
}

function rowOf(id: string, list: WodFact[], j: Judgement): MoveRow {
  const mine = list.filter((f) => appears(f, id));
  const known = mine.filter(isKnown);
  const scaledFacts = known.filter((f) => scalesOf(f, id).length > 0);
  const weight = scaledFacts.filter((f) => scalesOf(f, id).some((s) => s.kind === 'peso')).length;
  const swapped = scaledFacts.filter((f) => scalesOf(f, id).some((s) => s.kind === 'movimiento')).length;
  const name = nameOf(id);
  const paced = mine.filter((f) => f.fade !== undefined);
  const weak = paced.filter((f) => f.weak === name).length;
  const judged = mine.map((f) => j.scores.get(f)).filter((s): s is number => s !== null && s !== undefined);
  const bad = judged.filter((s) => s <= -SCAN_THRESHOLD).length;

  const scaledShare = known.length > 0 ? scaledFacts.length / known.length : 0;
  const badLinked = judged.length >= MOVE_MIN_KNOWN && bad / judged.length >= 0.5 && bad / judged.length >= j.badShare + 0.2;
  const scaledBrake = known.length >= MOVE_MIN_KNOWN && scaledFacts.length >= 2 && scaledShare >= MOVE_BRAKE_SHARE;
  const weakBrake = weak >= 2;

  let verdict: MoveVerdict;
  if (scaledBrake || weakBrake) verdict = 'frena';
  else if (known.length < MOVE_MIN_KNOWN) verdict = 'faltan';
  else if ((scaledFacts.length > 0 && scaledShare >= MOVE_WATCH_SHARE) || badLinked) verdict = 'vigilar';
  else verdict = 'bien';

  const of = `en ${scaledFacts.length} de ${known.length}`;
  const how = swapped === 0 ? `bajas el peso ${of}` : weight === 0 ? `lo cambias ${of}` : `lo escalas ${of}`;
  const cedes = `es lo que más cede en ${weak} de ${paced.length} con parciales`;
  const missing = Math.max(0, MOVE_MIN_KNOWN - known.length);
  const reason =
    verdict === 'faltan'
      ? `${missing === 1 ? 'falta 1 vez' : `faltan ${missing} veces`} para opinar`
      : scaledBrake
        ? how
        : weakBrake
          ? cedes
          : verdict === 'vigilar'
            ? scaledFacts.length > 0 && scaledShare >= MOVE_WATCH_SHARE
              ? how
              : `los WOD donde sale te van peor (${bad} de ${judged.length})`
            : scaledFacts.length === 0
              ? 'sale como está escrito'
              : `casi siempre como está escrito (${known.length - scaledFacts.length} de ${known.length})`;

  const lastWeight = mine.flatMap((f) => scalesOf(f, id).filter((x) => x.kind === 'peso' && x.loadKg)).pop();

  return {
    id,
    name,
    domain: getWodDomain(id),
    times: mine.length,
    verdict,
    missing,
    reason,
    scaled: { n: scaledFacts.length, of: known.length },
    weight,
    swapped,
    weak: { n: weak, of: paced.length },
    bad: { n: bad, of: judged.length },
    badLinked,
    marks: known.slice(-RECENT_MARKS).map((f) => scalesOf(f, id).length === 0),
    load: lastWeight ? { usedKg: lastWeight.loadKg!, rxKg: lastWeight.rxKg ?? null } : null,
    weightOfBrake: (verdict === 'frena' ? 10 : 0) + Math.max(scaledShare, paced.length > 0 ? weak / paced.length : 0) * 5 + (badLinked ? 1 : 0) + Math.min(mine.length, 20) / 20,
  };
}

const idsOf = (list: WodFact[]) => [...new Set(list.flatMap((f) => [...f.movementIds, ...(f.scales ?? []).map((s) => s.movementId)]))].filter((id) => getMovementById(id));

export function buildMoveScan(facts: WodFact[], todayIso: string, period: ScanPeriod): MoveScan {
  const list = inPeriod(facts, todayIso, period);
  const j = judgePeriod(list, facts);
  const rows = idsOf(list)
    .map((id) => rowOf(id, list, j))
    .sort((a, b) => b.times - a.times || a.name.localeCompare(b.name));
  const attention = rows.filter((r) => r.verdict === 'frena' || r.verdict === 'vigilar').sort((a, b) => b.weightOfBrake - a.weightOfBrake || a.name.localeCompare(b.name));

  const bars: MoveBar[] = [];
  for (const { id: domain, label } of MOVE_DOMAINS) {
    const mine = rows.filter((r) => r.domain === domain);
    if (mine.length === 0) continue;
    const total = mine.reduce((s, r) => s + r.times, 0);
    // Con muchos movimientos se nombran los primeros, pero lo que frena no se esconde en «otros».
    const named = [...mine].sort((a, b) => Number(b.verdict === 'frena') - Number(a.verdict === 'frena') || b.times - a.times || a.name.localeCompare(b.name)).slice(0, mine.length === MOVE_BAR_ITEMS + 1 ? mine.length : MOVE_BAR_ITEMS);
    const shown = mine.filter((r) => named.includes(r));
    const rest = mine.filter((r) => !named.includes(r));
    const restTimes = rest.reduce((s, r) => s + r.times, 0);
    bars.push({
      domain,
      label,
      items: shown.map((r) => ({ ...r, share: Math.round((100 * r.times) / total) })),
      others: rest.length > 0 ? { count: rest.length, times: restTimes, share: Math.round((100 * restTimes) / total) } : null,
    });
  }

  const past = chronological(facts.filter((f) => f.date <= todayIso));
  const stale = idsOf(past)
    .map((id) => {
      const mine = past.filter((f) => appears(f, id));
      return { id, name: nameOf(id), seen: mine.length, days: isoDiffDays(mine[mine.length - 1].date, todayIso) };
    })
    .filter((m) => m.seen >= MOVE_STALE_SEEN && m.days > MOVE_STALE_DAYS)
    .sort((a, b) => b.seen - a.seen || b.days - a.days)
    .slice(0, 6)
    .map(({ id, name, days }) => ({ id, name, days }));

  return {
    wods: list.length,
    movements: rows.length,
    brakes: rows.filter((r) => r.verdict === 'frena').length,
    watch: rows.filter((r) => r.verdict === 'vigilar').length,
    since: facts.length > 0 ? facts.reduce((min, f) => (f.date < min ? f.date : min), facts[0].date) : null,
    top: attention[0]?.verdict === 'frena' ? attention[0] : null,
    bars,
    attention,
    stale,
  };
}

const kgText = (n: number) => `${String(Math.round(n * 10) / 10).replace('.', ',')} kg`;

function adviceFor(row: MoveRow, load: MoveDetail['load'], substitute: string | null): string | null {
  if (row.verdict === 'faltan') return null;
  if (row.verdict === 'bien') return 'Aquí vas bien: no cambiaría nada.';
  const scaledMatters = row.scaled.of > 0 && row.scaled.n / row.scaled.of >= MOVE_WATCH_SHARE;
  if (scaledMatters && row.swapped >= row.weight) return `Practícalo aparte y descansado, en series cortas${substitute ? `, hasta cambiar menos veces a ${substitute.toLowerCase()}` : ''}.`;
  if (scaledMatters) {
    if (load && load.rxKg && load.usedKg < load.rxKg) return `Acércate al Rx por pasos: la próxima prueba con ${kgText(Math.min(load.rxKg, load.usedKg + 2.5))} y partiendo las series.`;
    return 'Acércate al peso escrito por pasos, partiendo las series.';
  }
  if (row.weak.n >= 2) return 'Parte sus series desde la primera ronda: es donde se te va el tiempo.';
  return 'Fíjate en los próximos WOD donde salga: puede ser este movimiento o lo que lo acompaña.';
}

export function moveScanDetail(facts: WodFact[], todayIso: string, period: ScanPeriod, id: string): MoveDetail | null {
  const list = inPeriod(facts, todayIso, period);
  const mine = list.filter((f) => appears(f, id));
  if (mine.length === 0) return null;
  const row = rowOf(id, list, judgePeriod(list, facts));

  const weights = mine.flatMap((f) => scalesOf(f, id).filter((s) => s.kind === 'peso' && s.loadKg));
  const last = weights[weights.length - 1];
  const load: MoveDetail['load'] = last ? { usedKg: last.loadKg!, rxKg: last.rxKg ?? null, firstKg: weights.length > 1 ? weights[0].loadKg! : null } : null;

  const subs = new Map<string, number>();
  for (const f of mine) for (const s of scalesOf(f, id)) if (s.kind === 'movimiento' && s.substituteId && s.substituteId !== id) subs.set(s.substituteId, (subs.get(s.substituteId) ?? 0) + 1);
  const subId = [...subs.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const substitute = subId ? nameOf(subId) : null;

  const recent = [...mine]
    .reverse()
    .slice(0, 5)
    .map((f): MoveRecent => {
      const scale = scalesOf(f, id)[0];
      const tag = !isKnown(f)
        ? 'escalado sin decir qué'
        : scale
          ? scale.kind === 'peso'
            ? scale.loadKg
              ? `con ${kgText(scale.loadKg)}`
              : 'menos peso'
            : scale.substituteId === id
              ? 'menos repeticiones'
              : scale.substituteId
              ? `por ${nameOf(scale.substituteId).toLowerCase()}`
              : 'cambiado'
          : f.capped
            ? 'sin terminar'
            : 'como escrito';
      return { date: f.date, value: f.value ?? null, tag, tone: !isKnown(f) ? 'none' : scale || f.capped ? 'warn' : 'ok' };
    });

  return {
    ...row,
    load,
    substitute,
    advice: adviceFor(row, load, substitute),
    recent,
  };
}
