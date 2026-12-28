import { Fragment, useEffect, useState } from 'react';
import { NotebookPen, Brain } from 'lucide-react';
import type { Block } from '../../data/movements/types';
import type { DailySession, SessionBlockResult, SkippedPart, WodResult } from '../../data/athlete/types';
import { freeWodText } from './freeWod';
import { SessionBlockCard, type RpeFeedback } from './SessionBlockCard';
import { BlockPreview } from './BlockPreview';
import { buildTaskSections, SessionTaskView } from './SessionTaskView';
import type { MovementProgressData } from './LoadStat';
import { EmphasisTag } from './ProfileEmphasis';
import { WodDoneLine } from './WodDoneLine';
import { WorkDoneList } from './WorkDoneList';
import type { WorkDoneLine } from './workDoneLines';
import type { WodDoneInfo } from '../../engine/wodDone';
import type { ClockScope } from '../../lib/clockState';
import { liftSummary, noteForLifts } from '../../engine/addedLifts';
import { resolveMovementDisplayName } from '../../data/movements';
import { estimateBlockMinutes } from '../../lib/sessionDuration';
import { sessionBus } from '../../lib/sessionBus';
import { BlockStrip, stripItems } from './BlockStrip';
import { STRENGTH_WARMUP_SUBGROUP, WOD_WARMUP_SUBGROUP } from '../../engine/warmupSubgroups';
import { readWarmed, saveWarmed } from './FolderTabs';

export const BLOCK_ORDER: Block[] = ['warmup', 'strength', 'wod', 'oly', 'accessory', 'skill', 'cooldown'];
/** En un día de test de nivel el WOD (el test) va antes de la fuerza. */
const TEST_BLOCK_ORDER: Block[] = ['warmup', 'wod', 'strength', 'oly', 'accessory', 'skill', 'cooldown'];
export function blockOrderOf(session: Pick<DailySession, 'levelTest' | 'planLabel' | 'blocks'>): Block[] {
  // La temporada escribe su propio orden (p. ej. el oly antes en los días pesados): se respeta el de la sesión.
  if (session.planLabel) {
    const own = [...new Set(session.blocks.map((b) => b.block))].filter((b) => b !== 'cooldown');
    return [...own, ...BLOCK_ORDER.filter((b) => b !== 'cooldown' && !own.includes(b)), 'cooldown'];
  }
  return session.levelTest ? TEST_BLOCK_ORDER : BLOCK_ORDER;
}

/** Una tarjeta del día: un tipo de bloque, o el calentamiento de la fuerza o del WOD, que van aparte justo antes de lo suyo. */
export interface BlockGroup {
  key: string;
  block: Block;
  title?: string;
  results: SessionBlockResult[];
  entryIndices: number[];
}

/** Las tarjetas del día en orden, cada una con sus entradas y la posición de cada una en `session.blocks`. */
export function blockGroupsOf(session: Pick<DailySession, 'levelTest' | 'planLabel' | 'blocks'>): BlockGroup[] {
  const groupOf = (key: string, block: Block, keep: (e: SessionBlockResult) => boolean, title?: string): BlockGroup => {
    const own = session.blocks.map((entry, index) => ({ entry, index })).filter(({ entry }) => entry.block === block && keep(entry));
    return { key, block, ...(title ? { title } : {}), results: own.map((w) => w.entry), entryIndices: own.map((w) => w.index) };
  };
  // Una sesión ya guardada (empezada, cambiada o registrada) no se rehace: trae la rampa del WOD dentro del general, con sus dosis.
  const hasWod = session.blocks.some((b) => b.block === 'wod');
  const forWod = (e: SessionBlockResult) => e.subgroup === WOD_WARMUP_SUBGROUP || (hasWod && e.subgroup === 'Específico del WOD' && e.reps !== undefined);
  // Sin fuerza ese día, su ejercicio de activación se queda en el general.
  const hasStrength = session.blocks.some((b) => b.block === 'strength');
  const forLift = (e: SessionBlockResult) => hasStrength && e.subgroup === STRENGTH_WARMUP_SUBGROUP;
  const order = blockOrderOf(session);
  const groups = order.map((block) => groupOf(block, block, block === 'warmup' ? (e) => !forWod(e) && !forLift(e) : () => true));
  const before = (block: Block, group: BlockGroup) => {
    const at = groups.findIndex((g) => g.key === block);
    groups.splice(at < 0 ? groups.length : at, 0, group);
  };
  before('wod', groupOf('wod-warmup', 'warmup', forWod, WOD_WARMUP_SUBGROUP));
  before('strength', groupOf('strength-warmup', 'warmup', forLift, STRENGTH_WARMUP_SUBGROUP));
  return groups.filter((g) => g.results.length > 0);
}

/**
 * Qué bloques están hechos: con la sesión cerrada, todos; en marcha, la fuerza y el oly con series anotadas y el WOD con su resultado.
 * El calentamiento y la vuelta a la calma no se anotan sueltos, así que solo cuentan como hechos al cerrar.
 */
export function blockDoneMap(
  session: DailySession,
  { completed, workDone, wodDone, skipped }: { completed?: boolean; workDone?: Partial<Record<'strength' | 'oly', WorkDoneLine[]>>; wodDone?: Partial<Record<1 | 2, WodDoneInfo>>; skipped?: SkippedPart[] },
): Partial<Record<Block, boolean>> {
  const out: Partial<Record<Block, boolean>> = {};
  const skippedSet = skippedBlocks(session, skipped);
  for (const { block } of session.blocks) {
    out[block] = Boolean(
      !skippedSet.has(block) &&
      (completed ||
        ((block === 'strength' || block === 'oly') && (workDone?.[block]?.length ?? 0) > 0) ||
        (block === 'wod' && wodDone && Object.keys(wodDone).length > 0)),
    );
  }
  return out;
}

/**
 * Los bloques que, al cerrar la sesión, se marcaron como «No» (y por eso no cuentan como hechos aunque la sesión esté cerrada). Un WOD solo
 * cuenta como no hecho si se saltaron todas sus partes (en un doble WOD, una sola parte saltada deja el bloque como hecho a medias).
 */
export function skippedBlocks(session: DailySession, skipped: SkippedPart[] | undefined): Set<Block> {
  const out = new Set<Block>();
  // Un accesorio con todas las series desmarcadas al anotar (0 series hechas en cada ejercicio) tampoco se hizo, aunque no se pulsara «No he hecho ninguno».
  const accessories = session.blocks.filter((b) => b.block === 'accessory');
  if (accessories.length > 0 && accessories.every((b) => b.loggedSets === 0)) out.add('accessory');
  if (!skipped || skipped.length === 0) return out;
  for (const p of skipped) if (p.block !== 'wod') out.add(p.block);
  const parts = new Set(session.blocks.filter((b) => b.block === 'wod').map((b) => b.wodPart ?? 1));
  if (parts.size > 0 && [...parts].every((part) => skipped.some((p) => p.block === 'wod' && (p.part ?? 1) === part))) out.add('wod');
  return out;
}

interface DaySessionBlocksProps {
  session: DailySession;
  editable?: boolean;
  onUpdateEntry?: (index: number, patch: Partial<SessionBlockResult>) => void;
  onAddEntry?: (newEntry: SessionBlockResult, afterIndex: number) => void;
  onRemoveEntry?: (index: number) => void;
  /** Datos del atleta para el popup de progresión del movimiento (tocar la carga de una serie de fuerza/oly). */
  progress?: MovementProgressData;
  /** Percepción de esfuerzo de fuerza/oly ya registrada hoy al anotar la sesión, por índice global de
   * `session.blocks` — `SessionBlockCard` la pinta debajo del levantamiento al que pertenece. */
  setFeedbackByIndex?: Map<number, RpeFeedback>;
  onRateSet?: (index: number, rpe: number) => void;
  /** Al cambiar de día, abrir el bloque principal (fuerza, oly o WOD) y dejar el resto plegado. Una sesión ya hecha entra toda plegada. */
  autoOpenMain?: boolean;
  /** Qué reloj abre el «Crono» del WOD: el de hoy (por defecto) o el de la vista previa de otro día (`WeekStrip`). */
  clockScope?: ClockScope;
  /** El resultado de cada parte del WOD si la sesión ya está hecha: se enseña como una línea al pie de la tarjeta del WOD. */
  wodDone?: Partial<Record<1 | 2, WodDoneInfo>>;
  /** Lo hecho de verdad en fuerza y oly (series anotadas), bajo cada bloque: en una sesión en marcha o ya cerrada. */
  workDone?: Partial<Record<'strength' | 'oly', WorkDoneLine[]>>;
  /** Lo anotado de un día propio («Clase de CrossFit», «Running»…): esfuerzo y minutos, para que se vea que quedaron guardados. */
  logged?: { rpe: number; durationMin: number; wod?: WodResult } | null;
  /** La sesión ya está cerrada: todos sus bloques cuentan como hechos, salvo los que se marcaron como «No» al cerrarla. */
  completed?: boolean;
  /** Las partes que no se hicieron (`SessionHistoryEntry.skipped`): salen como «Sin hacer» en vez de hechas. */
  skipped?: SkippedPart[];
  /** Sin el botón del crono del WOD (la sesión solo se enseña). */
  noClock?: boolean;
}

/** Agrupa session.blocks por BLOCK_ORDER y renderiza una SessionBlockCard por bloque presente ese dia. */
export function DaySessionBlocks({
  session,
  editable,
  onUpdateEntry,
  onAddEntry,
  onRemoveEntry,
  progress,
  setFeedbackByIndex,
  onRateSet,
  autoOpenMain = false,
  clockScope,
  wodDone,
  workDone,
  logged,
  completed,
  skipped,
  noClock,
}: DaySessionBlocksProps) {
  // "Sesión" (los bloques de siempre) vs "Task" (el porqué de cada parte del entreno, todo junto y en
  // orden) — se reinicia a "Sesión" al cambiar de día para no quedarse en Task de un día anterior.
  const [tab, setTab] = useState<'session' | 'task'>('session');
  // Las tarjetas en las que ya has tocado «Ya he calentado» hoy.
  const [warmed, setWarmed] = useState<string[]>(() => readWarmed(session.date));
  // Todo plegado por defecto: un bloque abierto a la vez (al abrir otro se cierra el anterior), o todos con "Abrir todo".
  const [openBlocks, setOpenBlocks] = useState<Set<string>>(new Set());
  const mainBlock = ((session.levelTest ? (['wod'] as Block[]) : (['strength', 'oly', 'wod'] as Block[])).find((b) => session.blocks.some((x) => x.block === b)));
  useEffect(() => {
    setTab('session');
    setWarmed(readWarmed(session.date));
    setOpenBlocks(new Set(autoOpenMain && mainBlock ? [mainBlock] : []));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.date]);

  // «Empezar» de la barra de abajo: abre el primer bloque de la sesión y lo trae a la vista.
  useEffect(
    () =>
      sessionBus.onStart(() => {
        const first = blockOrderOf(session).find((b) => session.blocks.some((x) => x.block === b));
        if (!first) return;
        setOpenBlocks(new Set([first]));
        window.setTimeout(() => document.querySelector(`[data-testid="block-card-${first}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [session],
  );

  if (session.source === 'custom') {
    return (
      <div className="card flex flex-col gap-2 p-4">
        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-brand-gold">
          <NotebookPen size={14} strokeWidth={2.25} />
          Tu sesión
        </div>
        {session.customTitle && <p className="text-base font-semibold text-white">{session.customTitle}</p>}
        {logged && (
          <p className="text-sm font-semibold text-white" data-testid="custom-logged">
            Esfuerzo {logged.rpe} de 10 · {logged.durationMin} min
          </p>
        )}
        {logged?.wod && (
          <p className="flex items-baseline justify-between gap-3 rounded-xl bg-white/5 px-3 py-2" data-testid="custom-wod-result">
            <span className="text-xs text-neutral-400">{freeWodText(logged.wod).label}</span>
            <span className="num text-xl font-bold text-white">{freeWodText(logged.wod).value}</span>
          </p>
        )}
        {session.customNote && <p className="whitespace-pre-wrap text-sm text-neutral-300">{session.blocks.length > 0 ? noteForLifts(session.customNote) : session.customNote}</p>}
        {session.blocks.length > 0 && (
          <ul className="mt-1 flex flex-col gap-1 border-t border-brand-border pt-2" data-testid="custom-lifts">
            {session.blocks.map((b) => (
              <li key={b.movementId} className="flex justify-between gap-3 text-sm">
                <span className="font-semibold text-white">{resolveMovementDisplayName(b.movementId)}</span>
                <span className="shrink-0 text-neutral-400">{liftSummary(b)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  const groups = blockGroupsOf(session);
  // En la lista del día, el calentamiento de la fuerza y el del WOD van en una pestaña de su tarjeta; al editar siguen en las suyas.
  const warmupFor = (key: string) => (!editable && groups.some((g) => g.key === key) ? groups.find((g) => g.key === `${key}-warmup`) : undefined);
  const inCards = [warmupFor('strength'), warmupFor('wod')];
  const blocksWithResults = groups.filter((g) => !inCards.includes(g));

  // Task no tiene sentido en edición (ahí se necesitan los bloques para poder tocarlos) ni si hoy no
  // hay ninguna nota de las que se sacaron de la tarjeta — en ese caso ni se muestra el interruptor.
  const taskSections = editable ? [] : buildTaskSections(session);
  const minutes = estimateBlockMinutes(session);
  const done = blockDoneMap(session, { completed, workDone, wodDone, skipped });
  const skippedSet = skippedBlocks(session, skipped);
  const showingTask = tab === 'task' && taskSections.length > 0;

  return (
    <div className="flex flex-col">
      {!editable && taskSections.length > 0 && (
        <div className="mb-3 flex gap-0.5 rounded-lg bg-white/5 p-0.5">
          <button
            onClick={() => setTab('session')}
            className={`flex-1 rounded-md py-1.5 text-center text-[11px] font-semibold uppercase tracking-wide transition-colors duration-200 ${
              tab === 'session' ? 'bg-white/10 text-white' : 'text-neutral-500 hover:text-neutral-200'
            }`}
          >
            Sesión
          </button>
          <button
            onClick={() => setTab('task')}
            className={`flex flex-1 items-center justify-center gap-1 rounded-md py-1.5 text-center text-[11px] font-semibold uppercase tracking-wide transition-colors duration-200 ${
              tab === 'task' ? 'bg-white/10 text-white' : 'text-neutral-500 hover:text-neutral-200'
            }`}
          >
            <Brain size={12} strokeWidth={2.5} />
            Notas
          </button>
        </div>
      )}
      {showingTask ? (
        <SessionTaskView sections={taskSections} />
      ) : !editable ? (
        <div className="flex flex-col">
          <button
            onClick={() => setOpenBlocks(openBlocks.size === blocksWithResults.length ? new Set() : new Set(blocksWithResults.map((g) => g.key)))}
            className="mb-2 ml-auto block text-[11px] font-medium text-neutral-500 transition-colors duration-200 hover:text-neutral-300"
          >
            {openBlocks.size === blocksWithResults.length ? 'Cerrar todo' : 'Abrir todo'}
          </button>
          {blocksWithResults.map(({ key, block, title, results, entryIndices }) => (
            <Fragment key={key}>
            <SessionBlockCard
              // Cada día empieza con sus pestañas sin elegir.
              key={`${session.date}-${key}`}
              extraWarmup={warmupFor(key)?.results}
              warmed={warmed.includes(key) || Boolean(done[block])}
              onWarmed={() => {
                const next = [...new Set([...warmed, key])];
                setWarmed(next);
                saveWarmed(session.date, next);
              }}
              block={block}
              title={title}
              cardKey={key}
              results={results}
              entryIndices={entryIndices}
              isLast={false}
              progress={progress}
              setFeedbackByIndex={setFeedbackByIndex}
              onRateSet={onRateSet}
              onUpdateEntry={onUpdateEntry}
              clockScope={clockScope}
              noClock={noClock}
              indexMode={{
                preview: <BlockPreview block={block} results={results} progress={progress} />,
                strip: stripItems(block, results).length > 0 ? <BlockStrip block={block} results={results} /> : undefined,
                open: openBlocks.has(key),
                // El calentamiento partido en dos reparte sus minutos (1,5 por ejercicio, como en `sessionDuration`).
                minutes:
                  block === 'warmup'
                    ? Math.max(1, Math.round(results.length * 1.5))
                    : // Fuerza y WOD suman lo que se tarda en calentarlos.
                      (minutes[block] ?? 0) + Math.round((warmupFor(key)?.results.length ?? 0) * 1.5),
                done: done[block],
                skipped: skippedSet.has(block),
                onToggle: () =>
                  setOpenBlocks((prev) => {
                    if (prev.has(key)) {
                      const next = new Set(prev);
                      next.delete(key);
                      return next;
                    }
                    return new Set([key]);
                  }),
              }}
            />
            {(block === 'strength' || block === 'oly' || block === 'wod' || block === 'accessory') && session.profileEmphasis?.blocks[block] && (
              <EmphasisTag label={session.profileEmphasis.blocks[block]!.label} why={session.profileEmphasis.blocks[block]!.why} />
            )}
            {(block === 'strength' || block === 'oly') && workDone?.[block] && workDone[block]!.length > 0 && <WorkDoneList lines={workDone[block]!} />}
            {block === 'wod' &&
              wodDone &&
              ([1, 2] as const).filter((p) => wodDone[p]).map((p, _i, shown) => <WodDoneLine key={p} info={wodDone[p]!} label={shown.length > 1 ? `Parte ${p}` : undefined} />)}
            </Fragment>
          ))}
        </div>
      ) : (
        blocksWithResults.map(({ key, block, title, results, entryIndices }, index) => (
          <SessionBlockCard
            key={key}
            block={block}
            title={title}
            results={results}
            entryIndices={entryIndices}
            isLast={index === blocksWithResults.length - 1}
            editable={editable}
            onUpdateEntry={onUpdateEntry}
            onAddEntry={onAddEntry}
            onRemoveEntry={onRemoveEntry}
            progress={progress}
            setFeedbackByIndex={setFeedbackByIndex}
            onRateSet={onRateSet}
          />
        ))
      )}
    </div>
  );
}
