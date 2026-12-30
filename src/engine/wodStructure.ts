/**
 * La estructura de trabajo de un WOD del catálogo: qué movimientos, cuántas repeticiones (o metros, calorías, segundos) y con
 * qué carga, en cuántas rondas o escalones. La biblioteca PushJerk ya viene estructurada; los benchmarks y programaciones
 * (Mayhem, CompTrain, Invictus, clásicos) son texto libre, así que aquí se leen con un intérprete prudente: lo que no se entiende
 * no se inventa, se cuenta como lectura parcial (`coverage`) y los cálculos que dependen de ello lo tienen en cuenta.
 *
 * Es solo lectura de datos: nada del coach usa esto todavía (ver `wodProfile.ts`).
 */
import { getMovementById } from '../data/movements';
import type { LibraryWod } from '../data/library/libraryWods';

export type WorkUnit = 'reps' | 'm' | 'cal' | 's';

export interface WodLine {
  /** Movimiento del catálogo, o null si el texto no se pudo casar con ninguno. */
  movementId: string | null;
  label: string;
  /** Cantidad en `unit` (en un escalón de escalera, la de ese escalón). */
  amount: number;
  unit: WorkUnit;
  /** Carga externa por repetición en kg (Rx masculino), si el texto la dice. */
  loadKg?: number;
}

export type StructureKind = 'forTime' | 'amrap' | 'emom' | 'interval' | 'maxReps' | 'unknown';

export interface WodStructure {
  kind: StructureKind;
  /** Todo el trabajo de principio a fin, en orden (rondas y escalones ya expandidos). En un AMRAP, una sola vuelta. */
  work: WodLine[];
  /** Minutos fijados por el formato (AMRAP, EMOM, intervalos…), o null en un "for time". */
  fixedMinutes: number | null;
  /** Descanso total dentro del WOD (entre rondas, minutos de descanso de un EMOM…), en minutos. */
  restMinutes: number;
  /** Cuánto del texto se ha entendido: `full` (todas las líneas con cantidad y movimiento), `partial` (algo falta) o `none`. */
  coverage: 'full' | 'partial' | 'none';
  /** Pares/equipos: el trabajo se reparte, así que el tiempo y la carga de cada uno no son los del texto entero. */
  partner: boolean;
}

const LB_TO_KG = 0.4536;
const POOD_TO_KG = 16.38;

/** "21-15-9" -> [21, 15, 9]; null si no es una escalera de al menos dos números. */
export function parseLadder(s: string): number[] | null {
  const m = s.match(/^\d+(?:\s*-\s*\d+)+$/);
  return m ? s.split('-').map((n) => Number(n.trim())) : null;
}

// ---------------------------------------------------------------------------------------------
// Biblioteca PushJerk (ya estructurada)
// ---------------------------------------------------------------------------------------------

function parseQty(qty: string): { amount: number; unit: WorkUnit; ladder?: number[]; max?: boolean } | null {
  const q = qty.trim().toLowerCase();
  if (q.startsWith('máx') || q.startsWith('max')) return { amount: 15, unit: 'reps', max: true };
  const ladder = parseLadder(q.replace(/\s*m$/, ''));
  if (ladder) return { amount: ladder[0], unit: /\bm$/.test(q) ? 'm' : 'reps', ladder };
  const m = q.match(/^(\d+(?:[.,]\d+)?)(?:\/\d+(?:[.,]\d+)?)?\s*(m|cal|s|min)?$/);
  if (!m) return null;
  const n = Number(m[1].replace(',', '.'));
  if (m[2] === 'min') return { amount: n * 60, unit: 's' };
  return { amount: n, unit: (m[2] as WorkUnit | undefined) ?? 'reps' };
}

export function structureFromLibrary(w: LibraryWod): WodStructure {
  const header = w.header.toLowerCase();
  const parsed = w.lines.map(([id, qty]) => ({ id, q: parseQty(qty), qty }));
  const unparsed = parsed.filter((p) => !p.q).length;
  const coverage: WodStructure['coverage'] = parsed.length === 0 ? 'none' : unparsed === 0 ? 'full' : unparsed < parsed.length ? 'partial' : 'none';
  const base = { fixedMinutes: null as number | null, restMinutes: 0, coverage, partner: /partner|pareja|team/.test(header + ' ' + w.original.toLowerCase()) };
  const lineOf = (p: (typeof parsed)[number], step?: number): WodLine | null => {
    if (!p.q) return null;
    const amount = p.q.ladder && step !== undefined ? p.q.ladder[step] : p.q.amount;
    return { movementId: p.id, label: p.id, amount, unit: p.q.unit };
  };

  const amrap = header.match(/(\d+)\s*(?:min(?:ute)?s?)\s*amrap/) ?? header.match(/amrap\s*(?:for\s*)?(\d+)/);
  if (amrap && !/rounds? for max/.test(header)) {
    return { ...base, kind: 'amrap', fixedMinutes: Number(amrap[1]), work: parsed.map((p) => lineOf(p)).filter((l): l is WodLine => l !== null) };
  }
  const emom = header.match(/(\d+)\s*min(?:ute)?s?\s*(?:alternating\s*)?(e\d?mom|emom)/);
  if (emom) {
    const every = Number(emom[2].match(/e(\d)mom/)?.[1] ?? 1);
    const minutes = Number(emom[1]);
    const rounds = Math.max(1, Math.floor(minutes / every));
    const alt = /alternating/.test(header) || every >= 2;
    const lines = parsed.map((p) => lineOf(p)).filter((l): l is WodLine => l !== null);
    // En un EMOM la pausa es lo que sobra de cada intervalo: no se puede saber, así que el descanso se deja en 0 y la duración la fija el formato.
    return { ...base, kind: 'emom', fixedMinutes: minutes, work: alt ? Array.from({ length: rounds }, () => lines).flat() : Array.from({ length: minutes }, () => lines).flat() };
  }
  const maxReps = header.match(/(\d+)\s*rounds?\s*for\s*max/);
  if (maxReps) {
    const rounds = Number(maxReps[1]);
    const stationSeconds = parsed.reduce((s, p) => s + (p.q && p.q.unit === 's' ? p.q.amount : 60), 0);
    return { ...base, kind: 'maxReps', fixedMinutes: (rounds * stationSeconds) / 60, work: parsed.map((p) => lineOf(p)).filter((l): l is WodLine => l !== null) };
  }
  const every = header.match(/every\s+(\d+)\s*(sec|min)[^f]*for\s+(\d+)\s*(min|rounds?)/);
  if (every) {
    const step = every[2] === 'sec' ? Number(every[1]) / 60 : Number(every[1]);
    const total = every[4].startsWith('min') ? Number(every[3]) : Number(every[3]) * step;
    return { ...base, kind: 'interval', fixedMinutes: total, work: parsed.map((p) => lineOf(p)).filter((l): l is WodLine => l !== null) };
  }

  // For time: rondas, escalera o una sola pasada.
  const rounds = Number(header.match(/(\d+)\s*rounds?/)?.[1] ?? 1);
  const ladderLen = Math.max(0, ...parsed.map((p) => p.q?.ladder?.length ?? 0));
  const headerLadder = parseLadder((header.match(/^(\d+(?:-\d+)+)/)?.[1] ?? '').trim());
  const steps = ladderLen || headerLadder?.length || 0;
  const work: WodLine[] = [];
  if (steps > 0) {
    for (let s = 0; s < steps; s++) {
      for (const p of parsed) {
        if (!p.q) continue;
        // Una línea sin escalera propia ("2020 m Row" antes de "10-9-8… reps") se hace una sola vez, no en cada escalón.
        if (!p.q.ladder && ladderLen > 0 && s > 0) continue;
        const amount = p.q.ladder ? p.q.ladder[s] : p.q.amount;
        work.push({ movementId: p.id, label: p.id, amount, unit: p.q.unit });
      }
    }
  } else {
    for (let r = 0; r < rounds; r++) for (const p of parsed) { const l = lineOf(p); if (l) work.push(l); }
  }
  const restMatch = w.original.toLowerCase().match(/rest\s*(\d+)\s*(?:min|:00)|(\d+)\s*min(?:utes)?\s*rest/);
  const rest = restMatch ? Number(restMatch[1] ?? restMatch[2]) * Math.max(0, rounds - 1) : 0;
  return { ...base, kind: 'forTime', restMinutes: rest, work };
}

// ---------------------------------------------------------------------------------------------
// Benchmarks y programaciones (texto libre)
// ---------------------------------------------------------------------------------------------

/** Alias de nombres que aparecen en los textos (español e inglés) -> palabras clave del movimiento del catálogo. */
const ALIASES: [RegExp, string[]][] = [
  [/dobles?\s*unders?|double[-\s]?unders?|dobles/, ['double-under']],
  [/singles?\s*unders?|single[-\s]?unders?/, ['single-under']],
  [/carrera|\brun(?:ning)?\b|correr/, ['run']],
  [/\bremo\b|\brow(?:ing)?\b|rower/, ['row']],
  [/assault\s*bike|air\s*bike|\bbike\b|bici/, ['air-bike']],
  [/ski\s*-?erg|\bskierg\b/, ['ski-erg']],
  [/wall[-\s]?balls?/, ['wall-ball']],
  [/thrusters?/, ['thruster', 'dumbbell-thruster']],
  [/chest[-\s]?to[-\s]?bar/, ['chest-to-bar-pull-up']],
  [/butterfly/, ['butterfly-pull-up']],
  [/pull[-\s]?ups?|dominadas?/, ['kipping-pull-up', 'strict-pull-up', 'butterfly-pull-up']],
  [/push[-\s]?ups?|flexiones/, ['push-up', 'hand-release-push-up']],
  [/handstand\s*push[-\s]?ups?|hspu/, ['handstand-push-up']],
  [/bar[-\s]?facing\s*burpees?/, ['bar-facing-burpee']],
  [/burpee\s*box\s*jump/, ['burpee-box-jump-over']],
  [/burpees?/, ['burpee', 'bar-facing-burpee', 'burpee-to-target', 'lateral-burpee']],
  [/box\s*jump[-\s]?overs?/, ['box-jump-over']],
  [/box\s*jumps?|saltos?\s*al\s*caj[oó]n/, ['box-jump', 'box-jump-over']],
  [/toes[-\s]?to[-\s]?bar|\bttb\b|t2b/, ['toes-to-bar']],
  [/knees[-\s]?to[-\s]?elbows?|\bk2e\b/, ['knees-to-elbow']],
  [/muscle[-\s]?ups?/, ['bar-muscle-up', 'ring-muscle-up']],
  [/ring\s*dips?/, ['ring-dip']],
  [/air\s*squats?|sentadillas?\s*(?:al aire|sin peso)|squats?\s*(?:sin|bodyweight)/, ['air-squat']],
  [/sit[-\s]?ups?|abmat/, ['abmat-situp', 'ghd-situp']],
  [/ghd/, ['ghd-situp', 'ghd-hip-extension']],
  [/overhead\s*squats?|\bohs\b/, ['overhead-squat']],
  [/front\s*squats?/, ['front-squat', 'dumbbell-front-squat']],
  [/back\s*squats?/, ['back-squat']],
  [/deadlifts?|peso\s*muerto/, ['deadlift']],
  [/sumo\s*deadlift\s*high[-\s]?pull|\bsdhp\b/, ['sumo-deadlift-high-pull']],
  [/hang\s*power\s*cleans?/, ['hang-power-clean', 'hang-clean', 'power-clean', 'clean']],
  [/power\s*cleans?/, ['power-clean', 'hang-power-clean', 'hang-clean', 'clean']],
  
  [/squat\s*cleans?|\bcleans?\b/, ['clean', 'hang-squat-clean', 'power-clean', 'hang-clean', 'hang-power-clean']],
  [/clean\s*(?:and|&)\s*jerks?/, ['clean-and-jerk']],
  [/hang\s*power\s*snatch(?:es)?/, ['hang-power-snatch', 'power-snatch', 'hang-snatch', 'snatch']],
  [/power\s*snatch(?:es)?/, ['power-snatch', 'hang-power-snatch', 'snatch']],
  [/snatch(?:es)?/, ['snatch', 'power-snatch', 'hang-power-snatch', 'hang-snatch', 'dumbbell-snatch']],
  [/push\s*press/, ['push-press']],
  [/push\s*jerks?/, ['push-jerk']],
  [/shoulder[-\s]?to[-\s]?overhead|\bs2oh\b/, ['shoulder-to-overhead']],
  [/kettlebell\s*swings?|\bkb\s*swings?|swings?/, ['kettlebell-swing-russian', 'kettlebell-swing-american']],
  [/walking\s*lunges?|lunge\s*walk|lunges?/, ['walking-lunge', 'reverse-lunge']],
  [/step[-\s]?ups?/, ['step-up']],
  [/rope\s*climbs?/, ['rope-climb']],
  [/wall\s*walks?/, ['wall-walk']],
  [/devil'?s?\s*press/, ['devils-press']],
  [/dumbbell\s*snatch|db\s*snatch/, ['dumbbell-snatch', 'dumbbell-power-snatch']],
  [/ring\s*rows?/, ['ring-row']],
  [/back\s*extensions?/, ['back-extension']],
  [/sled/, ['sled-push', 'sled-row']],
  // Genéricos, al final: solo si ninguno de los anteriores casó ("300 squats", "3 jerks").
  [/\bjerks?\b/, ['push-jerk', 'split-jerk', 'clean-and-jerk']],
  [/\bsquats?\b/, ['air-squat', 'back-squat', 'front-squat']],
];

function stem(w: string): string {
  return w.replace(/(ies)$/, 'y').replace(/(es|s)$/, '');
}
const tokens = (s: string) => s.toLowerCase().replace(/[^a-záéíóúñ0-9\s-]/g, ' ').split(/[\s-]+/).filter((t) => t.length > 1).map(stem);

/** Casa un nombre del texto con uno de los movimientos del WOD (o null). */
export function matchMovement(label: string, ids: string[]): string | null {
  const text = label.toLowerCase();
  for (const [re, keys] of ALIASES) {
    if (!re.test(text)) continue;
    const hit = keys.find((k) => ids.includes(k));
    if (hit) return hit;
  }
  const t = new Set(tokens(label));
  let best: { id: string; score: number } | null = null;
  for (const id of ids) {
    const mt = tokens(getMovementById(id)?.name ?? id);
    const idt = tokens(id);
    if (mt.length === 0) continue;
    const overlap = Math.max(mt.filter((x) => t.has(x)).length / Math.max(mt.length, t.size), idt.filter((x) => t.has(x)).length / Math.max(idt.length, t.size));
    if (overlap > 0.5 && (!best || overlap > best.score)) best = { id, score: overlap };
  }
  return best?.id ?? null;
}

/** Si el texto nombra cada uno de esos movimientos (hay formatos que solo dicen «21-15-9 reps for time» y la lista va aparte). */
export function namesAll(text: string, ids: string[]): boolean {
  const lower = text.toLowerCase();
  const words = new Set(tokens(text));
  return ids.every((id) => ALIASES.some(([re, keys]) => keys.includes(id) && re.test(lower)) || tokens(getMovementById(id)?.name ?? id).every((t) => words.has(t)));
}

/** La carga de un paréntesis como "(135/95 lb)", "(1.5/1 pood)", "(115/80)", "(32 kg)"; las alturas ("24/20 in") no cuentan. */
function parseLoadKg(text: string): number | undefined {
  const re = /\((\d+(?:[.,]\d+)?)(?:\s*\/\s*\d+(?:[.,]\d+)?)?\s*(lbs?|kg|pood|#|in|cm|ft|m)?\)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const unit = (m[2] ?? '').toLowerCase();
    if (unit === 'in' || unit === 'cm' || unit === 'ft' || unit === 'm') continue;
    const n = Number(m[1].replace(',', '.'));
    if (unit === 'kg') return n;
    if (unit === 'pood') return n * POOD_TO_KG;
    return n * LB_TO_KG; // lb, # o sin unidad (CompTrain): libras
  }
  return undefined;
}

/** Elementos que son una nota y no trabajo: descansos, topes, cómo repartir las repeticiones. */
const NOTE_RE = /^(?:descans|rest\b|tope|time\s*cap|cap\b|reps?\s*repartid|sin\s*soltar|alternando|unbroken|rx\b|escalad|partner|se\s*cambian|incluye|con\s*descanso)/i;

const UNIT_RE = '(?:m|metros|km|cal|calor[ií]as?|yardas?|yd|milla|millas|mile|miles|min|seg|s)';
const ITEM_RE = new RegExp(`^(\\d+(?:[.,]\\d+)?)(?:\\s*/\\s*\\d+(?:[.,]\\d+)?)?\\s*(${UNIT_RE})?\\.?\\s+(.+)$|^(\\d+(?:[.,]\\d+)?)(${UNIT_RE})\\s*(.+)$`, 'i');

function toUnit(raw: string | undefined): { unit: WorkUnit; factor: number } {
  const u = (raw ?? '').toLowerCase();
  if (!u) return { unit: 'reps', factor: 1 };
  if (u === 'm' || u.startsWith('metro')) return { unit: 'm', factor: 1 };
  if (u === 'km') return { unit: 'm', factor: 1000 };
  if (u.startsWith('yard') || u === 'yd') return { unit: 'm', factor: 0.914 };
  if (u.startsWith('mill') || u === 'mile' || u === 'miles') return { unit: 'm', factor: 1609 };
  if (u.startsWith('cal')) return { unit: 'cal', factor: 1 };
  if (u === 'min') return { unit: 's', factor: 60 };
  return { unit: 's', factor: 1 };
}

function parseItem(raw: string, ids: string[]): (WodLine & { ladder?: number[]; noQty?: boolean }) | null {
  const loadKg = parseLoadKg(raw);
  const clean = raw
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^(?:y|and|luego|then|\+)\s+/i, '')
    .trim();
  const ladder = parseLadder(clean.match(/^\d+(?:\s*-\s*\d+)+/)?.[0] ?? '');
  const body = ladder ? clean.replace(/^\d+(?:\s*-\s*\d+)+\s*/, '1 ') : clean;
  const m = body.match(ITEM_RE);
  if (!m) {
    // Sin cantidad: puede ser un paso de la escalera de la cabecera ("21-15-9 reps for time: thrusters, pull-ups").
    const movementId = matchMovement(clean, ids);
    return movementId ? { movementId, label: clean, amount: 1, unit: 'reps', loadKg, noQty: true } : null;
  }
  const n = Number((m[1] ?? m[4]).replace(',', '.'));
  const u = toUnit(m[2] ?? m[5]);
  const label = (m[3] ?? m[6]).replace(/^(?:de|of)\s+/i, '').trim();
  const movementId = matchMovement(label, ids);
  return { movementId, label, amount: ladder ? ladder[0] : n * u.factor, unit: u.unit, loadKg, ladder: ladder ?? undefined };
}

/** Parte el cuerpo en elementos por comas, "+", "y" o "luego", pero no dentro de paréntesis ni corchetes ("(155/105 lb, sin soltar la barra)"). */
function splitTopLevel(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '(' || c === '[') depth++;
    if (c === ')' || c === ']') depth = Math.max(0, depth - 1);
    const rest = s.slice(i);
    const sep = depth === 0 ? rest.match(/^(?:\s*[,;]\s*|\s\+\s|\sy\s|\sluego\s|\sthen\s)/i) : null;
    if (sep) {
      out.push(cur);
      cur = '';
      i += sep[0].length - 1;
    } else cur += c;
  }
  out.push(cur);
  return out;
}
/** Minutos de una cifra como "1:15", "3" o "1:30" (el tercer grupo son los segundos). */
const clock = (min: string, sec?: string) => Number(min) + (sec ? Number(sec) / 60 : 0);

/**
 * Los bloques cronometrados de un WOD escrito en texto libre y el tiempo que ocupan con sus descansos: "5 rondas de AMRAP 3
 * (1 min de descanso entre rondas)" = 19 min; "10 series de AMRAP 1:30 (descanso 30 seg entre series)" = 19,5; "AMRAP 10:00 …;
 * descanso 2 min; AMRAP 10:00 …" = 22; "12 series de AMRAP 1:15 (nueva serie cada 3:00)" = 34,25.
 * Devuelve null si no hay AMRAP o si el texto mezcla bloques con partes "for time", "hasta completar…" o ventanas de otro trabajo:
 * ahí la duración no se puede saber y no se inventa.
 */
export function programmedBlocks(format: string): { minutes: number; restMinutes: number; blocks: number } | null {
  const f = format.toLowerCase().replace(/\s+/g, ' ');
  if (!/amrap/.test(f)) return null;
  if (/for time|hasta completar|repetido hasta|ventana|tras trabajo|por parte/.test(f)) return null;
  const blocks: number[] = [];
  // "4 min AMRAP …" y "AMRAP 10:00 …" / "AMRAP 2-2-2-3": el número del AMRAP va antes o después; una cifra seguida de "m", "cal" o "/" es una distancia, no minutos.
  for (const m of f.matchAll(/(\d+)(?::(\d{2}))?\s*min(?:utos)?\s*amrap/g)) blocks.push(clock(m[1], m[2]));
  if (blocks.length === 0) {
    for (const m of f.matchAll(/amrap\s*(\d+(?:-\d+)+|\d+)(?::(\d{2}))?(?![\d/]|\s*(?:m\b|cal|reps|metros|rondas))/g)) {
      if (m[1].includes('-')) blocks.push(...m[1].split('-').map(Number));
      else blocks.push(clock(m[1], m[2]));
    }
  }
  if (blocks.length === 0) return null;
  const rests: { min: number; between: boolean }[] = [];
  for (const m of f.matchAll(/(?:descanso|rest)\s*(?:de\s*|:\s*)?(\d+)(?::(\d{2}))?\s*(seg|s\b|min)?|(\d+)\s*(seg|min)\w*\s*de\s*descanso/g)) {
    const v = m[1] !== undefined ? clock(m[1], m[2]) : Number(m[4]);
    const unit = (m[3] ?? m[5] ?? 'min').toLowerCase();
    const after = f.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 14);
    rests.push({ min: unit.startsWith('s') ? v / 60 : v, between: /^\s*entre\s+(?:bloques|series|rondas|sets)/.test(after) });
  }
  // "3 series: 4 min AMRAP …, descanso 1:00, 4 min AMRAP …, descanso 3:00 entre series": cada serie lleva sus bloques y sus pausas.
  const lead = f.match(/^(\d+)\s*(?:series|sets|rondas|rounds)\s*:/);
  if (lead && blocks.length > 1) {
    const n = Number(lead[1]);
    const inner = blocks.reduce((s, b) => s + b, 0) + rests.filter((r) => !r.between).reduce((s, r) => s + r.min, 0);
    const between = rests.filter((r) => r.between).reduce((s, r) => s + r.min, 0) * Math.max(0, n - 1);
    return { minutes: n * inner + between, restMinutes: n * rests.filter((r) => !r.between).reduce((s, r) => s + r.min, 0) + between, blocks: n * blocks.length };
  }
  // "5 rondas de AMRAP 3", "5 rondas: AMRAP 2:00": el mismo bloque repetido.
  const rep = blocks.length === 1 ? f.match(/(\d+)\s*(?:series|sets|rondas|rounds|bloques)[^a-z0-9]{0,3}(?:de\s*)?amrap/) : null;
  const n = rep ? Number(rep[1]) : blocks.length;
  const work = rep ? blocks[0] * n : blocks.reduce((s, b) => s + b, 0);
  // Series que empiezan cada cierto tiempo: "(nueva serie cada 3:00)".
  const every = f.match(/cada\s*(\d+):(\d{2})/);
  if (rep && every && /nueva\s*(?:serie|ronda)/.test(f)) {
    const period = clock(every[1], every[2]);
    return { minutes: (n - 1) * period + blocks[0], restMinutes: (n - 1) * Math.max(0, period - blocks[0]), blocks: n };
  }
  // Una sola mención de descanso en un bloque repetido o "entre bloques": se aplica entre todos; varias, cada una una vez.
  const between = rests.length === 1 && n > 1 && (rep !== null || rests[0].between);
  const rest = between ? rests[0].min * (n - 1) : rests.reduce((s, r) => s + r.min, 0);
  return { minutes: work + rest, restMinutes: rest, blocks: n };
}
/**
 * «(2 sets 30/25 cal rest 90s, 3 sets 20/15 cal rest 60s, …)»: cada serie con sus calorías (la cifra de hombres) y su descanso. null si el texto
 * no es así.
 */
export function setsByCalories(format: string): { cal: number; restSeconds: number }[] | null {
  const groups = [...format.matchAll(/(\d+) sets (\d+)\/\d+ cal rest (\d+)s/gi)];
  if (groups.length === 0) return null;
  return groups.flatMap((g) => Array.from({ length: Number(g[1]) }, () => ({ cal: Number(g[2]), restSeconds: Number(g[3]) })));
}

/** Segundos por caloría para sumar el tiempo de esas series (ver `wodProfile`, que usa 3,3-3,4 en remo y bici). */
const CAL_SECONDS = 3.35;

/** Un texto cualquiera de benchmark -> estructura. `capMinutes`: tope declarado, si lo hay. */
export function structureFromBenchmark(format: string, movementIds: string[], capMinutes: number | null): WodStructure {
  const f = format.replace(/\s+/g, ' ').trim();
  const lower = f.toLowerCase();
  const partner = /parejas?|partner|\bteam\b|equipos?/.test(lower);
  // Series por calorías con su descanso: todas las máquinas en cada serie. Sin esto se leía una sola pasada sin cantidades («2 minutos»).
  const sets = setsByCalories(f);
  if (sets && movementIds.length > 0) {
    const work = sets.flatMap((s) => movementIds.map((id) => ({ movementId: id, label: id, amount: s.cal, unit: 'cal' as const })));
    const restMinutes = sets.slice(0, -1).reduce((sum, s) => sum + s.restSeconds, 0) / 60;
    const fixedMinutes = Math.round((work.reduce((sum, l) => sum + l.amount * CAL_SECONDS + 4, 0) / 60 + restMinutes) * 2) / 2;
    return { kind: 'forTime', fixedMinutes, restMinutes, coverage: 'full', partner, work };
  }
  let kind: StructureKind = 'forTime';
  let fixedMinutes: number | null = null;
  let rounds = 1;
  let blockRest: number | null = null;

  const emom = lower.match(/e(\d)?mom\s*(?:durante\s*)?(\d+)|(\d+)\s*min(?:utos)?\s*e(\d)?mom/);
  // EMOM sin duración fija ("EMOM el máximo tiempo posible", "EMOM hasta completar…"): es un EMOM, pero los minutos no se saben.
  const openEmom = !emom && /\bemom\b/.test(lower);
  // "3 rondas, 1 min por estación (...), 1 min de descanso entre rondas": minutos = rondas x estaciones x minutos + descansos.
  const stations = lower.match(/(\d+)\s*rondas?[^:]*?(\d+)\s*min(?:uto)?s?\s*por\s*estaci[oó]n/);
  const roundsM = lower.match(/(\d+)\s*(?:rondas|rounds)/);
  // Bloques AMRAP con su descanso ("5 rondas de AMRAP 3 con 1 min de descanso entre rondas", "AMRAP 10:00; descanso 2 min; AMRAP 10:00").
  const blocks = programmedBlocks(lower);
  if (stations && movementIds.length > 0) {
    kind = 'interval';
    const roundsN = Number(stations[1]);
    const restBetween = Number(lower.match(/(\d+)\s*min(?:uto)?s?\s*de\s*descanso\s*entre\s*rondas/)?.[1] ?? 0);
    fixedMinutes = roundsN * movementIds.length * Number(stations[2]) + restBetween * Math.max(0, roundsN - 1);
  } else if (openEmom) {
    kind = 'emom';
  } else if (emom) {
    kind = 'emom';
    fixedMinutes = Number(emom[2] ?? emom[3]);
  } else if (blocks) {
    kind = blocks.blocks > 1 ? 'interval' : 'amrap';
    fixedMinutes = blocks.minutes;
    blockRest = blocks.restMinutes;
  } else if (/amrap/.test(lower)) {
    // AMRAP mezclado con partes "for time" o con trabajo de otro tipo: es un AMRAP, pero el tiempo total no se sabe.
    kind = 'amrap';
  } else if (roundsM) rounds = Number(roundsM[1]);
  // «3 series (descanso 2:00 entre series): …»: el cuerpo se hace entero en cada serie («2 sets: 3 rondas: …», seis veces).
  const series = kind === 'forTime' ? Number(lower.match(/^(\d+) (?:series|sets)\b/)?.[1] ?? 1) : 1;
  // Cuerpo: lo que va tras los dos puntos de la cabecera; si no hay, el texto entero.
  const colon = f.indexOf(':');
  const hasHeader = colon > 0 && colon < 70 && /for time|amrap|emom|rondas|rounds|reps|escalera|parejas|series|min/i.test(f.slice(0, colon));
  const headerText = hasHeader ? f.slice(0, colon) : f;
  const body = hasHeader ? f.slice(colon + 1) : f;
  const ladderHeader = parseLadder((headerText.match(/^\s*(\d+(?:\s*-\s*\d+)+)/)?.[1] ?? '').replace(/\s/g, ''));

  // Casos sin cuerpo útil: "21-15-9 reps for time" (los movimientos son la lista del WOD) o "30 reps for time".
  const bare = !hasHeader && /^\s*\d+(?:\s*-\s*\d+)*\s*reps?(?:\/calories)?\s*for\s*time/i.test(f);
  if (bare) {
    if (ladderHeader && ladderHeader.length === movementIds.length && new Set(ladderHeader).size === 1) {
      return { kind: 'forTime', fixedMinutes: null, restMinutes: 0, coverage: 'full', partner, work: movementIds.map((id, i) => ({ movementId: id, label: id, amount: ladderHeader[i], unit: 'reps' as const })) };
    }
    if (ladderHeader) {
      const work: WodLine[] = [];
      for (const step of ladderHeader) for (const id of movementIds) work.push({ movementId: id, label: id, amount: step, unit: 'reps' });
      return { kind: 'forTime', fixedMinutes: null, restMinutes: 0, coverage: 'full', partner, work };
    }
    const single = Number(lower.match(/^\s*(\d+)\s*reps?/)?.[1] ?? 0);
    if (single > 0 && movementIds.length === 1) {
      return { kind: 'forTime', fixedMinutes: null, restMinutes: 0, coverage: 'full', partner, work: [{ movementId: movementIds[0], label: movementIds[0], amount: single, unit: 'reps' }] };
    }
  }

  const items = splitTopLevel(body)
    .map((s) => s.trim())
    .filter((s) => s && !NOTE_RE.test(s))
    .map((s) => parseItem(s, movementIds));
  const understood = items.filter((i): i is NonNullable<typeof i> => i !== null && i.movementId !== null);
  const total = items.length;
  const coverage: WodStructure['coverage'] = total === 0 || understood.length === 0 ? 'none' : understood.length === total ? 'full' : understood.length / total >= 0.5 ? 'partial' : 'none';

  // Escalera: la de alguna línea ("40-30-20-10 box jumps") o la de la cabecera ("21-15-9 reps for time: thrusters, pull-ups").
  const itemLadder = understood.find((i) => i.ladder)?.ladder ?? ladderHeader;
  const work: WodLine[] = [];
  const once = (step?: number): WodLine[] =>
    understood.map((i) => ({
      movementId: i.movementId,
      label: i.label,
      amount: step !== undefined && itemLadder ? (i.ladder ? i.ladder[step] : i.noQty ? itemLadder[step] : i.amount) : i.amount,
      unit: i.unit,
      loadKg: i.loadKg,
    }));
  if (itemLadder && itemLadder.length > 1) {
    for (let s = 0; s < itemLadder.length; s++) work.push(...once(s));
  } else if (kind === 'forTime') {
    for (let r = 0; r < rounds * series; r++) work.push(...once());
  } else {
    work.push(...once());
  }
  const restMatch = lower.match(/descans\w*\s*(?:de\s*)?(\d+):(\d{2})|descans\w*\s*(?:de\s*)?(\d+)\s*min|(\d+)\s*min(?:utos)?\s*de\s*descanso|rest\s*(\d+)\s*min/);
  const restPer = restMatch ? (restMatch[1] !== undefined ? clock(restMatch[1], restMatch[2]) : Number(restMatch[3] ?? restMatch[4] ?? restMatch[5])) : 0;
  void capMinutes;
  return { kind, fixedMinutes, restMinutes: blockRest ?? restPer * Math.max(0, (series > 1 ? series : rounds) - 1), coverage, partner, work };
}
