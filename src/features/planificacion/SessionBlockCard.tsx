import { Fragment, useState, type ReactNode } from 'react';
import { Brain, ArrowLeftRight, Link2, History, Hourglass, Info, ChevronDown, ChevronRight, Plus, Trash2, Search, Timer, Trophy, Check, X } from 'lucide-react';
import { recoveryRounds } from '../../engine/energyBonus';
import { prescribedRestSeconds, restLabel } from '../../engine/restPrescription';
import type { Block } from '../../data/movements/types';
import {
  getMovementById,
  getMovementsByBlock,
  allMovements,
  benchmarkWorkouts,
  getScalingOptions,
  parseLeadingRepCount,
  type ScalingOption,
} from '../../data/movements';
import type { DailySession, SessionBlockResult } from '../../data/athlete/types';
import { fmtKg, fmtKgValue, fmtDay } from '../../lib/format';
import { toLocalIsoDate } from '../../engine/periodization';
import { findLastSessionTopSet } from '../../engine/movementProgress';
import { localizeWodText } from '../../engine/wodUnits';
import { Modal } from '../shell/Modal';
import { ACCENT_CLASSES, BLOCK_META, BlockTile } from '../shell/blockMeta';
import { LoadStat, type MovementProgressData } from './LoadStat';
import { noteHead } from './noteText';
import { groupWodByPart } from './wodPartGroups';
import { RpeCheckIn } from './RpeCheckIn';
import { MovementFigureButton } from './MovementFigure';
import { animationFor } from '../../engine/movementAnimations';
import { clockBus, type ClockScope } from '../../lib/clockState';
import { WodCategoryPill } from './WodCategoryPill';
import { explainWod, originalWodTextOf, wodRoundLoads, type WodSegment } from '../../engine/wodExplain';
import { WodCapLine, WodExplainBox, WodLoadSteps, WodOriginalText } from './WodExplainBox';
import { wodTimeCapFor } from '../../engine/wodCap';

export { ACCENT_CLASSES, BLOCK_META } from '../shell/blockMeta';

/** Percepción de esfuerzo de una serie de fuerza/oly ya registrada hoy al anotar la sesión — lo justo
 * para pintar `RpeCheckIn` debajo de su movimiento, sin repetir el nombre (ya está justo encima). */
export interface RpeFeedback {
  topSet: { kg: number; reps: number };
  loggedRpe: number | null;
  estimated1rm?: number;
}

/** Catalogo de WOD de referencia ordenado una sola vez (600+ entradas) — para el selector de "cambiar el WOD de hoy por otro benchmark" en modo edicion. */
const sortedBenchmarkWorkouts = [...benchmarkWorkouts].sort((a, b) => a.name.localeCompare(b.name));

/** Jerarquía de nombres de movimiento — una sola escala en toda la tarjeta. */
const NAME_HEADLINE = 'text-lg font-bold leading-tight text-white'; // título de WOD / benchmark
const NAME_MAIN = 'text-base font-bold leading-tight text-white'; // levantamiento de trabajo
const NAME_STEP = 'text-sm font-semibold text-white'; // pasos de lista (calentamiento, accesorio…)

/** Índice de la entrada del complejo cuya carga es la protagonista — la más pesada que no sea el primer técnico ("2-3"). */
function complexHeroIdx(complex: SessionBlockResult[]): number {
  // Un día de complejo: la protagonista es la serie del complejo, no el tirón que va después.
  const complexIdx = complex.findIndex((e) => e.complex);
  if (complexIdx >= 0) return complexIdx;
  let best = -1;
  let bestKg = -1;
  complex.forEach((e, i) => {
    if (e.reps === '2-3') return;
    if ((e.loadKg ?? 0) > bestKg) {
      bestKg = e.loadKg ?? 0;
      best = i;
    }
  });
  return best;
}

/** Una columna de la prescripción (series | reps | kg…): cifra y etiqueta sin recuadro, separadas por una línea fina. */
function StatBox({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="flex flex-col border-l border-white/10 px-4 first:border-l-0 first:pl-0">
      <span className="num whitespace-nowrap text-xl font-extrabold leading-none text-white">{value}</span>
      <span className="mt-1 text-[11px] font-bold uppercase tracking-wide text-neutral-500">{label}</span>
    </div>
  );
}

/** Una rampa u ola serie a serie: "5 × 159 kg → 3 × 171,5 kg → 1 × 182,5 kg"; la última (la de trabajo) resaltada. */
function SetPlanLine({ plan, waveSize, notation }: { plan: { reps: number; kg: number }[]; waveSize?: number; /** Complejo: lo que se enseña en lugar de las repeticiones ("1+2+1"). */ notation?: string }) {
  // Varias olas seguidas: una línea por ola, con su nombre; la última serie de la última ola es la fuerte del día.
  if (waveSize && waveSize >= 2 && plan.length > waveSize && plan.length % waveSize === 0 && plan.some((s) => s.kg)) {
    const waves = Array.from({ length: plan.length / waveSize }, (_, w) => plan.slice(w * waveSize, (w + 1) * waveSize));
    return (
      <div className="mt-2 flex flex-col gap-1" aria-label="Olas">
        {waves.map((wave, w) => (
          <div key={w} className="flex items-center gap-2 text-xs text-neutral-400">
            <span className="w-9 shrink-0 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">Ola {w + 1}</span>
            <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              {wave.map((s, i) => (
                <li key={i} className="flex items-center gap-1.5">
                  {i > 0 && <span aria-hidden="true">→</span>}
                  <span className={w === waves.length - 1 && i === wave.length - 1 ? 'font-bold text-brand-gold' : 'font-medium text-neutral-300'}>
                    <span className="num">{s.reps}</span> × <span className="num">{String(s.kg).replace('.', ',')}</span> kg
                  </span>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    );
  }
  // Complejo: las series seguidas con el mismo peso se agrupan ("3 × 45 kg → 2 × 47,5 kg"); cada serie es el complejo entero.
  if (notation && plan.some((s) => s.kg)) {
    const groups: { count: number; kg: number }[] = [];
    for (const s of plan) {
      const last = groups[groups.length - 1];
      if (last && last.kg === s.kg) last.count++;
      else groups.push({ count: 1, kg: s.kg });
    }
    return (
      <ol className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-neutral-400" aria-label="Series del complejo">
        {groups.map((g, i) => (
          <li key={i} className="flex items-center gap-1.5">
            {i > 0 && <span aria-hidden="true">→</span>}
            <span className={i === groups.length - 1 ? 'font-bold text-brand-gold' : 'font-medium text-neutral-300'}>
              <span className="num">{g.count}</span> × <span className="num">{String(g.kg).replace('.', ',')}</span> kg
            </span>
          </li>
        ))}
      </ol>
    );
  }
  // Sin pesos (un movimiento cambiado a mancuernas, p. ej.): solo las repeticiones de cada serie.
  if (plan.every((s) => !s.kg)) {
    return (
      <p className="mt-2 text-xs font-medium text-neutral-300" aria-label="Series de la rampa">
        {plan.map((s) => s.reps).join(' → ')} <span className="text-neutral-400">reps · peso a tu elección</span>
      </p>
    );
  }
  return (
    <ol className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-neutral-400" aria-label="Series de la rampa">
      {plan.map((s, i) => (
        <li key={i} className="flex items-center gap-1.5">
          {i > 0 && <span aria-hidden="true">→</span>}
          <span className={i === plan.length - 1 ? 'font-bold text-brand-gold' : 'font-medium text-neutral-300'}>
            <span className="num">{notation ?? s.reps}</span> × <span className="num">{String(s.kg).replace('.', ',')}</span> kg
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Los pasos de un complejo en orden: "Clean ×1 → Front Squat ×2 → Jerk ×1". */
function ComplexSteps({ steps, className = '' }: { steps: { movementId: string; reps: number }[]; className?: string }) {
  return (
    <ol className={`mt-2 flex flex-wrap items-center gap-1.5 text-xs ${className}`} aria-label="Pasos del complejo">
      {steps.map((s, i) => (
        <li key={i} className="flex items-center gap-1.5">
          {i > 0 && <span aria-hidden="true" className="text-neutral-600">→</span>}
          <span className="rounded-md bg-white/[0.06] px-2 py-1 font-semibold text-neutral-200">
            {getMovementById(s.movementId)?.name ?? s.movementId}
            <span className="ml-1 font-bold text-brand-gold">×{s.reps}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** El recuadro de "series" de un bloque; con varias olas dice cuántas olas y no el total de series. */
function SetsStat({ entry }: { entry: { sets?: number; waveSize?: number } }) {
  if (!entry.sets) return null;
  if (entry.waveSize && entry.waveSize >= 2 && entry.sets % entry.waveSize === 0 && entry.sets > entry.waveSize) {
    return <StatBox value={entry.sets / entry.waveSize} label="olas" />;
  }
  return <StatBox value={entry.sets} label="series" />;
}

function FormatBadge({ format }: { format: string }) {
  return (
    <span className="mb-1.5 block text-[11px] font-extrabold uppercase tracking-[0.06em] text-brand-gold">{format}</span>
  );
}

/** Lo que se hizo la ultima vez en este movimiento — mismo dato que ya vive en `MovementProgressModal`, pero de un vistazo, sin tocar la carga para abrir el popup. */
function LastTimeHint({ movementId, block, progress }: { movementId: string; block: Block; progress?: MovementProgressData }) {
  if (!progress || (block !== 'strength' && block !== 'oly')) return null;
  const last = findLastSessionTopSet(progress.workLog, movementId, toLocalIsoDate(new Date()));
  if (!last) return null;
  return (
    <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-neutral-600">
      <History size={11} strokeWidth={2.5} />
      última vez{' '}
      <span className="font-medium text-neutral-400">
        {fmtKg(last.kg)}
        {last.reps > 0 ? ` × ${last.reps}` : ''}
      </span>{' '}
      · {fmtDay(last.date)}
    </p>
  );
}

/** El descanso que prescribe el entreno entre las series (solo fuerza y oly con más de una serie): se ve antes de entrenar y es el que usa el entreno en tarjetas. */
function RestLine({ entry }: { entry: SessionBlockResult }) {
  const seconds = prescribedRestSeconds(entry);
  const series = entry.setPlan && entry.setPlan.length >= 2 ? entry.setPlan.length : (entry.sets ?? 0);
  if (seconds === null || series < 2) return null;
  return (
    <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-neutral-500" data-testid="rest-line">
      <Hourglass size={11} strokeWidth={2.25} aria-hidden="true" />
      Descanso {restLabel(seconds)} entre series
    </p>
  );
}

/** Series encadenadas sin soltar la barra: pastilla junto a series/reps en vez de una frase enterrada en la nota del coach. Su ausencia ya dice "reset entre reps" (default en oly). */
function RepStyleBadge() {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-neutral-300"
      title="Toca y sigue: encadena las repeticiones sin soltar la barra"
    >
      <Link2 size={11} strokeWidth={2.5} />
      T&amp;G
    </span>
  );
}

/**
 * Nota del coach: por defecto solo la primera frase (la accionable), el resto detrás de "ver más".
 * Sube densidad sin perder el porqué — ver la pasada de limpieza de 2026-09-01.
 */
function CoachNote({ text, defaultOpen = false }: { text: string; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const { head, hasMore } = noteHead(text);
  return (
    <div className="mt-2 flex items-start gap-1.5">
      <Brain size={12} strokeWidth={2.5} className="mt-0.5 shrink-0 text-brand-neon" />
      <p className="whitespace-pre-line text-xs leading-relaxed text-neutral-400">
        {open ? text : head}
        {hasMore && (
          <button
            onClick={() => setOpen((o) => !o)}
            className="ml-1.5 whitespace-nowrap align-baseline text-[11px] font-semibold text-neutral-500 transition-colors hover:text-brand-gold"
          >
            {open ? 'menos' : 'ver más'}
          </button>
        )}
      </p>
    </div>
  );
}

/** "cómo se hace" plegable — la descripción del movimiento no ocupa sitio hasta que se pide. */
function StandardHint({ standard, className = '' }: { standard?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  if (!standard) return null;
  return (
    <div className={className}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-neutral-500 transition-colors hover:text-neutral-300"
      >
        <Info size={11} strokeWidth={2.5} />
        {open ? 'Ocultar' : 'Cómo se hace'}
      </button>
      {open && <p className="mt-1 text-xs leading-relaxed text-neutral-500">{standard}</p>}
    </div>
  );
}

/** Convierte una opcion de escalado elegida en el patch a aplicar sobre el bloque — misma logica tanto si viene con reps fijas, con proporcion, o sin ninguna (se mantienen las reps de hoy). */
function buildScalingPatch(entry: SessionBlockResult, option: ScalingOption): Partial<SessionBlockResult> {
  const originalMovement = getMovementById(entry.movementId);
  const patch: Partial<SessionBlockResult> = {
    movementId: option.movementId,
    scaledFrom: originalMovement?.name ?? entry.movementId,
  };
  if (option.reps) {
    patch.reps = option.reps;
  } else if (option.perRepRatio) {
    const originalReps = parseLeadingRepCount(entry.reps);
    if (originalReps) patch.reps = String(Math.round(originalReps * option.perRepRatio));
  }
  return patch;
}

/** Boton + selector para cambiar un movimiento del WOD por una alternativa conocida (Mayhem Athlete Scaling Doc) cuando el atleta no puede hacer el prescrito tal cual. */
function ScalingPicker({
  entry,
  index,
  onUpdateEntry,
}: {
  entry: SessionBlockResult;
  index: number;
  onUpdateEntry: (index: number, patch: Partial<SessionBlockResult>) => void;
}) {
  const [open, setOpen] = useState(false);
  const options = getScalingOptions(entry.movementId, entry.reps);
  if (options.length === 0) return null;
  const movement = getMovementById(entry.movementId);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        title="Escalar movimiento"
        aria-label={`Escalar ${movement?.name ?? entry.movementId}`}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-brand-border text-neutral-400 transition-colors duration-200 hover:border-brand-gold hover:text-brand-gold"
      >
        <ArrowLeftRight size={13} strokeWidth={2.5} />
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={`Escalar ${movement?.name ?? entry.movementId}`}>
        <div className="flex flex-col gap-2">
          <p className="mb-1 text-xs text-neutral-500">
            Alternativas si hoy no puedes hacer {movement?.name ?? 'este movimiento'} tal cual — mismo estímulo, ajustado a lo que
            tienes.
          </p>
          {options.map((option, i) => {
            const optionMovement = getMovementById(option.movementId);
            const label = option.label ?? `${option.reps ?? ''} ${optionMovement?.name ?? option.movementId}`.trim();
            return (
              <button
                key={i}
                onClick={() => {
                  onUpdateEntry(index, buildScalingPatch(entry, option));
                  setOpen(false);
                }}
                className="rounded-lg border border-brand-border bg-white/[0.03] px-3 py-2.5 text-left text-sm font-medium text-neutral-200 transition-colors duration-200 hover:border-brand-gold hover:text-brand-gold"
              >
                {label}
              </button>
            );
          })}
        </div>
      </Modal>
    </>
  );
}

/** Boton + selector para escalar un movimiento dentro de un WOD de referencia: anota la sustitucion en `benchmarkSwaps` sin tocar el formato oficial del benchmark (el resultado sigue siendo comparable). */
function BenchmarkMovementScalingPicker({
  movementId,
  swappedTo,
  entry,
  index,
  onUpdateEntry,
}: {
  movementId: string;
  swappedTo?: string;
  entry: SessionBlockResult;
  index: number;
  onUpdateEntry: (index: number, patch: Partial<SessionBlockResult>) => void;
}) {
  const [open, setOpen] = useState(false);
  const options = getScalingOptions(movementId);
  if (options.length === 0) return null;
  const movement = getMovementById(movementId);

  function applySwap(toId: string | undefined) {
    const swaps = { ...entry.benchmarkSwaps };
    if (toId) swaps[movementId] = toId;
    else delete swaps[movementId];
    onUpdateEntry(index, { benchmarkSwaps: swaps });
    setOpen(false);
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        title="Escalar movimiento"
        aria-label={`Escalar ${movement?.name ?? movementId}`}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-brand-border text-neutral-400 transition-colors duration-200 hover:border-brand-gold hover:text-brand-gold"
      >
        <Link2 size={13} strokeWidth={2.5} />
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={`Escalar ${movement?.name ?? movementId}`}>
        <div className="flex flex-col gap-2">
          <p className="mb-1 text-xs text-neutral-500">
            Alternativas si hoy no puedes hacer {movement?.name ?? 'este movimiento'} tal cual — el formato oficial del benchmark
            no cambia, solo anota qué haces en su lugar.
          </p>
          {options.map((option, i) => {
            const optionMovement = getMovementById(option.movementId);
            const label = option.label ?? `${option.reps ?? ''} ${optionMovement?.name ?? option.movementId}`.trim();
            return (
              <button
                key={i}
                onClick={() => applySwap(option.movementId)}
                className="rounded-lg border border-brand-border bg-white/[0.03] px-3 py-2.5 text-left text-sm font-medium text-neutral-200 transition-colors duration-200 hover:border-brand-gold hover:text-brand-gold"
              >
                {label}
              </button>
            );
          })}
          {swappedTo && (
            <button
              onClick={() => applySwap(undefined)}
              className="mt-1 text-left text-xs font-semibold text-neutral-500 transition-colors hover:text-brand-gold"
            >
              Volver a {movement?.name ?? movementId}
            </button>
          )}
        </div>
      </Modal>
    </>
  );
}

/** Bloque wod cuando el dia toca un WOD de referencia (Fran, Grace...): una tarjeta con su formato oficial y un movimiento por fila, cada uno escalable por separado. */
function BenchmarkWodCard({
  entry,
  index,
  onUpdateEntry,
}: {
  entry: SessionBlockResult;
  index?: number;
  onUpdateEntry?: (index: number, patch: Partial<SessionBlockResult>) => void;
}) {
  const benchmarkId = entry.movementId.replace('benchmark:', '');
  const wod = benchmarkWorkouts.find((w) => w.id === benchmarkId);
  if (!wod) return null;
  const cap = wodTimeCapFor({ blocks: [entry] } as unknown as DailySession, entry.wodPart ?? 1);

  return (
    <div className="py-0.5">
      <WodCategoryPill entries={[entry]} part={entry.wodPart ?? null} />
      <p className={NAME_HEADLINE}>{wod.name}</p>
      <p className="text-sm text-neutral-300">{localizeWodText(wod.format)}</p>
      {cap && <WodCapLine cap={cap} />}
      <div className="mt-2 flex flex-col divide-y divide-white/5 border-y border-white/5">
        {wod.movements.map((movementId, idx) => {
          const swappedTo = entry.benchmarkSwaps?.[movementId];
          const displayMovement = getMovementById(swappedTo ?? movementId);
          if (!displayMovement) return null;
          return (
            <div key={`${movementId}-${idx}`} className="flex items-center gap-3 py-2">
              <MovementFigureButton movementId={swappedTo ?? movementId} name={displayMovement.name} />
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-semibold text-white">{displayMovement.name}</p>
                {swappedTo && (
                  <p className="mt-0.5 text-[11px] text-neutral-400">en vez de {getMovementById(movementId)?.name}</p>
                )}
                {!swappedTo && entry.benchmarkLoads?.[movementId] ? (
                  <p className="mt-0.5 text-[11px] font-medium text-brand-neon/90">Tu carga: {fmtKgValue(entry.benchmarkLoads[movementId])} kg</p>
                ) : null}
              </div>
              {onUpdateEntry && index !== undefined && (
                <BenchmarkMovementScalingPicker
                  movementId={movementId}
                  swappedTo={swappedTo}
                  entry={entry}
                  index={index}
                  onUpdateEntry={onUpdateEntry}
                />
              )}
            </div>
          );
        })}
      </div>
      {/* Un WOD real de una programación no lleva nota fija (siempre decía lo mismo); el de referencia sí, porque explica para qué sirve. */}
      {!entry.wodCatalogId && <CoachNote text="WOD de referencia: compara tu resultado con intentos anteriores para medir tu progreso real." />}
    </div>
  );
}

/** Etiqueta de una parte de un día de doble WOD ("Parte 1 de 2"). */
function WodPartLabel({ part }: { part: 1 | 2 }) {
  return (
    <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-neutral-400">Parte {part} de 2</p>
  );
}

/** Descanso indicado entre las dos partes de un día de doble WOD (5-10 min, como en la programación original). */
function WodRestDivider() {
  return (
    <div className="my-3 flex items-center gap-3" role="separator" aria-label="Descanso entre las dos partes">
      <span className="h-px flex-1 bg-white/10" />
      <span className="flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1 text-xs font-semibold text-neutral-300">
        <Timer size={12} strokeWidth={2.5} aria-hidden />
        Descansa 5-10 min
      </span>
      <span className="h-px flex-1 bg-white/10" />
    </div>
  );
}

/**
 * `wodKind` cuyas entradas ya vienen en parejas movimiento-principal + movimiento-fijo REPETIDAS una
 * vez por ronda real (no una sola pasada que el atleta repite de memoria) — cada pareja consecutiva es
 * una ronda distinta con su propia cifra (peso que sube, o el peldaño de la escalera), así que la
 * tarjeta puede etiquetarlas sin inventar una estructura que no está en los datos. `barbellComplex`
 * queda fuera a propósito: sus 3 movimientos + peaje son UNA sola pasada que el atleta repite entera
 * las veces que diga el formato — etiquetar esas parejas como "Ronda 1/2/3" diría "3 rondas" cuando en
 * realidad son 6 o las que toquen ese día.
 */
const ROUND_LABEL_BY_KIND: Record<string, string> = {
  risingLoadInterval: 'Ronda',
  descendingLadderFiller: 'Escalón',
  ascendingLadderFiller: 'Escalón',
};

/** Bloque wod generado a medida: una unica tarjeta con el formato y los movimientos numerados en orden. */
function CustomWodCard({
  entries,
  entryIndices,
  onUpdateEntry,
  part,
}: {
  entries: SessionBlockResult[];
  entryIndices?: number[];
  onUpdateEntry?: (index: number, patch: Partial<SessionBlockResult>) => void;
  /** Parte del día de doble WOD a la que pertenece esta tarjeta; ausente en un día de un solo WOD. */
  part?: 1 | 2 | null;
}) {
  const title = entries[0]?.title;
  const format = entries[0]?.format;
  const target = entries[0]?.wodTarget;
  const roundLabel = entries[0]?.wodKind ? ROUND_LABEL_BY_KIND[entries[0].wodKind] : undefined;
  const roundSize = 2; // par movimiento-principal + movimiento-fijo, ver `ROUND_LABEL_BY_KIND`.
  // La recuperación activa se hace por rondas: la bici hasta sus metros, los cortes, y vuelta a empezar.
  const recovery = recoveryRounds(entries);
  // Un WOD real trae su texto original en la nota: de ahí salen la explicación, los tramos y los pesos que cambian de una ronda a otra.
  const original = originalWodTextOf(entries[0]?.notes);
  const explain = original ? explainWod(original) : null;
  const loads = explain ? wodRoundLoads(explain, entries.map((e) => e.loadKg)) : null;
  // Los tramos se reparten sobre las filas solo si cada línea del original es una fila (si no, van escritos en la explicación).
  const aligned = Boolean(explain) && explain!.segments.reduce((n, g) => n + g.bullets.length, 0) === entries.length;
  const grouped = aligned && explain!.segments.some((g) => g.time || g.title || g.rest);
  const nameOfEntry = (e: SessionBlockResult) => getMovementById(e.movementId)?.name ?? e.movementId;
  const cap = wodTimeCapFor({ blocks: entries } as unknown as DailySession, entries[0]?.wodPart ?? 1);

  // La carga de una fila: la de la tarjeta; la de su tramo si cambia entre tramos, o de la menor a la mayor si cambia ronda a ronda.
  const rowLoad = (entry: SessionBlockResult, idx: number) => {
    if (!entry.loadKg) return '';
    if (loads?.steps?.entry === idx) {
      const kg = loads.steps.loads.map((l) => l.kg);
      return <span className="text-neutral-500"> · {fmtKgValue(Math.min(...kg))}–{fmtKg(Math.max(...kg))}</span>;
    }
    return <span className="text-neutral-500"> · {fmtKg(loads?.byBullet[idx] ?? entry.loadKg)}</span>;
  };
  const renderRow = (entry: SessionBlockResult, idx: number) => {
        // Un movimiento que ya no esta en el catalogo se muestra con su id en vez de desaparecer de la lista
        // (antes se saltaba la fila sin avisar y el WOD parecia tener menos movimientos de los que tenia).
        const movement = getMovementById(entry.movementId) ?? { name: entry.movementId };
        return (
          <Fragment key={`${entry.movementId}-${idx}`}>
            {roundLabel && idx % roundSize === 0 && (
              <p className="pt-2 text-[11px] font-bold uppercase tracking-[0.12em] text-neutral-600 first:pt-0">
                {roundLabel} {idx / roundSize + 1}
              </p>
            )}
            {/* La fila puede partirse en dos lineas (`flex-wrap`): el nombre ocupa su linea con un ancho minimo y las
            repeticiones bajan a la de abajo, alineadas a la derecha, cuando no caben juntas. Con una escalera larga
            ("3-6-9-12-15-12-9-6-3") las reps ocupaban casi toda la fila y el nombre se quedaba sin sitio: "Power
            Clean" salia con una letra por linea. */}
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2">
              <span className="num w-4 shrink-0 text-[11px] text-neutral-600">{idx + 1}</span>
              {/* El muñeco del movimiento (si ya está dibujado): pequeño y en bucle, y al tocarlo se abre grande. */}
              <span className="self-center">
                <MovementFigureButton movementId={entry.movementId} name={movement.name} />
              </span>
              {/* Con el muñeco delante el nombre cede un poco de ancho mínimo, para que las reps y el cambio no bajen solos a otra línea. */}
              <div className={`${animationFor(entry.movementId) ? 'min-w-[6rem]' : 'min-w-[8rem]'} flex-1`}>
                {/* Sin `truncate`: en el movil "Kettlebell Swing (Russian)" o "Row (remo ergometro)" quedaban cortados con "…" y el atleta no veia que movimiento era. */}
                <p className={`${NAME_STEP} break-words`}>{movement.name}</p>
                {entry.scaledFrom && <p className="mt-0.5 text-[11px] text-neutral-400">Escalado desde {entry.scaledFrom}</p>}
              </div>
              {entry.reps && (
                <span className="num ml-auto max-w-full text-right text-sm text-neutral-300 [overflow-wrap:anywhere]">
                  {recovery ? (idx === 0 ? `${recovery.meters} m` : entry.reps.replace(/(\d)m$/, '$1 m')) : explain && entry.reps === 'máx' ? 'las que puedas' : entry.reps}
                  {rowLoad(entry, idx)}
                </span>
              )}
              {onUpdateEntry && entryIndices && (
                <ScalingPicker entry={entry} index={entryIndices[idx]} onUpdateEntry={onUpdateEntry} />
              )}
            </div>
          </Fragment>
        );
  };
  // Cada tramo del original con las filas que le tocan, en orden.
  const segmentRows: { segment: WodSegment; from: number }[] = [];
  if (grouped) explain!.segments.reduce((from, segment) => (segmentRows.push({ segment, from }), from + segment.bullets.length), 0);

  return (
    <div className="py-0.5">
      {part ? <WodPartLabel part={part} /> : null}
      <WodCategoryPill entries={entries} part={part} />
      {title && <p className={`mb-1 ${NAME_HEADLINE}`}>"{title}"</p>}
      {format && <FormatBadge format={explain ? format.split(':')[0] : format} />}
      {explain ? <WodExplainBox explain={explain} listSegments={!aligned} cap={cap} /> : cap && <div className="mb-2"><WodCapLine cap={cap} /></div>}
      {recovery && (
        <p className="mb-2 text-sm leading-snug text-neutral-300" data-testid="recovery-rounds">
          <span className="font-bold text-white">Por rondas, {recovery.minutes} min en total.</span> Haz los {entries.length} en este orden y vuelve a empezar, suave.
        </p>
      )}
      {/* Pizarra: un movimiento por línea, reps y carga alineados a la derecha con cifra tabular. */}
      <div className="flex flex-col divide-y divide-white/5 border-y border-white/5">
        {grouped
          ? segmentRows.map(({ segment, from }, i) =>
              segment.rest ? (
                <div key={i} className="flex items-center gap-3 py-2.5">
                  <span className="w-14 shrink-0 text-center text-[11px] font-extrabold tracking-wide text-neutral-400">{segment.time}</span>
                  <span className="text-sm font-bold text-good">Descanso</span>
                </div>
              ) : (
                <div key={i}>
                  {/* El tiempo o el título del tramo va encima de sus filas (no al lado): en el móvil no les quita ancho. */}
                  {(segment.time || segment.title) && (
                    <p className="pt-2.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-neutral-300">{segment.time ?? segment.title}</p>
                  )}
                  <div className={`divide-y divide-white/5 ${segment.time ? 'border-l-[3px] border-white/15 pl-2.5' : ''}`}>
                    {entries.slice(from, from + segment.bullets.length).map((e, k) => renderRow(e, from + k))}
                  </div>
                </div>
              ),
            )
          : entries.map(renderRow)}
      </div>
      {loads?.steps && <WodLoadSteps name={nameOfEntry(entries[loads.steps.entry])} loads={loads.steps.loads} steps={explain!.loadSteps} />}
      {target?.display && (
        <p className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-neutral-300">
          <Trophy size={12} strokeWidth={2.5} />
          Objetivo {target.display}
        </p>
      )}
      {original && <WodOriginalText original={original} open={!explain} />}
      {/* La nota de ritmo/objetivo del WOD vive en la pestaña Task de toda la sesión — antes salía
          siempre abierta aquí y era la que más scroll daba. */}
    </div>
  );
}

/** Etiqueta corta de pestaña para los subgrupos conocidos del calentamiento — cualquier otro subgrupo usa su propio texto tal cual. */
const WARMUP_TAB_LABEL: Record<string, string> = {
  'Específico del WOD': 'Del WOD',
  'Calentamiento de barra': 'Barra',
};

/**
 * Bloque warm up: el calentamiento trae 2-3 mini-rutinas cortas (activación general, específico del
 * WOD y, en días de programa de fuerza con oly, la barra Burgener) como subgrupos separados. En vez
 * de apilarlas todas (tarjeta larga), una pestaña por subgrupo — solo se ve una a la vez. El porqué de
 * cada movimiento (`Movement.why`) vive en la pestaña Task de toda la sesión (`SessionTaskView`), no
 * aquí — así no se duplica.
 */
function WarmupRoutineCard({ entries }: { entries: SessionBlockResult[] }) {
  const groups = groupBySubgroup(entries);
  const [activeIdx, setActiveIdx] = useState(0);
  const active = groups[activeIdx] ?? groups[0];

  return (
    <div className="py-0.5">
      {groups.length > 1 && (
        <div className="mb-3 flex gap-0.5 rounded-lg bg-white/5 p-0.5">
          {groups.map((group, gi) => (
            <button
              key={gi}
              onClick={() => setActiveIdx(gi)}
              className={`flex-1 rounded-md py-1.5 text-center text-[11px] font-semibold uppercase tracking-wide transition-colors duration-200 ${
                gi === activeIdx ? 'bg-white/10 text-white' : 'text-neutral-500 hover:text-neutral-200'
              }`}
            >
              {(group.subgroup && WARMUP_TAB_LABEL[group.subgroup]) ?? group.subgroup ?? 'Calentamiento'}
            </button>
          ))}
        </div>
      )}
      {active && (
        <div className="flex flex-col gap-2">
          {active.items.map((entry, idx) => {
            const movement = getMovementById(entry.movementId);
            if (!movement) return null;
            return (
              <div key={`${entry.movementId}-${idx}`} className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-[11px] font-bold text-neutral-300">
                  {idx + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={NAME_STEP}>{movement.name}</p>
                  {/* La dosis del calentamiento específico del WOD («5 a 36 kg · 3 a 60 kg», «2 min»): lo que hay que hacer en cada ronda. */}
                  {entry.reps && (
                    <p className="num mt-0.5 text-xs font-semibold text-neutral-300" data-testid="warmup-dose">
                      {entry.reps}
                    </p>
                  )}
                  <StandardHint standard={movement.standard} />
                </div>
                {/* Como en la vuelta a la calma: el muñeco al final de la fila, para que los nombres queden alineados. */}
                <MovementFigureButton movementId={entry.movementId} name={movement.name} />
              </div>
            );
          })}
        </div>
      )}
      {active?.items[0]?.notes && <CoachNote text={active.items[0].notes} />}
    </div>
  );
}

/** Bloque cool down: una sola rutina que se enlaza en orden, no una tarjeta por estiramiento. */
function CooldownRoutineCard({ entries }: { entries: SessionBlockResult[] }) {
  return (
    <div className="py-0.5">
      <p className="mb-3 text-xs text-neutral-500">Enlaza estos pasos en orden, sin prisa, para bajar pulsaciones.</p>
      <div className="flex flex-col gap-3">
        {entries.map((entry, idx) => {
          const movement = getMovementById(entry.movementId);
          if (!movement) return null;
          return (
            <div key={`${entry.movementId}-${idx}`} className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-[11px] font-bold text-neutral-300">
                {idx + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className={NAME_STEP}>{movement.name}</p>
                <StandardHint standard={movement.standard} />
              </div>
              {/* El muñeco va al final de la fila: no todos los estiramientos lo tienen y así los nombres quedan alineados. */}
              <MovementFigureButton movementId={entry.movementId} name={movement.name} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Bloque con pasos A/B en una sola tarjeta, no dos sueltas: el complejo de oly (primer técnico +
 * levantamiento principal) y la superserie de fuerza (levantamiento principal + A2 antagonista).
 */
function ComplexCard({
  entries,
  entryIndices,
  progress,
  setFeedbackByIndex,
  onRateSet,
}: {
  entries: SessionBlockResult[];
  entryIndices?: number[];
  progress?: MovementProgressData;
  setFeedbackByIndex?: Map<number, RpeFeedback>;
  onRateSet?: (index: number, rpe: number) => void;
}) {
  // Las entradas con `subgroup` (ej. "Calentamiento de barra" del bloque de Oly) son preparación —
  // van plegadas por defecto para que la tarjeta muestre solo el complejo de trabajo (A/B).
  const prep = entries.filter((e) => e.subgroup);
  const complex = entries.filter((e) => !e.subgroup);
  // Mismo filtro que `complex`, pero conservando el índice global de `session.blocks` de cada uno —
  // hace falta para encontrar su percepción de esfuerzo (`setFeedbackByIndex` va por ese índice).
  const complexIndices = entries.map((e, i) => ({ entry: e, index: entryIndices?.[i] })).filter((x) => !x.entry.subgroup).map((x) => x.index);
  const prepNote = prep.find((e) => e.notes)?.notes;
  const [prepOpen, setPrepOpen] = useState(false);
  // Las dos entradas de un E2MOM emparejado comparten el mismo `format` (la superserie normal nunca
  // repite formato en la segunda entrada) — se pintan juntas en vez de como dos tarjetas A/B.
  const isPairedFormat = complex.length === 2 && Boolean(complex[0].format) && complex[0].format === complex[1].format;

  return (
    <div className="py-0.5">
      <div className="flex flex-col gap-3">
        {prep.length > 0 && (
          <div>
            <button
              onClick={() => setPrepOpen((o) => !o)}
              className="flex w-full items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-400"
            >
              {prepOpen ? <ChevronDown size={13} strokeWidth={2.5} /> : <ChevronRight size={13} strokeWidth={2.5} />}
              <span className="min-w-0 truncate">{prep[0].subgroup}</span>
              <span className="shrink-0 font-normal normal-case text-neutral-600">· {prep.length}</span>
            </button>
            {prepOpen && (
              <div className="mt-2 flex flex-col gap-2">
                {prep.map((entry, idx) => {
                  const movement = getMovementById(entry.movementId);
                  if (!movement) return null;
                  return (
                    <div key={`${entry.movementId}-${idx}`} className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-[11px] font-bold text-neutral-300">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <p className={NAME_STEP}>{movement.name}</p>
                          {entry.reps && <span className="text-xs text-neutral-500">{entry.reps}</span>}
                          {entry.loadKg ? (
                            <div className="flex">
                              <LoadStat kg={entry.loadKg} movementId={entry.movementId} block={entry.block} progress={progress} />
                            </div>
                          ) : null}
                        </div>
                        <StandardHint standard={movement.standard} />
                      </div>
                    </div>
                  );
                })}
                {prepNote && <CoachNote text={prepNote} />}
              </div>
            )}
          </div>
        )}

        <div className={prep.length > 0 ? 'flex flex-col gap-3 border-t border-white/5 pt-3' : 'flex flex-col gap-3'}>
          {isPairedFormat ? (
            <PairedFormatEntry
              entries={complex}
              entryIndices={complexIndices}
              progress={progress}
              setFeedbackByIndex={setFeedbackByIndex}
              onRateSet={onRateSet}
            />
          ) : (
            complex.map((entry, idx) => {
              const movement = getMovementById(entry.movementId);
              if (!movement) return null;
              // La carga protagonista: en fuerza es el levantamiento principal (A); en oly, la entrada
              // con más carga que no sea el primer técnico ("2-3").
              const isHero = entry.block === 'strength' ? idx === 0 : idx === complexHeroIdx(complex);
              const feedbackIndex = complexIndices[idx];
              const feedback = feedbackIndex !== undefined ? setFeedbackByIndex?.get(feedbackIndex) : undefined;
              return (
                <div key={`${entry.movementId}-${idx}`} className={idx > 0 ? 'border-t border-white/5 pt-3' : ''}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-baseline gap-2">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-[11px] font-bold text-neutral-300">
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <p className={NAME_MAIN}>{entry.complex?.name ?? movement.name}</p>
                    </div>
                    {!entry.complex && <MovementFigureButton movementId={entry.movementId} name={movement.name} />}
                  </div>
                  {entry.format && (
                    <div className="ml-7 mt-1">
                      <FormatBadge format={entry.format} />
                    </div>
                  )}

                  {(entry.sets || entry.reps || entry.loadKg || entry.tempo) && (
                    <div className="ml-7 mt-2 flex flex-wrap items-center gap-y-2">
                      <SetsStat entry={entry} />
                      {entry.reps && <StatBox value={entry.reps} label="reps" />}
                      {entry.loadKg ? (
                        <LoadStat
                          kg={entry.loadKg}
                          movementId={entry.movementId}
                          block={entry.block}
                          progress={entry.complex ? undefined : progress}
                          size={isHero ? 'lg' : 'sm'}
                        />
                      ) : null}
                      {entry.tempo && <StatBox value={entry.tempo} label="tempo" />}
                      {entry.repStyle === 'touch-and-go' && (
                        <span className="pl-4">
                          <RepStyleBadge />
                        </span>
                      )}
                    </div>
                  )}
                  {entry.setPlan && entry.setPlan.length >= 2 && (
                    <div className="ml-7">
                      <SetPlanLine plan={entry.setPlan} waveSize={entry.waveSize} notation={entry.complex ? entry.reps : undefined} />
                    </div>
                  )}
                  <div className="ml-7">
                    <RestLine entry={entry} />
                    {!entry.complex && <LastTimeHint movementId={entry.movementId} block={entry.block} progress={progress} />}
                  </div>

                  {feedback && onRateSet && feedbackIndex !== undefined && (
                    <div className="ml-7 mt-2">
                      <RpeCheckIn
                        topSet={feedback.topSet}
                        loggedRpe={feedback.loggedRpe}
                        estimated1rm={feedback.estimated1rm}
                        onRate={(rpe) => onRateSet(feedbackIndex, rpe)}
                      />
                    </div>
                  )}

                  {/* La explicación de este levantamiento (volumen/intensidad/técnica) vive en la pestaña
                      Task de toda la sesión, no aquí — antes salía siempre abierta y era la que más
                      scroll daba. */}
                  {entry.complex ? <ComplexSteps steps={entry.complex.steps} className="ml-7" /> : <StandardHint standard={movement.standard} className="ml-7" />}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

/** Familia de un movimiento de oly por su id — `null` para un paso de calentamiento genérico (barra
 * vacía, rampa de carga) que no es de ninguna familia en concreto, solo pertenece a la que le toque
 * según su posición (ver `familyRuns`). */
function olyFamilyOf(movementId: string): 'snatch' | 'clean' | null {
  if (movementId.includes('snatch')) return 'snatch';
  if (movementId.includes('clean') || movementId.includes('jerk')) return 'clean';
  return null;
}

/**
 * Agrupa las entradas de oly en tramos consecutivos de la misma familia — un paso genérico (sin
 * familia propia en su id) hereda la del tramo en curso, porque siempre aparece encajado entre el
 * Burgener y el levantamiento de esa misma familia (ver `buildFridayOlyBlock`). No asume un reparto
 * fijo de cuántas entradas lleva cada tramo — solo que son consecutivas.
 */
function familyRuns(
  entries: SessionBlockResult[],
  entryIndices?: number[],
): { family: 'snatch' | 'clean'; items: SessionBlockResult[]; indices?: number[] }[] {
  const runs: { family: 'snatch' | 'clean'; items: SessionBlockResult[]; indices: number[] }[] = [];
  let current: 'snatch' | 'clean' | null = null;
  entries.forEach((entry, i) => {
    const detected = olyFamilyOf(entry.movementId);
    if (detected) current = detected;
    const family = current ?? 'snatch';
    if (runs.length === 0 || runs[runs.length - 1].family !== family) runs.push({ family, items: [], indices: [] });
    const run = runs[runs.length - 1];
    run.items.push(entry);
    if (entryIndices) run.indices.push(entryIndices[i]);
  });
  return runs.map((r) => ({ ...r, indices: entryIndices ? r.indices : undefined }));
}

const OLY_FAMILY_LABEL: Record<'snatch' | 'clean', string> = { snatch: 'Snatch', clean: 'Clean & Jerk' };

/**
 * Oly de un día que entrena las dos familias (viernes de doble WOD, ver `buildFridayOlyBlock`): en vez
 * de volcar hasta 10 entradas de golpe (2 calentamientos de barra + 4 movimientos de trabajo
 * entremezclados), se agrupan en dos tarjetas — una por familia, cada una con su propio calentamiento
 * plegado — reutilizando `ComplexCard` tal cual para cada tramo.
 */
function GroupedOlyFamiliesCard({
  entries,
  entryIndices,
  progress,
  setFeedbackByIndex,
  onRateSet,
}: {
  entries: SessionBlockResult[];
  entryIndices?: number[];
  progress?: MovementProgressData;
  setFeedbackByIndex?: Map<number, RpeFeedback>;
  onRateSet?: (index: number, rpe: number) => void;
}) {
  const runs = familyRuns(entries, entryIndices);
  return (
    <div className="flex flex-col gap-3">
      {runs.map((run, i) => (
        <div key={`${run.family}-${i}`}>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">{OLY_FAMILY_LABEL[run.family]}</p>
          <ComplexCard entries={run.items} entryIndices={run.indices} progress={progress} setFeedbackByIndex={setFeedbackByIndex} onRateSet={onRateSet} />
        </div>
      ))}
    </div>
  );
}

/**
 * Las dos entradas de un complejo con exactamente el mismo `format` (hoy solo pasa en el E2MOM
 * emparejado: el levantamiento principal + su compañero al mismo intervalo — la superserie normal
 * nunca lleva formato en la segunda entrada) se juntan en una sola cabecera con un único badge de
 * formato, en vez de dos tarjetas A/B que repiten el mismo texto. Debajo, cada movimiento en su
 * propia fila con series/reps/carga — sin letra, ya está claro por el nombre.
 */
function PairedFormatEntry({
  entries,
  entryIndices,
  progress,
  setFeedbackByIndex,
  onRateSet,
}: {
  entries: SessionBlockResult[];
  entryIndices?: (number | undefined)[];
  progress?: MovementProgressData;
  setFeedbackByIndex?: Map<number, RpeFeedback>;
  onRateSet?: (index: number, rpe: number) => void;
}) {
  const movements = entries.map((e) => getMovementById(e.movementId));
  if (movements.some((m) => !m)) return null;

  return (
    <div>
      <p className={NAME_MAIN}>{movements.map((m) => m!.name).join(' + ')}</p>
      {entries[0].format && (
        <div className="mt-1">
          <FormatBadge format={entries[0].format} />
        </div>
      )}
      <div className="mt-2 flex flex-col divide-y divide-white/5">
        {entries.map((entry, idx) => {
          const movement = movements[idx]!;
          const feedbackIndex = entryIndices?.[idx];
          const feedback = feedbackIndex !== undefined ? setFeedbackByIndex?.get(feedbackIndex) : undefined;
          return (
            <div key={entry.movementId} className="py-2">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <div className="flex min-w-0 items-center gap-2.5">
                  <MovementFigureButton movementId={entry.movementId} name={movement.name} />
                  <p className={NAME_STEP}>{movement.name}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-neutral-500">
                    {entry.sets && `${entry.sets} series`}
                    {entry.sets && entry.reps && ' · '}
                    {entry.reps && repsLabel(entry.reps)}
                  </span>
                  {entry.loadKg ? (
                    <div className="flex">
                      <LoadStat kg={entry.loadKg} movementId={entry.movementId} block={entry.block} progress={progress} />
                    </div>
                  ) : null}
                </div>
              </div>
              {feedback && onRateSet && feedbackIndex !== undefined && (
                <div className="mt-2">
                  <RpeCheckIn
                    topSet={feedback.topSet}
                    loggedRpe={feedback.loggedRpe}
                    estimated1rm={feedback.estimated1rm}
                    onRate={(rpe) => onRateSet(feedbackIndex, rpe)}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
      <LastTimeHint movementId={entries[0].movementId} block={entries[0].block} progress={progress} />
    </div>
  );
}

/** Bloque accesorio en giant set/superset: una tarjeta con los movimientos agrupados y la metodologia una sola vez. */
/** Reps "planas" (solo dígitos/comas/guiones) llevan el sufijo "reps"; "30-45 s" o "10-12/lado" van literales. */
function repsLabel(reps: string): string {
  return /^[\d,\-\s]+$/.test(reps) ? `${reps} reps` : reps;
}

function AccessoryGroupCard({ entries }: { entries: SessionBlockResult[] }) {
  // Agrupa por `format` conservando el orden (Superserie A / Superserie B / Core...): un bloque de
  // accesorio con un solo format sigue saliendo como una única tarjeta, igual que antes.
  const groups: { format?: string; notes?: string; items: SessionBlockResult[] }[] = [];
  for (const entry of entries) {
    const last = groups[groups.length - 1];
    if (last && last.format === entry.format) last.items.push(entry);
    else groups.push({ format: entry.format, notes: entry.notes, items: [entry] });
  }

  return (
    <div className="flex flex-col gap-3">
      {groups.map((group, gi) => (
        <div
          key={gi}
          className="py-0.5"
        >
          {group.format && <FormatBadge format={group.format} />}
          <div className="flex flex-col gap-2.5">
            {group.items.map((entry, idx) => {
              const movement = getMovementById(entry.movementId);
              if (!movement) return null;
              return (
                <div key={`${entry.movementId}-${idx}`} className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-[11px] font-bold text-neutral-300">
                    {idx + 1}
                  </span>
                  <MovementFigureButton movementId={entry.movementId} name={movement.name} />
                  <div>
                    <p className={NAME_STEP}>{movement.name}</p>
                    {(entry.sets || entry.reps) && (
                      <p className="text-xs text-neutral-500">
                        {entry.sets && `${entry.sets} series`}
                        {entry.sets && entry.reps && ' · '}
                        {entry.reps && repsLabel(entry.reps)}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {/* La explicación del circuito (incluido el core) vive en la pestaña Task de la sesión. */}
        </div>
      ))}
    </div>
  );
}

function EntryRow({
  entry,
  index,
  progress,
  setFeedbackByIndex,
  onRateSet,
}: {
  entry: SessionBlockResult;
  index?: number;
  progress?: MovementProgressData;
  setFeedbackByIndex?: Map<number, RpeFeedback>;
  onRateSet?: (index: number, rpe: number) => void;
}) {
  const movement = getMovementById(entry.movementId);
  if (!movement) return null;

  const isMainLift = entry.block === 'strength' || entry.block === 'oly';
  const feedback = index !== undefined ? setFeedbackByIndex?.get(index) : undefined;
  // Esta tarjeta sirve fuerza/oly de un solo levantamiento, skill y el accesorio sin format — los tres
  // bloques que la pestaña Task de la sesión ya cubre, así que su nota ya no sale aquí.
  return (
    <div className="py-0.5">
      {entry.format && <FormatBadge format={entry.format} />}
      <div className="flex items-start justify-between gap-3">
        <p className={NAME_MAIN}>{entry.complex?.name ?? movement.name}</p>
        {/* El muñeco del movimiento (si ya está dibujado); un complejo no lleva, porque es una cadena de varios. */}
        {!entry.complex && <MovementFigureButton movementId={entry.movementId} name={movement.name} />}
      </div>

      {(entry.sets || entry.reps || entry.loadKg || entry.tempo) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-y-2">
          <SetsStat entry={entry} />
          {entry.reps && <StatBox value={entry.reps} label="reps" />}
          {entry.loadKg ? (
            <LoadStat
              kg={entry.loadKg}
              movementId={entry.movementId}
              block={entry.block}
              progress={entry.complex ? undefined : progress}
              size={isMainLift ? 'lg' : 'sm'}
            />
          ) : null}
          {entry.tempo && <StatBox value={entry.tempo} label="tempo" />}
          {entry.repStyle === 'touch-and-go' && (
            <span className="pl-4">
              <RepStyleBadge />
            </span>
          )}
        </div>
      )}
      {entry.setPlan && entry.setPlan.length >= 2 && <SetPlanLine plan={entry.setPlan} waveSize={entry.waveSize} notation={entry.complex ? entry.reps : undefined} />}
      <RestLine entry={entry} />
      {!entry.complex && <LastTimeHint movementId={entry.movementId} block={entry.block} progress={progress} />}
      {feedback && onRateSet && index !== undefined && (
        <div className="mt-2">
          <RpeCheckIn
            topSet={feedback.topSet}
            loggedRpe={feedback.loggedRpe}
            estimated1rm={feedback.estimated1rm}
            onRate={(rpe) => onRateSet(index, rpe)}
          />
        </div>
      )}
      {entry.complex ? <ComplexSteps steps={entry.complex.steps} /> : <StandardHint standard={movement.standard} />}
    </div>
  );
}

interface SubgroupBucket {
  subgroup?: string;
  items: SessionBlockResult[];
}

function groupBySubgroup(results: SessionBlockResult[]): SubgroupBucket[] {
  const groups: SubgroupBucket[] = [];
  for (const entry of results) {
    const last = groups[groups.length - 1];
    if (last && last.subgroup === entry.subgroup) {
      last.items.push(entry);
    } else {
      groups.push({ subgroup: entry.subgroup, items: [entry] });
    }
  }
  return groups;
}

const editInputClass = 'rounded-lg border border-brand-border bg-brand-bg px-2 py-1 text-center text-sm text-white';

const MAX_SEARCH_RESULTS = 20;

/**
 * Buscador de movimiento en modo edicion: busca en TODO el catalogo de la app (`allMovements`), no
 * solo en el bloque actual — al editar a mano el atleta puede querer cualquier sustituto real, no
 * solo uno pensado originalmente para ese bloque. Cada resultado muestra de que bloque(s) viene, para
 * elegir con contexto.
 */
function MovementSearchPicker({ value, onSelect }: { value: string; onSelect: (movementId: string) => void }) {
  const currentMovement = getMovementById(value);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const results = open && query.trim()
    ? allMovements.filter((m) => m.name.toLowerCase().includes(query.trim().toLowerCase())).slice(0, MAX_SEARCH_RESULTS)
    : [];

  return (
    <div className="relative min-w-0 flex-1">
      <div className={`${editInputClass} flex items-center gap-1.5 text-left`}>
        <Search size={13} strokeWidth={2.5} className="shrink-0 text-neutral-500" />
        <input
          type="text"
          value={open ? query : (currentMovement?.name ?? value)}
          onFocus={() => setQuery('')}
          onChange={(e) => {
            setOpen(true);
            setQuery(e.target.value);
          }}
          onBlur={() => setOpen(false)}
          placeholder="Buscar movimiento…"
          className="min-w-0 flex-1 bg-transparent text-left text-white outline-none"
        />
      </div>
      {results.length > 0 && (
        <div className="absolute inset-x-0 top-full z-10 mt-1 max-h-56 overflow-y-auto rounded-lg border border-brand-border bg-brand-bg shadow-xl">
          {results.map((m) => (
            <button
              key={m.id}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onSelect(m.id);
                setOpen(false);
                setQuery('');
              }}
              className="flex w-full flex-col items-start px-3 py-2 text-left transition-colors duration-200 hover:bg-white/5"
            >
              <span className="text-sm font-medium text-white">{m.name}</span>
              <span className="text-[11px] uppercase tracking-wide text-neutral-500">
                {m.blocks.map((b) => BLOCK_META[b].label).join(' · ')}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Plantilla razonable para un movimiento nuevo dentro de un bloque — copia forma (series/reps/formato/subgrupo) de la fila junto a la que se añade, cambia solo el movimiento. */
function buildNewEntry(block: Block, template: SessionBlockResult | undefined): SessionBlockResult {
  const pool = getMovementsByBlock(block);
  const movementId = pool.find((m) => m.id !== template?.movementId)?.id ?? pool[0]?.id ?? template?.movementId ?? '';
  return {
    block,
    movementId,
    sets: template?.sets,
    reps: template?.reps ?? '10',
    format: template?.format,
    subgroup: template?.subgroup,
  };
}

/** Modo edicion: sustituye las tarjetas visuales por una lista uniforme con select de movimiento + inputs de series/reps/kg/formato, con añadir/quitar movimiento en los bloques que son listas simples. */
function EditableBlockEntries({
  block,
  entries,
  entryIndices,
  onUpdateEntry,
  onAddEntry,
  onRemoveEntry,
}: {
  block: Block;
  entries: SessionBlockResult[];
  entryIndices: number[];
  onUpdateEntry: (index: number, patch: Partial<SessionBlockResult>) => void;
  onAddEntry?: (newEntry: SessionBlockResult, afterIndex: number) => void;
  onRemoveEntry?: (index: number) => void;
}) {
  const isBenchmarkWod = entries.some((e) => e.movementId.startsWith('benchmark:'));
  // Un WOD de referencia es una unidad con nombre propio (formato oficial fijo) — no tiene sentido
  // "añadirle un movimiento". El calentamiento no lo pide (y ahora mismo sus filas ni se ven aqui,
  // ver el subgroup de mas abajo). El resto, complejo de fuerza/oly incluido, son listas: el numero
  // de entradas de ComplexCard/EntryRow ya es dinamico, no asume 2 exactas.
  const canAddRemove = !isBenchmarkWod && block !== 'warmup' && Boolean(onAddEntry) && Boolean(onRemoveEntry);
  const editableEntries = entries.filter((e) => !e.subgroup);
  const lastEntryIndex = entryIndices[entries.length - 1];

  return (
    <div className="flex flex-col gap-2.5">
      {entries.map((entry, i) => {
        const index = entryIndices[i];
        // Solo la preparación de barra ("Calentamiento de barra", el Burgener del complejo de oly)
        // no se edita aquí — se edita el complejo de trabajo, no el warm-up. Antes este filtro
        // saltaba CUALQUIER fila con subgrupo, lo que de paso dejaba todo el bloque de calentamiento
        // (que siempre lleva subgrupo: "Activación" / "Específico del WOD") sin poder editarse.
        if (entry.subgroup === 'Calentamiento de barra') return null;
        if (entry.movementId.startsWith('benchmark:')) {
          const benchmarkId = entry.movementId.replace('benchmark:', '');
          const wod = benchmarkWorkouts.find((w) => w.id === benchmarkId);
          return (
            <div key={index} className="flex flex-col gap-2 rounded-xl bg-brand-surfaceMuted/80 p-3">
              <select
                value={benchmarkId}
                onChange={(e) => onUpdateEntry(index, { movementId: `benchmark:${e.target.value}`, benchmarkSwaps: undefined })}
                className={`${editInputClass} text-left`}
              >
                {!wod && <option value={benchmarkId}>{benchmarkId}</option>}
                {sortedBenchmarkWorkouts.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
              {wod?.format && <p className="text-xs text-neutral-500">{localizeWodText(wod.format)}</p>}
            </div>
          );
        }

        const currentMovement = getMovementById(entry.movementId);

        return (
          <div key={index} className="flex flex-col gap-2 rounded-xl bg-brand-surfaceMuted/80 p-3">
            <div className="flex items-center gap-2">
              <MovementSearchPicker value={entry.movementId} onSelect={(movementId) => onUpdateEntry(index, { movementId })} />
              {canAddRemove && editableEntries.length > 1 && (
                <button
                  onClick={() => onRemoveEntry!(index)}
                  aria-label={`Quitar ${currentMovement?.name ?? 'movimiento'}`}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-neutral-500 transition-colors duration-200 hover:bg-bad/10 hover:text-bad"
                >
                  <Trash2 size={14} strokeWidth={2.25} />
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {entry.sets !== undefined && (
                <label className="flex items-center gap-1.5 text-xs text-neutral-400">
                  Series
                  <input
                    type="number"
                    min={1}
                    value={entry.sets}
                    onChange={(e) => onUpdateEntry(index, { sets: Number(e.target.value) })}
                    className={`${editInputClass} w-14`}
                  />
                </label>
              )}
              {entry.reps !== undefined && (
                <label className="flex items-center gap-1.5 text-xs text-neutral-400">
                  Reps
                  <input
                    type="text"
                    value={entry.reps}
                    onChange={(e) => onUpdateEntry(index, { reps: e.target.value })}
                    className={`${editInputClass} w-20`}
                  />
                </label>
              )}
              {entry.loadKg !== undefined && (
                <label className="flex items-center gap-1.5 text-xs text-neutral-400">
                  Kg
                  <input
                    type="number"
                    min={0}
                    step={2.5}
                    value={entry.loadKg}
                    onChange={(e) => onUpdateEntry(index, { loadKg: Number(e.target.value) })}
                    className={`${editInputClass} w-16`}
                  />
                </label>
              )}
              {entry.tempo && <span className="text-xs text-neutral-500">Tempo {entry.tempo}</span>}
            </div>
            <label className="flex items-center gap-1.5 text-xs text-neutral-400">
              Formato
              <input
                type="text"
                value={entry.format ?? ''}
                placeholder="p.ej. 3 rondas · For Time, Tabata 8 rondas..."
                onChange={(e) => onUpdateEntry(index, { format: e.target.value || undefined })}
                className={`${editInputClass} flex-1 text-left`}
              />
            </label>
          </div>
        );
      })}
      {canAddRemove && (
        <button
          onClick={() => onAddEntry!(buildNewEntry(block, entries[entries.length - 1]), lastEntryIndex)}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-brand-border py-2 text-xs font-semibold text-neutral-400 transition-colors duration-200 hover:border-brand-gold hover:text-brand-gold"
        >
          <Plus size={14} strokeWidth={2.5} />
          Añadir movimiento
        </button>
      )}
    </div>
  );
}

interface SessionBlockCardProps {
  block: Block;
  results: SessionBlockResult[];
  isLast: boolean;
  entryIndices?: number[];
  editable?: boolean;
  onUpdateEntry?: (index: number, patch: Partial<SessionBlockResult>) => void;
  /** Añade un movimiento nuevo al bloque, justo despues de `afterIndex` (indice global en session.blocks). No aplica a un WOD de referencia (formato oficial fijo). */
  onAddEntry?: (newEntry: SessionBlockResult, afterIndex: number) => void;
  /** Quita el movimiento en `index` (indice global en session.blocks). */
  onRemoveEntry?: (index: number) => void;
  /** Datos del atleta para el popup de progresión del movimiento (solo lectura fuera del modo edición). */
  progress?: MovementProgressData;
  /** Percepción de esfuerzo de fuerza/oly ya registrada hoy al anotar la sesión, por índice global de
   * `session.blocks` — se pinta debajo de su levantamiento (no en modo edición). */
  setFeedbackByIndex?: Map<number, RpeFeedback>;
  onRateSet?: (index: number, rpe: number) => void;
  /**
   * Modo plegable: el bloque se enseña como una fila (etiqueta + `preview` con lo esencial) y su detalle completo solo
   * al abrirlo. Lo controla quien pinta la lista (`DaySessionBlocks`). No aplica en edición.
   */
  indexMode?: { preview: ReactNode; open: boolean; onToggle: () => void; minutes?: number; done?: boolean; skipped?: boolean; strip?: ReactNode };
  /** Qué reloj abre el botón «Crono» del WOD: el de hoy (por defecto) o el de la vista previa de otro día. */
  clockScope?: ClockScope;
  /** Sin el botón del crono: la tarjeta es solo para leerla (una sesión apartada). */
  noClock?: boolean;
  /** Otro nombre para la tarjeta (el «Calentamiento del WOD»); sin él, el del bloque. */
  title?: string;
  /** Con dos tarjetas del mismo bloque, la que la distingue. */
  cardKey?: string;
}

export function SessionBlockCard({
  block,
  title,
  cardKey,
  results,
  isLast,
  entryIndices,
  editable,
  onUpdateEntry,
  onAddEntry,
  onRemoveEntry,
  progress,
  setFeedbackByIndex,
  onRateSet,
  indexMode,
  clockScope = 'main',
  noClock,
}: SessionBlockCardProps) {
  if (results.length === 0) return null;
  const asIndex = Boolean(indexMode) && !editable;
  const { label: blockLabel, Icon, accent, color } = BLOCK_META[block];
  const label = title ?? blockLabel;
  const accentClasses = ACCENT_CLASSES[accent];
  const isBenchmarkWod = block === 'wod' && results[0].movementId.startsWith('benchmark:');
  // Un dia de doble WOD trae dos partes en el mismo bloque: se pintan como dos tarjetas con el descanso en medio.
  const wodGroups = block === 'wod' ? groupWodByPart(results, entryIndices) : [];
  // Dia que entrena las dos familias de oly (viernes de doble WOD): al menos 2 movimientos de trabajo
  // (sin subgroup) de cada familia, no solo el toque ligero de 1 del cierre "Day 5" de un día normal.
  const olyFamiliesPresent =
    block === 'oly'
      ? results
          .filter((e) => !e.subgroup)
          .reduce(
            (acc, e) => {
              const fam = olyFamilyOf(e.movementId);
              if (fam) acc[fam]++;
              return acc;
            },
            { snatch: 0, clean: 0 },
          )
      : null;
  const isTwoFamilyOlyDay = Boolean(olyFamiliesPresent && olyFamiliesPresent.snatch >= 2 && olyFamiliesPresent.clean >= 2);
  // Calentamiento y vuelta a la calma son siempre los mismos pasos — el atleta ya los conoce. Se
  // pliegan por defecto para que la pantalla abra directo en lo que SÍ cambia hoy (fuerza/WOD/oly), y
  // el atleta los despliega solo si quiere repasarlos. No aplica en edición (ahí hacen falta visibles).
  const collapsible = !editable && (block === 'warmup' || block === 'cooldown');
  const [open, setOpen] = useState(false);

  return (
    // Los bloques de la sesión son una sola superficie plana: cada uno una fila separada de la anterior por una línea fina, igual
    // plegado que abierto y sea cual sea el bloque (fuerza, WOD, calentamiento…).
    // En la lista del día cada bloque es una tarjeta: su color en la tesela y la etiqueta, los minutos y un círculo de estado (✓ si ya está hecho);
    // el abierto lleva un borde de su color. En edición sigue la lista de siempre.
    <div
      data-testid={asIndex ? `block-card-${cardKey ?? block}` : undefined}
      className={
        asIndex
          ? `mb-2.5 rounded-2xl border bg-white/[0.045] px-4 transition-opacity duration-200 ${indexMode?.done && !indexMode.open ? 'opacity-60' : ''}`
          : `relative pl-4 ${isLast ? 'pb-0' : 'pb-6'}`
      }
      style={asIndex ? { borderColor: indexMode?.open ? `${color}59` : 'transparent' } : undefined}
    >
      {!asIndex && <span className={`absolute bottom-1 left-0 top-0.5 w-[3px] ${accentClasses.bar}`} />}

      <div>
        {asIndex && indexMode ? (
          <div className={`flex w-full items-center gap-2 pt-3.5 ${indexMode.open ? 'pb-2.5' : indexMode.strip ? 'pb-2.5' : 'pb-3.5'}`}>
            <button onClick={indexMode.onToggle} aria-expanded={indexMode.open} className="flex min-w-0 flex-1 items-center gap-3 text-left transition-opacity duration-200 hover:opacity-90">
              <BlockTile block={block} size={38} active={indexMode.open} />
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-extrabold uppercase tracking-[0.14em]" style={{ color: `color-mix(in srgb, ${color} 72%, rgb(var(--c-white)))` }}>
                  {label}
                </span>
                {!indexMode.open && indexMode.preview}
              </span>
            </button>
            {/* El reloj del WOD: parado no hay botón flotante; se abre desde aquí (cronómetro con el cap del WOD). */}
            {block === 'wod' && !noClock && (
              <button
                onClick={() => clockBus.open('workout', clockScope)}
                aria-label="Abrir el crono del WOD"
                title="Crono del WOD"
                className="group flex shrink-0 flex-col items-center gap-1 transition-all duration-200 active:scale-95"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full shadow-md transition-colors duration-200" style={{ backgroundColor: color, color: '#1a0b14' }}>
                  <Timer size={20} strokeWidth={2.6} aria-hidden />
                </span>
                <span className="text-[9.5px] font-bold uppercase leading-none tracking-[0.12em]" style={{ color: `color-mix(in srgb, ${color} 72%, rgb(var(--c-white)))` }}>
                  Crono
                </span>
              </button>
            )}
            <button
              onClick={indexMode.onToggle}
              aria-label={indexMode.open ? 'Cerrar el bloque' : 'Abrir el bloque'}
              aria-expanded={indexMode.open}
              className="flex shrink-0 items-center gap-2 py-1 pl-1"
            >
              {indexMode.minutes ? <span className="num text-[11px] text-neutral-500">{indexMode.minutes}'</span> : null}
              {indexMode.skipped ? (
                <span data-testid="block-skipped" aria-label="Sin hacer" className="flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 border-white/15 text-neutral-500">
                  <X size={12} strokeWidth={3} aria-hidden />
                </span>
              ) : indexMode.done ? (
                <span data-testid="block-done" className="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-good text-brand-bg">
                  <Check size={13} strokeWidth={3} aria-hidden />
                </span>
              ) : indexMode.open ? (
                <ChevronDown size={18} strokeWidth={2.25} className="rotate-180 text-neutral-500" aria-hidden />
              ) : (
                <span className="h-[22px] w-[22px] rounded-full border-2 border-white/15" aria-hidden />
              )}
            </button>
          </div>
        ) : collapsible ? (
          <button
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className={`mb-2 flex w-full items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] ${accentClasses.icon}`}
          >
            {open ? <ChevronDown size={13} strokeWidth={2.5} /> : <ChevronRight size={13} strokeWidth={2.5} />}
            <Icon size={13} strokeWidth={2.5} aria-hidden />
            {label}
            <span className="font-normal normal-case text-neutral-600">· {results.length}</span>
          </button>
        ) : (
          <p className={`mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] ${accentClasses.icon}`}>
            <Icon size={13} strokeWidth={2.5} aria-hidden />
            {label}
          </p>
        )}

        {/* Con el bloque plegado, la tira de sus movimientos (miniatura, nombre y lo que toca) bajo la cabecera. */}
        {asIndex && indexMode && !indexMode.open && indexMode.strip && <div className="pb-3.5 pl-[50px]">{indexMode.strip}</div>}

        {(asIndex ? Boolean(indexMode?.open) : !collapsible || open) && (
        <div className={asIndex ? 'pb-4 pl-[46px]' : undefined}>
        {editable && onUpdateEntry && entryIndices ? (
          wodGroups.length > 1 ? (
            // Dia de doble WOD en edicion: cada parte se edita por separado (los movimientos que se anadan o
            // quiten quedan dentro de su parte).
            <div className="flex flex-col">
              {wodGroups.map((g) => (
                <Fragment key={g.part}>
                  {g.part === 2 && <WodRestDivider />}
                  {g.part ? <WodPartLabel part={g.part} /> : null}
                  <EditableBlockEntries
                    block={block}
                    entries={g.entries}
                    entryIndices={g.indices!}
                    onUpdateEntry={onUpdateEntry}
                    onAddEntry={onAddEntry}
                    onRemoveEntry={onRemoveEntry}
                  />
                </Fragment>
              ))}
            </div>
          ) : (
            <EditableBlockEntries
              block={block}
              entries={results}
              entryIndices={entryIndices}
              onUpdateEntry={onUpdateEntry}
              onAddEntry={onAddEntry}
              onRemoveEntry={onRemoveEntry}
            />
          )
        ) : block === 'wod' ? (
          wodGroups.length > 1 ? (
            <div className="flex flex-col">
              {wodGroups.map((g) => (
                <Fragment key={g.part}>
                  {g.part === 2 && <WodRestDivider />}
                  {g.entries[0].movementId.startsWith('benchmark:') ? (
                    // Una parte puede ser un WOD de programacion servido como tarjeta (Mayhem, CompTrain, Invictus…).
                    <>
                      {g.part ? <WodPartLabel part={g.part} /> : null}
                      <BenchmarkWodCard entry={g.entries[0]} index={g.indices?.[0]} onUpdateEntry={onUpdateEntry} />
                    </>
                  ) : (
                    <CustomWodCard entries={g.entries} entryIndices={g.indices} onUpdateEntry={onUpdateEntry} part={g.part} />
                  )}
                </Fragment>
              ))}
            </div>
          ) : isBenchmarkWod ? (
            <BenchmarkWodCard entry={results[0]} index={entryIndices?.[0]} onUpdateEntry={onUpdateEntry} />
          ) : (
            <CustomWodCard entries={results} entryIndices={entryIndices} onUpdateEntry={onUpdateEntry} />
          )
        ) : block === 'cooldown' ? (
          <CooldownRoutineCard entries={results} />
        ) : block === 'warmup' ? (
          <WarmupRoutineCard entries={results} />
        ) : isTwoFamilyOlyDay ? (
          <GroupedOlyFamiliesCard
            entries={results}
            entryIndices={entryIndices}
            progress={progress}
            setFeedbackByIndex={setFeedbackByIndex}
            onRateSet={onRateSet}
          />
        ) : (block === 'oly' || block === 'strength') && results.length > 1 ? (
          <ComplexCard
            entries={results}
            entryIndices={entryIndices}
            progress={progress}
            setFeedbackByIndex={setFeedbackByIndex}
            onRateSet={onRateSet}
          />
        ) : block === 'accessory' && results[0]?.format ? (
          <AccessoryGroupCard entries={results} />
        ) : (
          <div className="flex flex-col gap-3">
            {groupBySubgroup(results).map((group, gi) => (
              <div key={gi} className="flex flex-col gap-2">
                {group.subgroup && (
                  <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{group.subgroup}</p>
                )}
                {group.items.map((entry, idx) => (
                  <EntryRow
                    key={`${entry.movementId}-${idx}`}
                    entry={entry}
                    index={entryIndices?.[results.indexOf(entry)]}
                    progress={progress}
                    setFeedbackByIndex={setFeedbackByIndex}
                    onRateSet={onRateSet}
                  />
                ))}
              </div>
            ))}
          </div>
        )}
        </div>
        )}
      </div>
    </div>
  );
}
