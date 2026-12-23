import { useState } from 'react';
import { Minus, Plus, Timer, Trash2 } from 'lucide-react';
import type { DayWorkout, MobilityLogEntry, WorkoutKind, WorkoutMove } from '../../data/athlete/types';
import { cleanMove } from '../../engine/workoutMoves';
import { clockTime } from '../../engine/energy';
import { OTHER_KINDS, otherKindInfo } from '../planificacion/otherActivity';
import { RpePicker } from '../planificacion/SessionFeelFields';
import { workoutName } from './dayEnergy';
import { otherClockMinutes, readOtherClock } from '../../lib/otherClock';
import { athleteRepository } from '../../data/athlete/athleteRepository';
import { heartForClock, rpeFromHeart } from '../../engine/heartEffort';
import { HeartEffortCard } from '../planificacion/HeartEffortCard';
import { WorkoutMoves } from './WorkoutMoves';

type SheetKind = WorkoutKind | 'movilidad';

/** Lo que propone la duración de una movilidad añadida a mano. */
const MOBILITY_MINUTES = 15;
const usualMinutes = (kind: SheetKind) => (kind === 'movilidad' ? MOBILITY_MINUTES : otherKindInfo(kind).minutes);

/**
 * «Añadir entreno»: qué fue y cómo de duro, y el botón dice lo que restará. La duración viene puesta según el tipo y solo se toca si ese día fue
 * muy distinto; la hora no se pregunta. La movilidad solo pide la duración, y suma. Con algo ya guardado sirve para corregirlo o borrarlo.
 */
export function WorkoutSheet({
  dateIso,
  editing,
  mobility,
  costOf,
  gainOf,
  onSave,
  onDelete,
  onSaveMobility,
  onDeleteMobility,
  onTime,
}: {
  dateIso: string;
  /** El entreno que se corrige; sin él, uno nuevo. */
  editing: DayWorkout | null;
  /** La movilidad que se corrige. */
  mobility?: MobilityLogEntry;
  /** Lo que restaría de energía el entreno tal como está. */
  costOf: (draft: DayWorkout) => number;
  /** Lo que sumaría la movilidad tal como está (con el tope del día). */
  gainOf: (draft: MobilityLogEntry) => number;
  onSave: (workout: DayWorkout) => void;
  onDelete: (id: string) => void;
  onSaveMobility: (entry: MobilityLogEntry) => void;
  onDeleteMobility: (id: string) => void;
  /** Cronometrar este entreno (pulso y recuperación): cierra la hoja y abre el crono con ese nombre. Solo al añadir uno de hoy. */
  onTime?: (name: string) => void;
}) {
  // Lo que se acaba de cronometrar como otra cosa (hoy): el tipo y la duración salen ya puestos.
  const timed = editing || mobility ? null : readOtherClock(dateIso);
  const timedKind = timed ? OTHER_KINDS.find((k) => workoutName({ kind: k.id }) === timed.name)?.id : undefined;
  const [kind, setKind] = useState<SheetKind>(mobility ? 'movilidad' : (editing?.kind ?? timedKind ?? (timed ? 'otro' : 'clase')));
  const [name, setName] = useState(editing?.name ?? (timed && !timedKind ? timed.name : ''));
  const [minutes, setMinutes] = useState(mobility?.minutes ?? editing?.minutes ?? otherClockMinutes(timed) ?? otherKindInfo('clase').minutes);
  const [rpe, setRpe] = useState(editing?.rpe ?? 5);
  // El pulso de lo que se acaba de cronometrar y, si se acepta su sugerencia, el RPE que había puesto el atleta.
  const [heartRecord] = useState(() => heartForClock(athleteRepository.getProfile().wodHeartLog, timed));
  const [usedHeart, setUsedHeart] = useState<{ self: number } | null>(null);
  const heartRpe = heartRecord ? (rpeFromHeart(heartRecord)?.rpe ?? null) : null;
  const [changing, setChanging] = useState(false);
  const [moves, setMoves] = useState<WorkoutMove[]>(editing?.moves ?? []);
  const [wod, setWod] = useState(editing?.wod ?? '');
  /** La hora de inicio puesta a mano (vacía = la de un entreno que acaba ahora). */
  const [clock, setClock] = useState(mobility?.time ?? editing?.time ?? '');
  // Si no has elegido tipo y empiezas a contar movimientos, es fuerza libre (no una clase): el tipo cambia solo la primera vez.
  const [pickedKind, setPickedKind] = useState(false);
  const [openedAt] = useState(() => Date.now());
  const [newId] = useState(() => `w-${dateIso}-${openedAt.toString(36)}`);

  const usual = minutes === usualMinutes(kind);
  // La movilidad se ofrece al añadir (antes de «Otro»); un entreno guardado no se convierte en movilidad ni al revés.
  const kinds: SheetKind[] = mobility ? [] : OTHER_KINDS.flatMap((k): SheetKind[] => (k.id === 'otro' && !editing ? ['movilidad', k.id] : [k.id]));

  function pickKind(next: SheetKind) {
    // La duración sigue al tipo mientras sea la habitual; la que hayas puesto tú no se pisa.
    if (usual) setMinutes(usualMinutes(next));
    setKind(next);
    setPickedKind(true);
  }

  function changeMoves(next: WorkoutMove[]) {
    if (!editing && !pickedKind && moves.length === 0 && next.length > 0 && kind === 'clase') {
      if (usual) setMinutes(usualMinutes('fuerza'));
      setKind('fuerza');
    }
    setMoves(next);
  }

  const chips = kinds.length > 0 && (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Qué entreno">
      {kinds.map((k) => (
        <button
          key={k}
          type="button"
          role="radio"
          aria-checked={kind === k}
          onClick={() => pickKind(k)}
          className={`rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${kind === k ? 'border-white bg-white text-brand-bg' : 'border-white/15 text-neutral-300 hover:bg-white/5'}`}
        >
          {k === 'movilidad' ? 'Movilidad' : workoutName({ kind: k })}
        </button>
      ))}
    </div>
  );
  const stepper = (
    <span className="flex items-center gap-1">
      <button type="button" aria-label="Menos minutos" onClick={() => setMinutes((m) => Math.max(5, m - 5))} className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/[0.07] text-white hover:bg-white/10">
        <Minus size={16} />
      </button>
      <button type="button" aria-label="Más minutos" onClick={() => setMinutes((m) => Math.min(300, m + 5))} className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/[0.07] text-white hover:bg-white/10">
        <Plus size={16} />
      </button>
    </span>
  );
  /** La hora solo sirve para ordenar lo del día (mañana, tarde, noche). Una movilidad antigua sin hora se queda sin ella si no se toca. */
  const startTime = clock || (mobility ? '' : clockTime(new Date(openedAt - minutes * 60_000)));
  const timeRow = (
    <label className="flex min-h-11 items-center justify-between gap-3 text-[13px] text-neutral-300">
      Hora de inicio
      <input type="time" value={startTime} onChange={(e) => setClock(e.target.value)} className="num rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white [color-scheme:dark]" data-testid="workout-clock" />
    </label>
  );
  const primary = 'num w-full rounded-xl bg-brand-orange px-4 py-3 text-sm font-semibold text-black shadow-md shadow-brand-orange/20 transition-colors duration-200 hover:bg-brand-orange-dark';
  const remove = (label: string, run: () => void) => (
    <button type="button" onClick={run} className="flex items-center justify-center gap-1.5 self-center text-xs font-semibold text-bad" data-testid="workout-delete">
      <Trash2 size={13} aria-hidden="true" />
      {label}
    </button>
  );

  if (kind === 'movilidad') {
    const entry: MobilityLogEntry = { id: mobility?.id ?? `mov-${newId}`, date: dateIso, ...(startTime ? { time: startTime } : {}), purpose: mobility?.purpose ?? 'movilidad', zones: mobility?.zones ?? [], minutes, exercises: mobility?.exercises ?? 0 };
    const gain = gainOf(entry);
    return (
      <div className="flex flex-col gap-4" data-testid="workout-sheet">
        {chips}
        <div className="flex min-h-11 items-center justify-between gap-3 border-t border-white/[0.08] pt-3">
          <span className="text-[13px] text-neutral-300" data-testid="workout-minutes">
            Duración: <span className="num font-semibold text-white">{minutes} min</span>
          </span>
          {stepper}
        </div>
        {timeRow}
        {gain === 0 && <p className="text-xs text-neutral-500">Por hoy ya no suma más: has llegado al tope.</p>}
        <button type="button" onClick={() => onSaveMobility(entry)} className={primary} data-testid="workout-save">
          {mobility ? 'Guardar' : 'Añadir'} · +{gain} % de energía
        </button>
        {mobility && remove('Borrar esta movilidad', () => onDeleteMobility(mobility.id))}
      </div>
    );
  }

  // El nombre solo se pregunta en «Otro»; el que ya tuviera un entreno guardado se conserva mientras no cambie de tipo.
  const keptName = kind === 'otro' ? name.trim() : editing?.kind === kind ? (editing.name ?? '') : '';
  const time = startTime;
  const cleanMoves = moves.map(cleanMove).filter((m): m is WorkoutMove => m !== null);
  const draft: DayWorkout = { id: editing?.id ?? newId, date: dateIso, time, kind, ...(keptName ? { name: keptName } : {}), minutes, rpe, ...(cleanMoves.length > 0 ? { moves: cleanMoves } : {}), ...(wod.trim() ? { wod: wod.trim() } : {}), ...(usedHeart && heartRpe === rpe && usedHeart.self !== rpe ? { rpeSelf: usedHeart.self } : {}) };
  const cost = costOf(draft);

  return (
    <div className="flex flex-col gap-4" data-testid="workout-sheet">
      {chips}
      {kind === 'otro' && (
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="¿Qué fue? (opcional)"
          aria-label="Nombre del entreno"
          maxLength={40}
          className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm text-white placeholder:text-neutral-500"
        />
      )}
      <WorkoutMoves moves={moves} onChange={changeMoves} dateIso={dateIso} editingId={editing?.id} />
      <label className="flex flex-col gap-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-500">WOD (opcional)</span>
        <textarea
          value={wod}
          onChange={(e) => setWod(e.target.value)}
          rows={3}
          maxLength={600}
          placeholder={'Escríbelo como quieras: «AMRAP 10: 10 wall balls, 10 cal remo · 6 rondas»'}
          data-testid="workout-wod"
          className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm text-white placeholder:text-neutral-500"
        />
      </label>
      <div>
        <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-500">Cómo de duro</span>
        <RpePicker value={rpe} onChange={setRpe} />
      </div>
      {!editing && (
        <HeartEffortCard
          record={heartRecord}
          rpe={rpe}
          onUse={(next) => {
            setUsedHeart((u) => u ?? { self: rpe });
            setRpe(next);
          }}
        />
      )}
      <div className="flex min-h-11 items-center justify-between gap-3 border-t border-white/[0.08] pt-3">
        <span className="text-[13px] text-neutral-300" data-testid="workout-minutes">
          {usual ? 'Duración habitual' : 'Duración'}: <span className="num font-semibold text-white">{minutes} min</span>
        </span>
        {changing ? (
          stepper
        ) : (
          <button type="button" onClick={() => setChanging(true)} className="py-2 text-[13px] font-semibold text-neutral-300 underline underline-offset-4" data-testid="workout-change-minutes">
            Cambiar
          </button>
        )}
      </div>
      {timeRow}
      {onTime && !editing && (
        <button
          type="button"
          onClick={() => onTime(keptName || workoutName({ kind }))}
          className="flex items-center justify-center gap-2 rounded-xl border border-white/15 px-4 py-3 text-sm font-semibold text-white hover:bg-white/5"
          data-testid="workout-time"
        >
          <Timer size={16} strokeWidth={2.5} aria-hidden="true" />
          Cronometrarlo (pulso y recuperación)
        </button>
      )}
      <button type="button" onClick={() => onSave(draft)} className={primary} data-testid="workout-save">
        {editing ? 'Guardar' : 'Añadir'} · {cost > 0 ? '−' : ''}
        {cost} % de energía
      </button>
      {editing && remove('Borrar esta actividad', () => onDelete(editing.id))}
    </div>
  );
}
