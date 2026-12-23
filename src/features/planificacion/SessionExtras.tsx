import { useState } from 'react';
import { Plus } from 'lucide-react';
import type { AthleteProfile, DailySession, DayWorkout, MobilityLogEntry, SessionHistoryEntry } from '../../data/athlete/types';
import { describeMoves } from '../../engine/workoutMoves';
import { buildDayEnergy, workoutName } from '../dashboard/dayEnergy';
import { removeMobilityEntry, removeWorkoutEntry, saveMobilityEntry, saveWorkoutEntry } from '../dashboard/workoutStore';
import { WorkoutSheet } from '../dashboard/WorkoutSheet';
import { Modal } from '../shell/Modal';
import { toast } from '../../lib/toast';

/**
 * El final de la pestaña Sesión: «Añadir entreno», siempre en el mismo sitio (haya o no sesión, esté empezada o cerrada), y lo que se haya añadido hoy
 * (desde aquí o desde el Dashboard), cada cosa en su tarjeta con lo que restó. El gasto sale de la misma cuenta que las filas del Dashboard. Desde aquí
 * la sesión de hoy no se rehace: es la que tienes delante.
 */
export function SessionExtras({
  profile,
  history,
  session,
  todayIso,
  closed,
  onProfile,
  onTime,
}: {
  profile: AthleteProfile;
  history: SessionHistoryEntry[];
  /** La sesión de hoy; null si hoy no hay. */
  session: DailySession | null;
  todayIso: string;
  /** La sesión de hoy ya está registrada. */
  closed: boolean;
  /** El perfil recién guardado, para refrescar la pantalla. */
  onProfile: (profile: AthleteProfile) => void;
  /** Cronometrar este entreno (pulso y recuperación). */
  onTime: (name: string) => void;
}) {
  const [sheet, setSheet] = useState<{ editing: DayWorkout | null } | null>(null);
  const workouts = (profile.workouts ?? []).filter((w) => w.date === todayIso);
  const mobility = (profile.mobilityLog ?? []).filter((m) => m.date === todayIso);
  const added = workouts.length + mobility.length;
  /** Con la sesión por hacer, se dice que esto se suma aparte y no la sustituye. */
  const pending = !closed && session !== null && !session.isRestDay;

  const energyOf = (next: AthleteProfile) => buildDayEnergy({ profile: next, history, dateIso: todayIso, morning: null, session });
  const day = energyOf(profile);
  const costOf = (draft: DayWorkout) => energyOf({ ...profile, workouts: [...(profile.workouts ?? []).filter((w) => w.id !== draft.id), draft] }).items.find((i) => i.workoutId === draft.id)?.cost ?? 0;
  const gainOf = (draft: MobilityLogEntry) => energyOf({ ...profile, mobilityLog: [...(profile.mobilityLog ?? []).filter((m) => m.id !== draft.id), draft] }).items.find((i) => i.mobilityId === draft.id)?.gain ?? 0;

  const close = () => setSheet(null);
  const remove = (run: () => { profile: AthleteProfile; undo: (() => AthleteProfile) | null }, message: string) => {
    const { profile: next, undo } = run();
    onProfile(next);
    close();
    toast.show(message, undo ? { action: { label: 'Deshacer', run: () => onProfile(undo()) } } : {});
  };

  return (
    <section className="flex flex-col gap-2" aria-label="Entrenos añadidos hoy" data-testid="session-extras">
      {workouts.map((w) => {
        const cost = day.items.find((i) => i.workoutId === w.id)?.cost;
        const detail = [describeMoves(w.moves), w.wod].filter(Boolean);
        return (
          <article key={w.id} className="rounded-2xl border border-white/[0.08] border-l-4 border-l-warn bg-white/[0.03] p-3" data-testid="session-extra">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white">{workoutName(w)}</p>
                <p className="text-[11px] text-neutral-400">
                  {w.minutes} min · esfuerzo {w.rpe}
                </p>
              </div>
              {cost !== undefined && (
                <p className="num shrink-0 text-[15px] font-bold text-warn" data-testid="session-extra-cost">
                  −{cost} %
                </p>
              )}
            </div>
            {detail.length > 0 && <p className="mt-1.5 whitespace-pre-line text-xs text-neutral-300">{detail.join('\n')}</p>}
            <div className="mt-2 flex justify-end gap-4 text-xs font-semibold">
              <button type="button" onClick={() => setSheet({ editing: w })} className="py-1 text-neutral-300 underline underline-offset-4">
                Corregir
              </button>
              <button type="button" onClick={() => remove(() => removeWorkoutEntry(todayIso, w.id, true), 'Entreno borrado')} className="py-1 text-bad underline underline-offset-4">
                Borrar
              </button>
            </div>
          </article>
        );
      })}
      {mobility.map((m) => (
        <article key={m.id} className="flex items-center gap-3 rounded-2xl border border-white/[0.08] border-l-4 border-l-good bg-white/[0.03] p-3" data-testid="session-extra-mobility">
          <p className="flex-1 text-sm font-semibold text-white">
            Movilidad <span className="text-[11px] font-normal text-neutral-400">· {m.minutes} min</span>
          </p>
          <button type="button" onClick={() => remove(() => removeMobilityEntry(todayIso, m.id), 'Movilidad borrada')} className="py-1 text-xs font-semibold text-bad underline underline-offset-4">
            Borrar
          </button>
        </article>
      ))}
      <button
        type="button"
        onClick={() => setSheet({ editing: null })}
        className="flex items-center justify-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10"
        data-testid="session-add-workout"
      >
        <Plus size={16} strokeWidth={2.5} aria-hidden="true" />
        {added > 0 ? 'Añadir otro entreno' : 'Añadir entreno'}
      </button>
      {pending && <p className="text-center text-[11px] text-neutral-500">Se suma aparte: tu sesión de hoy sigue pendiente.</p>}

      {sheet && (
        <Modal open onClose={close} title={sheet.editing ? 'Corregir entreno' : 'Añadir entreno'}>
          <WorkoutSheet
            dateIso={todayIso}
            editing={sheet.editing}
            costOf={costOf}
            gainOf={gainOf}
            onSave={(w) => {
              onProfile(saveWorkoutEntry(todayIso, w, true));
              close();
              toast.show(sheet.editing ? 'Entreno corregido' : 'Entreno añadido');
            }}
            onDelete={(id) => remove(() => removeWorkoutEntry(todayIso, id, true), 'Entreno borrado')}
            onSaveMobility={(m) => {
              onProfile(saveMobilityEntry(todayIso, m));
              close();
              toast.show('Movilidad añadida');
            }}
            onDeleteMobility={(id) => remove(() => removeMobilityEntry(todayIso, id), 'Movilidad borrada')}
            onTime={(name) => {
              close();
              onTime(name);
            }}
          />
        </Modal>
      )}
    </section>
  );
}
