import { useMemo, useState, type ReactNode } from 'react';
import { BedDouble, ChevronRight, Dumbbell, EyeOff, Footprints, PersonStanding, Play, Plus, Undo2, type LucideIcon } from 'lucide-react';
import { athleteRepository } from '../../data/athlete/athleteRepository';
import type { AthleteProfile, DayWorkout, Goal, MobilityLogEntry, SessionHistoryEntry } from '../../data/athlete/types';
import { confirmSheet } from '../../lib/confirmSheet';
import { toast } from '../../lib/toast';
import { describeMoves } from '../../engine/workoutMoves';
import { otherKindInfo } from '../planificacion/otherActivity';
import { isLegacyOther, removeLegacyOther } from '../planificacion/skipStore';
import { PastDayDeck } from '../planificacion/PastDayDeck';
import { plannedForPastDate } from '../planificacion/weekDays';
import { Modal } from '../shell/Modal';

/** Una línea de la hoja: icono de color, título con su línea pequeña y lo que se puede hacer a la derecha. */
function SheetRow({ icon: Icon, tone, title, subtitle, onOpen, children, testId }: { icon: LucideIcon; tone: string; title: string; subtitle?: string; onOpen?: () => void; children?: ReactNode; testId?: string }) {
  const body = (
    <>
      <span className={`flex h-9 w-9 flex-none items-center justify-center rounded-lg ${tone}`}>
        <Icon size={18} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block text-sm font-semibold text-white">{title}</span>
        {subtitle && <span className="block text-xs text-neutral-400">{subtitle}</span>}
      </span>
    </>
  );
  const box = 'flex items-center gap-3 rounded-xl bg-white/[0.05] px-3 py-2.5';
  if (onOpen && !children) {
    return (
      <button type="button" onClick={onOpen} className={`${box} w-full transition-colors hover:bg-white/[0.08]`} data-testid={testId}>
        {body}
        <ChevronRight size={16} className="flex-none text-neutral-600" aria-hidden="true" />
      </button>
    );
  }
  return (
    <div className={box} data-testid={testId}>
      {body}
      {children}
    </div>
  );
}

const small = 'flex-none rounded-lg border border-white/10 px-2.5 py-1.5 text-xs font-semibold text-neutral-200 transition-colors hover:bg-white/[0.08]';
const smallBad = 'flex-none rounded-lg border border-bad/30 px-2.5 py-1.5 text-xs font-semibold text-bad transition-colors hover:bg-bad/10';
const primary = 'flex-none rounded-lg bg-brand-orange px-3 py-1.5 text-sm font-semibold text-black transition-colors hover:bg-brand-orange-dark';

export interface DaySheetProps {
  dayIso: string;
  todayIso: string;
  profile: AthleteProfile;
  history: SessionHistoryEntry[];
  goals: Goal[];
  /** El registro de sesión de ese día, si lo hay. */
  entry: SessionHistoryEntry | undefined;
  /** Los entrenos añadidos a mano ese día. */
  workouts: DayWorkout[];
  /** La movilidad apuntada ese día. */
  mobility: MobilityLogEntry[];
  restMarked: boolean;
  /** Esfuerzo (0-100) del día, si se entrenó. */
  effort: number | null;
  /** Hoy: la sesión de recuperación está pendiente y se puede dejar de lado (o ya se dejó). */
  recovery?: { skipped: boolean };
  onClose: () => void;
  /** Se cambió el historial o el perfil (borrar, anotar): el padre vuelve a leerlos. */
  onChanged: () => void;
  onStart: () => void;
  onViewDone: () => void;
  onAddOther: () => void;
  onEditWorkout: (id: string) => void;
  onDeleteWorkout: (id: string) => void;
  onEditMobility: (id: string) => void;
  onDeleteMobility: (id: string) => void;
  onRest: (on: boolean) => void;
  onSkipRecovery?: () => void;
  onRestoreRecovery?: () => void;
}

/** «Sábado 12 dic» (con «Hoy · » delante si es hoy). */
function titleOf(dayIso: string, todayIso: string): string {
  const d = new Date(`${dayIso}T12:00:00`);
  const text = d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' }).replace('.', '');
  const cap = text.charAt(0).toUpperCase() + text.slice(1);
  return dayIso === todayIso ? `Hoy · ${text}` : cap;
}

/**
 * La hoja del día: una sola puerta para lo que pasó (o va a pasar) en un día, hoy o pasado. Arriba lo que ya está apuntado (con corregir y borrar) y debajo
 * lo que se puede añadir: la sesión prevista, otra cosa o un descanso. Sustituye a «Añadir entreno», «Hoy no entreno», «Registrar este día», «Hice otra
 * cosa» y «Descansé este día». Si se borra lo único que había en un día pasado, pregunta qué fue ese día.
 */
export function DaySheet(props: DaySheetProps) {
  const { dayIso, todayIso, profile, history, goals, entry, workouts, mobility, restMarked, effort, recovery, onClose, onChanged } = props;
  const isToday = dayIso === todayIso;
  const isPast = dayIso < todayIso;
  const [logging, setLogging] = useState(false);
  // Se ha borrado algo con la hoja abierta: si el día se queda vacío, se pregunta qué fue.
  const [touched, setTouched] = useState(false);
  const hasAnything = Boolean(entry) || workouts.length > 0 || mobility.length > 0;
  const empty = !hasAnything && !restMarked;
  const canRegister = isPast && !entry && workouts.length === 0;
  const planned = useMemo(
    () => (canRegister ? plannedForPastDate(profile, history, goals, new Date(`${dayIso}T12:00:00`)) : null),
    [canRegister, profile, history, goals, dayIso],
  );

  const deleteSession = async () => {
    if (!entry) return;
    const ok = await confirmSheet({
      title: `¿Borrar la sesión del ${entry.date}?`,
      body: 'Se borra del historial y de tus días entrenados. Podrás volver a registrarla desde el aviso.',
      confirmLabel: 'Borrar sesión',
      danger: true,
    });
    if (!ok) return;
    // Lo apuntado hoy como «otra cosa» ocupaba el sitio de la sesión: se borra entero, texto incluido.
    if (isToday && isLegacyOther(athleteRepository.getCachedSession(todayIso))) {
      const undo = removeLegacyOther(todayIso);
      setTouched(true);
      onChanged();
      toast.show('Borrado', {
        action: {
          label: 'Deshacer',
          run: () => {
            undo();
            onChanged();
          },
        },
      });
      return;
    }
    const snapshot = athleteRepository.snapshotDay(entry.date);
    athleteRepository.deleteHistoryEntry(entry.date);
    setTouched(true);
    onChanged();
    toast.show('Sesión borrada', {
      action: {
        label: 'Volver a registrar',
        run: () => {
          if (!athleteRepository.restoreDay(snapshot)) toast.show('Ese día ya tiene otro registro: no se ha tocado', { tone: 'warn' });
          onChanged();
        },
      },
    });
  };

  const chip = restMarked && !hasAnything ? { text: 'Descanso elegido', cls: 'bg-white/10 text-neutral-200' } : hasAnything ? { text: effort !== null ? `Hecho · esfuerzo ${effort}` : 'Hecho', cls: 'bg-good/15 text-good' } : isToday ? { text: 'Por hacer', cls: 'bg-info/15 text-info' } : { text: 'Sin registrar', cls: 'bg-bad/15 text-bad' };

  return (
    <>
      {logging && (
        <PastDayDeck
          dateIso={dayIso}
          planned={planned}
          onClose={() => setLogging(false)}
          onSaved={() => {
            setLogging(false);
            onChanged();
            onClose();
          }}
        />
      )}
      <Modal open={!logging} onClose={onClose} title={titleOf(dayIso, todayIso)}>
        <div className="flex flex-col gap-3" data-testid="day-sheet">
          <div>
            <span className={`inline-flex rounded-md px-2 py-1 text-xs font-semibold ${chip.cls}`} data-testid="day-sheet-state">
              {chip.text}
            </span>
          </div>

          {touched && empty && isPast && (
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3" data-testid="day-sheet-after-delete">
              <p className="text-sm text-neutral-200">El día se ha quedado sin nada apuntado. ¿Qué fue?</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className={small} onClick={() => props.onRest(true)}>
                  Fue descanso
                </button>
                <button type="button" className={small} onClick={onClose}>
                  Dejarlo sin registrar
                </button>
              </div>
            </div>
          )}

          {hasAnything || restMarked ? (
            <section className="flex flex-col gap-2">
              <p className="px-1 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">Apuntado</p>
              {entry && (
                <SheetRow icon={Dumbbell} tone="bg-info/15 text-info" title="Sesión" subtitle={[entry.durationMin ? `${entry.durationMin} min` : null, entry.rpe ? `RPE ${entry.rpe}` : null].filter(Boolean).join(' · ') || undefined} testId="day-sheet-session">
                  <button type="button" className={small} onClick={props.onViewDone}>
                    Ver
                  </button>
                  <button type="button" className={smallBad} onClick={deleteSession}>
                    Borrar
                  </button>
                </SheetRow>
              )}
              {workouts.map((w) => (
                <SheetRow key={w.id} icon={Footprints} tone="bg-warn/15 text-warn" title={w.name?.trim() || otherKindInfo(w.kind).title} subtitle={[`${w.minutes} min · RPE ${w.rpe}`, describeMoves(w.moves), w.wod?.replace(/\s*\n\s*/g, ' / ')].filter(Boolean).join(' · ')} testId="day-sheet-workout">
                  <button type="button" className={small} onClick={() => props.onEditWorkout(w.id)}>
                    Corregir
                  </button>
                  <button
                    type="button"
                    className={smallBad}
                    onClick={() => {
                      setTouched(true);
                      props.onDeleteWorkout(w.id);
                    }}
                  >
                    Borrar
                  </button>
                </SheetRow>
              ))}
              {mobility.map((m) => (
                <SheetRow key={m.id} icon={PersonStanding} tone="bg-good/15 text-good" title="Movilidad" subtitle={`${m.minutes} min`} testId="day-sheet-mobility">
                  <button type="button" className={small} onClick={() => props.onEditMobility(m.id)}>
                    Corregir
                  </button>
                  <button
                    type="button"
                    className={smallBad}
                    onClick={() => {
                      setTouched(true);
                      props.onDeleteMobility(m.id);
                    }}
                  >
                    Borrar
                  </button>
                </SheetRow>
              ))}
              {restMarked && (
                <SheetRow icon={BedDouble} tone="bg-white/10 text-neutral-300" title="Descanso elegido" testId="day-sheet-rest">
                  <button type="button" className={small} onClick={() => props.onRest(false)}>
                    Quitar
                  </button>
                </SheetRow>
              )}
            </section>
          ) : null}

          <section className="flex flex-col gap-2">
            <p className="px-1 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">{hasAnything || restMarked ? 'Añadir' : '¿Qué hiciste?'}</p>
            {isToday && !entry && (
              <SheetRow icon={Play} tone="bg-info/15 text-info" title="Empezar la sesión" subtitle="Te lleva a la pestaña Sesión" testId="day-sheet-start">
                <button type="button" className={primary} onClick={props.onStart}>
                  Empezar
                </button>
              </SheetRow>
            )}
            {planned && canRegister && (
              <SheetRow icon={Dumbbell} tone="bg-info/15 text-info" title="La sesión prevista" subtitle="Se anota con las tarjetas de la sesión" testId="day-sheet-planned">
                <button type="button" className={primary} onClick={() => setLogging(true)}>
                  Registrar
                </button>
              </SheetRow>
            )}
            <SheetRow icon={Plus} tone="bg-warn/15 text-warn" title="Otra actividad" subtitle="Clase, running, fuerza… con sus movimientos, minutos y RPE" onOpen={props.onAddOther} testId="day-sheet-other" />
            {!hasAnything && !restMarked && (
              <SheetRow icon={BedDouble} tone="bg-white/10 text-neutral-300" title={isToday ? 'Hoy descanso' : 'Descansé'} subtitle={isToday ? 'Marca el día como descanso y suma energía' : 'Cuenta como descanso, no resta'} onOpen={() => props.onRest(true)} testId="day-sheet-rest-add" />
            )}
            {isToday && recovery && !recovery.skipped && props.onSkipRecovery && (
              <SheetRow icon={EyeOff} tone="bg-white/10 text-neutral-300" title="Hoy no hago la sesión" subtitle="Sin tocar la energía. Se puede deshacer" onOpen={props.onSkipRecovery} testId="day-sheet-skip" />
            )}
            {isToday && recovery?.skipped && props.onRestoreRecovery && (
              <SheetRow icon={Undo2} tone="bg-white/10 text-neutral-300" title="Volver a poner la sesión" subtitle="La sesión de recuperación vuelve a «Tu día»" onOpen={props.onRestoreRecovery} testId="day-sheet-unskip" />
            )}
          </section>

          <button type="button" onClick={onClose} className="self-center px-3 py-1.5 text-sm text-neutral-400 hover:text-white">
            Cerrar
          </button>
        </div>
      </Modal>
    </>
  );
}
