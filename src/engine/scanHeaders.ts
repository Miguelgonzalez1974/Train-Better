import type { AthleteProfile, SessionHistoryEntry } from '../data/athlete/types';
import { computeLevel, type LevelSnapshot } from './levelCategories';
import { allLiftFacts } from './liftFacts';
import { buildLiftScan, type LiftScan } from './liftScan';
import { buildMoveScan, type MoveScan } from './moveScan';
import { buildRecoveryScan, recoveryBody, recoveryDays, type RecoveryScan } from './recoveryScan';
import type { ScanChipId, ScanTone } from './scanStatus';
import { allWodFacts } from './wodFacts';
import { buildWodScan, type ScanVerdict, type WodScan } from './wodScan';

/**
 * La cabecera de cada informe del Escáner: una frase con su color, tres cifras y un dibujo pequeño. Resume lo que ya calcula cada informe (no calcula nada
 * nuevo) y es la misma pieza dentro del informe y en la pantalla global. Puro.
 */

export type HeaderTone = 'good' | 'warn' | 'bad' | 'none';

export type HeaderDrawing =
  /** Un anillo con las partes de lo que has hecho (WOD por modalidad). */
  | { kind: 'ring'; parts: { n: number; tone: HeaderTone }[] }
  /** Una barra por grupo, con sus partes (movimientos). */
  | { kind: 'bars'; rows: { n: number; tone: HeaderTone }[][] }
  /** Una curva (1RM de la barra que más importa). */
  | { kind: 'line'; values: number[]; tone: HeaderTone }
  /** Columnas de preparación por día, semana o mes; null = sin dato. */
  | { kind: 'columns'; values: { value: number | null; tone: HeaderTone }[] }
  /** El radar de tu nivel: una nota por categoría (0-100) o null. */
  | { kind: 'radar'; values: (number | null)[] };

export interface HeaderFigure {
  value: string;
  label: string;
  tone?: 'good' | 'warn' | 'bad';
}

export interface ScanHeader {
  id: ScanChipId;
  tone: ScanTone;
  verdict: string;
  figures: HeaderFigure[];
  drawing: HeaderDrawing | null;
}

const VERDICT_TONE: Record<ScanVerdict, HeaderTone> = { bien: 'good', objetivo: 'warn', bajas: 'bad', faltan: 'none' };

export function wodHeader(scan: WodScan): ScanHeader {
  const best = Object.values(scan.rows)
    .flat()
    .filter((r) => r.verdict === 'bien')
    .sort((a, b) => b.count - a.count)[0];
  const tone: ScanTone = scan.weakest ? 'warn' : best ? 'good' : 'none';
  const verdict = scan.weakest ? scan.weakest.title : best ? `Vas bien en ${best.label.toLowerCase()}` : 'Todavía te estoy leyendo: necesito unos WODs con resultado.';
  return {
    id: 'wod',
    tone,
    verdict,
    figures: [
      { value: String(scan.total), label: 'WOD' },
      { value: scan.total === 0 ? '—' : `${scan.rx.pct} %`, label: 'en Rx' },
      { value: String(scan.records), label: 'marcas', tone: scan.records > 0 ? 'good' : undefined },
    ],
    drawing: { kind: 'ring', parts: scan.rows.modality.filter((r) => r.count > 0).map((r) => ({ n: r.count, tone: VERDICT_TONE[r.verdict] })) },
  };
}

export function moveHeader(scan: MoveScan): ScanHeader {
  const watched = scan.attention[0];
  const anyGood = scan.bars.some((b) => b.items.some((i) => i.verdict === 'bien'));
  const tone: ScanTone = scan.top ? 'bad' : watched ? 'warn' : anyGood ? 'good' : 'none';
  const verdict = scan.top
    ? `Te frena: ${scan.top.name} · ${scan.top.reason}`
    : watched
      ? `A vigilar: ${watched.name} · ${watched.reason}`
      : anyGood
        ? 'Ningún movimiento te está frenando'
        : 'Todavía te estoy leyendo: necesito ver cada movimiento varias veces.';
  const toneOf = { frena: 'bad', vigilar: 'warn', bien: 'good', faltan: 'none' } as const;
  return {
    id: 'movimientos',
    tone,
    verdict,
    figures: [
      { value: String(scan.wods), label: 'WOD' },
      { value: String(scan.brakes), label: 'te frenan', tone: scan.brakes > 0 ? 'bad' : undefined },
      { value: String(scan.watch), label: 'a vigilar', tone: scan.watch > 0 ? 'warn' : undefined },
    ],
    drawing: {
      kind: 'bars',
      rows: scan.bars.slice(0, 3).map((b) => [...b.items.map((i) => ({ n: i.times, tone: toneOf[i.verdict] as HeaderTone })), ...(b.others ? [{ n: b.others.times, tone: 'none' as HeaderTone }] : [])]),
    },
  };
}

export function liftHeader(scan: LiftScan): ScanHeader {
  const falling = scan.lifts.some((l) => l.verdict === 'baja');
  const flat = scan.lifts.some((l) => l.verdict === 'parado');
  const rising = scan.lifts.filter((l) => l.verdict === 'sube').length;
  const tone: ScanTone = falling ? 'bad' : flat ? 'warn' : rising > 0 ? 'good' : 'none';
  const verdict = scan.stalled
    ? scan.stalled.title
    : rising > 0
      ? `${rising === 1 ? 'Una barra sube' : `${rising} barras suben`} y ninguna está parada`
      : 'Todavía te estoy leyendo: necesito unos días con series anotadas como salieron.';
  const focus = scan.lifts.find((l) => l.key === scan.stalled?.key) ?? [...scan.lifts].sort((a, b) => b.spark.length - a.spark.length)[0];
  const toneOf = { sube: 'good', parado: 'warn', baja: 'bad', faltan: 'none' } as const;
  return {
    id: 'fuerza',
    tone,
    verdict,
    figures: [
      { value: String(scan.sessions), label: 'sesiones' },
      { value: scan.quality.pct === null ? '—' : `${scan.quality.pct} %`, label: 'series limpias' },
      { value: String(scan.records), label: 'récords', tone: scan.records > 0 ? 'good' : undefined },
    ],
    drawing: focus && focus.spark.length > 0 ? { kind: 'line', values: focus.spark.slice(-12), tone: toneOf[focus.verdict] } : null,
  };
}

export function recoveryHeader(scan: RecoveryScan): ScanHeader {
  const index = scan.index;
  const tone: ScanTone = !index ? 'none' : index.zone === 'alta' ? 'good' : index.zone === 'baja' ? 'bad' : 'info';
  const head = !index ? '' : index.zone === 'alta' ? 'Llegas con buena preparación' : index.zone === 'baja' ? 'Llegas con poca preparación' : 'Llegas normal';
  const delta = !index || index.delta === null ? '' : index.delta === 0 ? ': igual que el periodo anterior' : `: ${Math.abs(index.delta)} ${Math.abs(index.delta) === 1 ? 'punto' : 'puntos'} ${index.delta > 0 ? 'más' : 'menos'} que el periodo anterior`;
  const toneOf = { alta: 'good', media: 'warn', baja: 'bad' } as const;
  return {
    id: 'recuperacion',
    tone,
    verdict: index ? `${head}${delta}` : 'Todavía te estoy leyendo: necesito unas mañanas con check-in.',
    figures: [
      { value: index ? String(index.value) : '—', label: 'índice' },
      { value: String(scan.checkins), label: 'check-ins' },
      { value: String(scan.shortNights), label: 'noches cortas', tone: scan.shortNights > 0 ? 'warn' : undefined },
    ],
    drawing: scan.buckets.some((b) => b.value !== null) ? { kind: 'columns', values: scan.buckets.slice(-12).map((b) => ({ value: b.value, tone: b.zone ? toneOf[b.zone] : 'none' })) } : null,
  };
}

export function levelHeader(level: LevelSnapshot): ScanHeader {
  const { overall, delta, filled, categories } = level;
  const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}`;
  const verdict =
    overall === null
      ? `Aún sin número: ${filled} de ${categories.length} categorías con datos (hacen falta 3)`
      : delta === null
        ? `Estás en ${overall}`
        : delta > 0
          ? `Subes: ${signed(delta)} en 3 meses`
          : delta < 0
            ? `Bajas: ${signed(delta)} en 3 meses`
            : 'Igual que hace 3 meses';
  return {
    id: 'nivel',
    tone: overall === null ? 'none' : 'info',
    verdict,
    figures: [
      { value: overall === null ? '—' : String(overall), label: 'tu nivel' },
      { value: delta === null ? '—' : signed(delta), label: 'en 3 meses', tone: delta !== null && delta > 0 ? 'good' : delta !== null && delta < 0 ? 'warn' : undefined },
      { value: `${filled}/${categories.length}`, label: 'categorías' },
    ],
    drawing: overall !== null ? { kind: 'radar', values: categories.map((c) => c.score) } : null,
  };
}

/** Qué informe va primero: lo que más pide atención, y lo que no se puede juzgar, al final. */
const RANK: Record<ScanTone, number> = { bad: 0, warn: 1, info: 2, good: 3, none: 4 };

export const byUrgency = (headers: ScanHeader[]): ScanHeader[] => [...headers].sort((a, b) => RANK[a.tone] - RANK[b.tone]);

/**
 * Las cinco cabeceras de la pantalla global del Escáner, de lo más urgente a lo menos (últimos 3 meses; la recuperación, 4 semanas, como la minitarjeta del
 * Dashboard). Cada informe se calcula por separado: si uno falla, ese sale sin datos y los demás siguen.
 */
export function scanHeaders(profile: AthleteProfile, history: SessionHistoryEntry[], todayIso: string): ScanHeader[] {
  const empty = (id: ScanChipId): ScanHeader => ({ id, tone: 'none', verdict: 'No he podido leer este informe ahora.', figures: [], drawing: null });
  const guard = (id: ScanChipId, run: () => ScanHeader): ScanHeader => {
    try {
      return run();
    } catch {
      return empty(id);
    }
  };
  const wods = (() => {
    try {
      return allWodFacts(profile, history);
    } catch {
      return null;
    }
  })();
  const list: ScanHeader[] = [
    guard('wod', () => wodHeader(buildWodScan(wods!, todayIso, '3m'))),
    guard('movimientos', () => moveHeader(buildMoveScan(wods!, todayIso, '3m'))),
    guard('fuerza', () => liftHeader(buildLiftScan(allLiftFacts(profile, history), profile, history, todayIso, '3m'))),
    guard('recuperacion', () => recoveryHeader(buildRecoveryScan(recoveryDays(profile, history, todayIso), recoveryBody(profile, todayIso, '4s'), todayIso, '4s'))),
    guard('nivel', () => levelHeader(computeLevel({ profile, history, today: new Date(`${todayIso}T12:00:00`) }))),
  ];
  return byUrgency(list);
}
