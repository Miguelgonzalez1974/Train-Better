import type { AthleteProfile, PersonalRecords, SessionBlockResult, SessionHistoryEntry, WodFact, WodSplitsRecord } from '../data/athlete/types';
import { getMovementById } from '../data/movements';
import { blocksOfEntry, partMovementIds, resultValue, scalingOfPart } from './levelCategories';
import { topBarIntensity, wodMinutesOf, HEAVY_FROM_1RM } from './wodCategory';
import { getCatalogWod } from './wodCatalog';
import { getWodDomain } from './wodDomains';
import { historyWodKey, parseTimeSeconds, roundsOfFormat, wodKeyOfBlocks } from './wodGhost';
import { PACING_MIN_ROUNDS, PACING_WEAK_SECONDS } from './wodPacingReport';
import { catalogStructure } from './wodProfile';
import { parseWodResultValue } from './wodTargets';
import { isMeaningfulWodResult } from './wodScoring';

/**
 * La ficha de cada WOD hecho, para el informe del Escáner: de qué tipo era (modalidad, esquema, duración, repeticiones, carga) y cómo fue
 * (resultado, frente a lo previsto, escalado, sin terminar, ritmo). Sale de una entrada del historial. Como el historial solo guarda las
 * últimas 30 sesiones, las fichas se archivan aparte (`profile.wodArchive`) para que el informe pueda mirar meses atrás. Puro.
 */

/** Cuántas fichas se archivan: un año de entrenos con holgura. */
export const WOD_ARCHIVE_LIMIT = 400;

export const wodFactKey = (f: { date: string; part: 1 | 2 }) => `${f.date}|${f.part}`;

const LADDER = /^\s*\d+(?:\s*-\s*\d+){2,}\s*$/;

/** Los bloques de una parte: en un día normal, todos los de WOD; en un doble WOD, los de esa parte. */
function partBlocks(entry: SessionHistoryEntry, part: 1 | 2): SessionBlockResult[] {
  return (blocksOfEntry(entry, part) ?? []).filter((b) => b.block === 'wod' && (b.wodPart ?? 1) === part);
}

function catalogIdOf(blocks: SessionBlockResult[]): string | null {
  const cat = blocks.find((b) => b.wodCatalogId)?.wodCatalogId;
  if (cat) return cat;
  const bench = blocks.find((b) => b.movementId.startsWith('benchmark:'));
  if (bench) return `bm:${bench.movementId.slice('benchmark:'.length)}`;
  const lib = blocks.find((b) => b.wodLibraryId)?.wodLibraryId;
  return lib ? `lib:${lib}` : null;
}

function modalityOf(ids: string[]): string | undefined {
  const domains = new Set(ids.map((id) => getWodDomain(id)));
  const code = `${domains.has('monostructural') ? 'M' : ''}${domains.has('gymnastics') ? 'G' : ''}${domains.has('weighted') ? 'W' : ''}`;
  return code || undefined;
}

function schemeOf(ids: string[], blocks: SessionBlockResult[], entry: SessionHistoryEntry, catalogId: string | null): WodFact['scheme'] {
  if (ids.length === 0) return undefined;
  if (ids.length === 1) return '1';
  if (ids.length === 2) return '2';
  if (ids.length === 3) return '3';
  const kind = blocks.find((b) => b.wodKind)?.wodKind ?? entry.wodFormatKind ?? '';
  if (/chipper/i.test(kind)) return 'chipper';
  if (catalogId) {
    const catalog = getCatalogWod(catalogId);
    if (catalog?.format === 'chipper') return 'chipper';
    if (catalog && catalog.format !== 'forTime') return 'varios';
    const s = catalogStructure(catalogId);
    if (!s || s.coverage !== 'full') return undefined;
    // Una sola pasada: el trabajo expandido apenas repite movimientos.
    return s.work.length <= ids.length * 1.25 ? 'chipper' : 'varios';
  }
  if (blocks.length === 0) return undefined;
  const format = blocks.find((b) => b.format)?.format ?? '';
  if (/amrap|emom|interval|cada/i.test(format)) return 'varios';
  return roundsOfFormat(format) === 1 ? 'chipper' : 'varios';
}

/** Las repeticiones totales del WOD (sin contar metros, calorías ni segundos), cuando se pueden saber. */
function repsOf(blocks: SessionBlockResult[], catalogId: string | null, rounds: number | null): number | undefined {
  if (catalogId) {
    const s = catalogStructure(catalogId);
    if (!s || s.coverage !== 'full') return undefined;
    const pass = s.work.reduce((sum, l) => sum + (l.unit === 'reps' ? l.amount : 0), 0);
    const open = s.kind === 'amrap' || s.kind === 'interval' || s.kind === 'maxReps';
    const total = open ? (rounds === null ? 0 : pass * rounds) : pass;
    return total > 0 ? Math.round(total) : undefined;
  }
  if (blocks.length === 0) return undefined;
  const format = blocks.find((b) => b.format)?.format ?? '';
  const amrap = /amrap/i.test(format);
  if (amrap && rounds === null) return undefined;
  const times = amrap ? (rounds as number) : roundsOfFormat(format);
  let total = 0;
  for (const b of blocks) {
    const token = (b.reps ?? '').trim();
    if (!token) continue;
    if (LADDER.test(token)) total += token.split('-').reduce((s, n) => s + Number(n), 0);
    else {
      const m = token.match(/^(\d+)(?:\s*-\s*(\d+))?$/);
      if (m) total += (m[2] ? (Number(m[1]) + Number(m[2])) / 2 : Number(m[1])) * times;
    }
  }
  return total > 0 ? Math.round(total) : undefined;
}

function loadOf(ids: string[], blocks: SessionBlockResult[], prs: Partial<PersonalRecords>): WodFact['load'] {
  if (ids.length === 0) return undefined;
  if (!ids.some((id) => getWodDomain(id) === 'weighted')) return 'sin';
  const top = topBarIntensity(ids, blocks, prs);
  if (top.intensity !== null) return top.intensity >= HEAVY_FROM_1RM ? 'pesado' : 'ligero';
  return top.barWithoutPr ? undefined : 'ligero';
}

const mean = (xs: number[]) => xs.reduce((s, v) => s + v, 0) / xs.length;

/** Lo que dicen los parciales: cuánto se alarga el final, la velocidad por cuartos y el movimiento que más cede. */
function pacingOf(record: WodSplitsRecord | undefined): Pick<WodFact, 'fade' | 'quarters' | 'weak'> {
  if (!record || record.segments.length === 0) return {};
  const cycle = record.mode === 'movimiento' && !record.amrap ? Math.max(1, record.labels.length) : 1;
  const count = Math.floor(record.segments.length / cycle);
  if (count < PACING_MIN_ROUNDS) return {};
  // En una escalera cada ronda lleva otras repeticiones: sus tiempos no se pueden comparar.
  const ladder = record.plan?.repsByRound;
  if (ladder && new Set(ladder).size > 1) return {};
  const rounds = Array.from({ length: count }, (_, i) => record.segments.slice(i * cycle, (i + 1) * cycle).reduce((s, v) => s + v, 0));
  if (!rounds.every((v) => v > 0)) return {};
  const quarter = (q: number) => mean(rounds.slice(Math.floor((q * count) / 4), Math.floor(((q + 1) * count) / 4)));
  const times = [0, 1, 2, 3].map(quarter);
  const fastest = Math.min(...times);
  let weak: string | undefined;
  if (cycle >= 2) {
    const slower = record.labels.map((_, j) => {
      const at = (i: number) => record.segments[i * cycle + j];
      return mean([at(count - 2), at(count - 1)]) - mean([at(0), at(1)]);
    });
    const worst = Math.max(...slower);
    if (worst >= PACING_WEAK_SECONDS) weak = record.labels[slower.indexOf(worst)];
  }
  return {
    fade: Math.round((mean(rounds.slice(-2)) / mean(rounds.slice(0, 2))) * 100) / 100,
    quarters: times.map((t) => Math.round((fastest / t) * 100) / 100),
    ...(weak ? { weak } : {}),
  };
}

/** La ficha de una parte del WOD de una entrada, o null si ese día no hay WOD que mirar (no se hizo, era recuperación o lo escribiste a mano). */
function factOfPart(entry: SessionHistoryEntry, part: 1 | 2, prs: Partial<PersonalRecords>): WodFact | null {
  if (entry.freeWod) return null;
  if ((entry.skipped ?? []).some((s) => s.block === 'wod' && (s.part ?? 1) === part)) return null;
  const blocks = partBlocks(entry, part);
  const ids = partMovementIds(entry, part);
  if (ids.length === 0) return null;
  if (blocks[0]?.format?.startsWith('RPE 2')) return null;

  const raw = part === 1 ? entry.wodResult : entry.wodResult2;
  const result = isMeaningfulWodResult(raw) ? raw : undefined;
  const catalogId = catalogIdOf(blocks);
  const key = part === 1 ? historyWodKey(entry) : entry.wodBlocks ? wodKeyOfBlocks(entry.wodBlocks, 2) : null;
  const num = result ? resultValue(result) : null;
  const seconds = result && result.scoreType === 'time' && !result.capped ? parseTimeSeconds(result.value) : null;
  const capSeconds = result?.capped ? result.capSeconds : undefined;
  const minutes = seconds ? seconds / 60 : capSeconds ? capSeconds / 60 : blocks.length > 0 ? wodMinutesOf(blocks, part) : null;
  const rounds = result?.scoreType === 'rounds+reps' && num !== null ? Math.floor(num) : null;

  const scaling = scalingOfPart(entry, part);
  const scaled = scaling.kind !== 'rx';
  const scaledIds = (entry.wodScaling ?? []).filter((s) => (s.part ?? 1) === part).map((s) => s.movementId);

  const base = part === 1 ? entry.wodTargetBase : undefined;
  let vsTarget: number | undefined;
  if (base && base.mid > 0 && result && !result.capped && !scaled) {
    const unit = result.scoreType === 'time' ? 'seconds' : result.scoreType === 'rounds+reps' ? 'rounds' : 'reps';
    const actual = parseWodResultValue(result);
    if (unit === base.unit && actual !== null && actual > 0) {
      const ratio = Math.max(0.4, Math.min(2.5, actual / base.mid));
      vsTarget = Math.round((base.unit === 'seconds' ? 1 / ratio : ratio) * 1000) / 1000;
    }
  }

  const catalog = catalogId ? getCatalogWod(catalogId) : undefined;
  const modality = modalityOf(ids);
  const scheme = schemeOf(ids, blocks, entry, catalogId);
  const reps = repsOf(blocks, catalogId, rounds);
  const load = loadOf(ids, blocks, prs);
  const split = (entry.wodSplits ?? []).find((s) => s.part === part);

  return {
    date: entry.date,
    part,
    movementIds: ids.filter((id) => getMovementById(id)),
    ...(key ? { key } : {}),
    ...(catalog?.source === 'clasicos' ? { reference: true } : {}),
    ...(modality ? { modality } : {}),
    ...(scheme ? { scheme } : {}),
    ...(minutes ? { minutes: Math.round(minutes * 10) / 10 } : {}),
    ...(reps ? { reps } : {}),
    ...(load ? { load } : {}),
    ...(result ? { scoreType: result.scoreType, value: result.value } : {}),
    ...(num !== null ? { num } : {}),
    ...(result?.capped ? { capped: true } : {}),
    ...(vsTarget !== undefined ? { vsTarget } : {}),
    ...(scaled ? { scaled: true } : {}),
    ...(scaledIds.length > 0 ? { scaledIds } : {}),
    ...(entry.wodFeel ? { feel: entry.wodFeel } : {}),
    ...pacingOf(split),
  };
}

export function wodFactsOfEntry(entry: SessionHistoryEntry, prs: Partial<PersonalRecords>): WodFact[] {
  return ([1, 2] as const).map((part) => factOfPart(entry, part, prs)).filter((f): f is WodFact => f !== null);
}

const byDate = (a: WodFact, b: WodFact) => a.date.localeCompare(b.date) || a.part - b.part;

/** El archivo al día: las fechas de `entries` se rehacen con lo que dicen ahora; el resto se conserva. */
export function updatedWodArchive(archive: WodFact[] | undefined, entries: SessionHistoryEntry[], prs: Partial<PersonalRecords>): WodFact[] {
  const dates = new Set(entries.map((e) => e.date));
  return [...(archive ?? []).filter((f) => !dates.has(f.date)), ...entries.flatMap((e) => wodFactsOfEntry(e, prs))].sort(byDate).slice(-WOD_ARCHIVE_LIMIT);
}

/** Todas las fichas conocidas: las del historial (mandan) y, de los días que ya salieron de él, las archivadas. */
export function allWodFacts(profile: AthleteProfile, history: SessionHistoryEntry[]): WodFact[] {
  return updatedWodArchive(profile.wodArchive, history, profile.prs);
}
