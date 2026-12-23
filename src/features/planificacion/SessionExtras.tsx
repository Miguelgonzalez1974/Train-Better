import { useEffect, useState, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import type { AthleteProfile, DailySession, DayWorkout, MobilityLogEntry, SessionHistoryEntry } from '../../data/athlete/types';
import { describeMove } from '../../engine/workoutMoves';
import { buildDayEnergy, hourOf, workoutName } from '../dashboard/dayEnergy';
import { removeMobilityEntry, removeWorkoutEntry, saveMobilityEntry, saveWorkoutEntry } from '../dashboard/workoutStore';
import { WorkoutSheet } from '../dashboard/WorkoutSheet';
import { Modal } from '../shell/Modal';
import { toast } from '../../lib/toast';
import { isLegacyOther, removeLegacyOther } from './skipStore';

type Sheet = { editing: DayWorkout | null; mobility?: MobilityLogEntry };

/** Una cosa hecha por tu cuenta: qué fue, a qué hora y cuánto, lo que restó o sumó, y sus dos botones. */
function OwnCard({ title, detail, value, tone, lines = [], onEdit, onDelete, testId }: { title: string; detail: string; value?: ReactNode; tone: 'warn' | 'good'; lines?: string[]; onEdit?: () => void; onDelete: () => void; testId: string }) {
  return (
    <article className={`rounded-2xl border border-white/[0.08] border-l-4 bg-white/[0.03] p-3 ${tone === 'warn' ? 'border-l-warn' : 'border-l-good'}`} data-testid={testId}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-white">{title}</p>
          <p className="text-[11px] text-neutral-400">{detail}</p>
        </div>
        {value}
      </div>
      {lines.length > 0 && <p className="mt-1.5 whitespace-pre-line text-xs text-neutral-300">{lines.join('\n')}</p>}
      <div className="mt-2 flex justify-end gap-4 text-xs font-semibold">
        {onEdit && (
          <button type="button" onClick={onEdit} className="min-h-9 text-neutral-300 underline underline-offset-4">
            Corregir
          </button>
        )}
        <button type="button" onClick={onDelete} className="min-h-9 text-bad underline underline-offset-4">
          Borrar
        </button>
      </div>
    </article>
  );
}

/**
 * «Actividades», la otra mitad de la pestaña Sesión: todo lo que haces fuera del plan, tantas veces como quieras y ordenado por hora, cada cosa
 * con su «Corregir» y su «Borrar». El gasto sale de la misma cuenta que las filas del Dashboard. La sesión del plan no se rehace desde aquí.
 */
export function SessionExtras({
  profile,
  history,
  session,
  todayIso,
  startAdding = false,
  onStartedAdding,
  onProfile,
  onReload,
  onTime,
}: {
  profile: AthleteProfile;
  history: SessionHistoryEntry[];
  /** La sesión de hoy; null si hoy no hay. */
  session: DailySession | null;
  todayIso: string;
  /** Abrir ya la hoja de añadir (se llega desde «Hice otra cosa»). */
  startAdding?: boolean;
  onStartedAdding?: () => void;
  /** El perfil recién guardado, para refrescar la pantalla. */
  onProfile: (profile: AthleteProfile) => void;
  /** Ha cambiado el registro o la sesión de hoy: releer todo. */
  onReload: () => void;
  /** Cronometrar este entreno (pulso y recuperación). */
  onTime: (name: string) => void;
}) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  useEffect(() => {
    if (!startAdding) return;
    setSheet({ editing: null });
    onStartedAdding?.();
  }, [startAdding, onStartedAdding]);

  const workouts = (profile.workouts ?? []).filter((w) => w.date === todayIso);
  const mobility = (profile.mobilityLog ?? []).filter((m) => m.date === todayIso);
  /** Lo apuntado con el antiguo «Hice otra cosa», que ocupaba el sitio de la sesión. */
  const legacy = isLegacyOther(session) ? session : null;
  const legacyEntry = legacy ? history.find((h) => h.date === todayIso) : undefined;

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
  const removeLegacy = () => {
    const undo = removeLegacyOther(todayIso);
    onReload();
    toast.show('Borrado', {
      action: {
        label: 'Deshacer',
        run: () => {
          undo();
          onReload();
        },
      },
    });
  };

  const cost = (value: number | undefined) =>
    value !== undefined && (
      <p className="num shrink-0 text-[15px] font-bold text-warn" data-testid="session-extra-cost">
        −{value} %
      </p>
    );
  const cards: { key: string; hour: number; node: ReactNode }[] = [
    ...workouts.map((w) => ({
      key: w.id,
      hour: hourOf(w.time) ?? 24,
      node: (
        <OwnCard
          title={workoutName(w)}
          detail={[w.time, `${w.minutes} min`, `esfuerzo ${w.rpe}`].filter(Boolean).join(' · ')}
          value={cost(day.items.find((i) => i.workoutId === w.id)?.cost)}
          tone="warn"
          lines={[...(w.moves ?? []).map(describeMove), ...(w.wod ? [w.wod] : [])]}
          onEdit={() => setSheet({ editing: w })}
          onDelete={() => remove(() => removeWorkoutEntry(todayIso, w.id, true), 'Actividad borrada')}
          testId="session-extra"
        />
      ),
    })),
    ...mobility.map((m) => ({
      key: m.id,
      hour: hourOf(m.time) ?? 24,
      node: <OwnCard title="Movilidad" detail={[m.time, `${m.minutes} min`].filter(Boolean).join(' · ')} tone="good" onEdit={() => setSheet({ editing: null, mobility: m })} onDelete={() => remove(() => removeMobilityEntry(todayIso, m.id), 'Movilidad borrada')} testId="session-extra-mobility" />,
    })),
    ...(legacy
      ? [
          {
            key: 'legacy',
            hour: hourOf(legacyEntry?.closedAt) ?? 24,
            node: (
              <OwnCard
                title={legacy.customTitle || 'Otra cosa'}
                detail={legacyEntry ? `${legacyEntry.durationMin} min · esfuerzo ${legacyEntry.rpe}` : 'Sin registrar'}
                value={legacyEntry ? cost(day.items.find((i) => i.id === 'sesion')?.cost) : undefined}
                tone="warn"
                lines={legacy.customNote ? [legacy.customNote] : []}
                onDelete={removeLegacy}
                testId="session-legacy"
              />
            ),
          },
        ]
      : []),
  ].sort((a, b) => a.hour - b.hour);

  return (
    <section className="flex flex-col gap-2" aria-label="Lo que has hecho por tu cuenta" data-testid="session-extras">
      {cards.length === 0 && <p className="px-1 text-sm text-neutral-400">Aquí va lo que hagas fuera del plan: correr, fuerza, estiramientos… tantas veces como quieras.</p>}
      {cards.map((c) => (
        <div key={c.key} className="contents">
          {c.node}
        </div>
      ))}
      <button
        type="button"
        onClick={() => setSheet({ editing: null })}
        className="flex items-center justify-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10"
        data-testid="session-add-workout"
      >
        <Plus size={16} strokeWidth={2.5} aria-hidden="true" />
        {cards.length > 0 ? 'Añadir otra actividad' : 'Añadir actividad'}
      </button>

      {sheet && (
        <Modal open onClose={close} title={sheet.editing ? 'Corregir actividad' : sheet.mobility ? 'Corregir movilidad' : 'Añadir actividad'}>
          <WorkoutSheet
            dateIso={todayIso}
            editing={sheet.editing}
            mobility={sheet.mobility}
            costOf={costOf}
            gainOf={gainOf}
            onSave={(w) => {
              onProfile(saveWorkoutEntry(todayIso, w, true));
              close();
              toast.show(sheet.editing ? 'Actividad corregida' : 'Actividad añadida');
            }}
            onDelete={(id) => remove(() => removeWorkoutEntry(todayIso, id, true), 'Actividad borrada')}
            onSaveMobility={(m) => {
              onProfile(saveMobilityEntry(todayIso, m));
              close();
              toast.show(sheet.mobility ? 'Movilidad corregida' : 'Movilidad añadida');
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
