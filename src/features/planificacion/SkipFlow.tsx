import { useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { AthleteProfile, DailySession, DayWorkout, MobilityLogEntry, SessionHistoryEntry } from '../../data/athlete/types';
import { buildDayEnergy } from '../dashboard/dayEnergy';
import { saveMobilityEntry, saveWorkoutEntry } from '../dashboard/workoutStore';
import { WorkoutSheet } from '../dashboard/WorkoutSheet';
import { Modal } from '../shell/Modal';
import { toast } from '../../lib/toast';
import { dayLabel } from '../../lib/sessionMove';
import { movePlanFor, restoreSkipped, skipToday, unmarkSkipRest } from './skipStore';

const choice = 'flex items-center justify-center gap-1.5 rounded-full border px-3 py-3 text-sm font-semibold transition-colors';

/**
 * «No voy a hacerla»: primero qué pasa con la sesión de hoy (a mañana o se queda sin hacer) y si has entrenado otra cosa; si es que sí, se anota
 * con la misma hoja que «Añadir entreno». Nada se guarda hasta el final. Sin una sesión por hacer va directo a anotar.
 */
export function SkipFlow({
  profile,
  history,
  planned,
  todayIso,
  onChanged,
  onClose,
  onTime,
}: {
  profile: AthleteProfile;
  history: SessionHistoryEntry[];
  /** La sesión de hoy que se va a saltar; null = no hay ninguna, solo se anota lo hecho. */
  planned: DailySession | null;
  todayIso: string;
  /** Se ha guardado algo: refrescar la pantalla. */
  onChanged: () => void;
  onClose: () => void;
  onTime: (name: string) => void;
}) {
  const plan = useMemo(() => (planned ? movePlanFor(todayIso, planned) : null), [planned, todayIso]);
  const [move, setMove] = useState(plan !== null);
  const [logging, setLogging] = useState(planned === null);

  const energyOf = (next: AthleteProfile) => buildDayEnergy({ profile: next, history, dateIso: todayIso, morning: null, session: planned });
  const costOf = (draft: DayWorkout) => energyOf({ ...profile, workouts: [...(profile.workouts ?? []).filter((w) => w.id !== draft.id), draft] }).items.find((i) => i.workoutId === draft.id)?.cost ?? 0;
  const gainOf = (draft: MobilityLogEntry) => energyOf({ ...profile, mobilityLog: [...(profile.mobilityLog ?? []).filter((m) => m.id !== draft.id), draft] }).items.find((i) => i.mobilityId === draft.id)?.gain ?? 0;

  /** Aparta la sesión (si la hay) y avisa, con «Deshacer». `after` guarda lo que se hizo en su lugar. */
  const finish = (after?: () => void) => {
    const moved = planned ? skipToday(todayIso, planned, move).moved : false;
    if (after) {
      if (planned) unmarkSkipRest(todayIso);
      after();
    }
    onChanged();
    onClose();
    if (!planned) toast.show('Entreno añadido');
    else {
      toast.show(moved ? 'La sesión de hoy pasa a mañana' : 'La sesión de hoy queda sin hacer', {
        action: {
          label: 'Deshacer',
          run: () => {
            if (restoreSkipped(todayIso)) onChanged();
          },
        },
      });
    }
  };

  if (logging) {
    return (
      <Modal open onClose={onClose} title="Lo que has hecho">
        <WorkoutSheet
          dateIso={todayIso}
          editing={null}
          costOf={costOf}
          gainOf={gainOf}
          onSave={(w) => finish(() => saveWorkoutEntry(todayIso, w, true))}
          onDelete={onClose}
          onSaveMobility={(m) => finish(() => saveMobilityEntry(todayIso, m))}
          onDeleteMobility={onClose}
          onTime={(name) => {
            onClose();
            onTime(name);
          }}
        />
      </Modal>
    );
  }

  const tomorrowRows = plan?.rows.map((r) => `${dayLabel(r.date, todayIso).replace(/^./, (c) => c.toUpperCase())}: ${r.before} → ${r.after}`) ?? [];
  return (
    <Modal open onClose={onClose} title="Hoy no haces la sesión">
      <div className="flex flex-col gap-4" data-testid="skip-sheet">
        <div>
          <p className="mb-1.5 text-xs text-neutral-400">¿Qué hago con ella?</p>
          {plan ? (
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Qué hago con la sesión">
              <button type="button" role="radio" aria-checked={move} onClick={() => setMove(true)} className={`${choice} ${move ? 'border-good bg-good/10 text-good' : 'border-white/15 text-neutral-300'}`} data-testid="skip-move">
                <ArrowRight size={15} aria-hidden="true" /> A mañana
              </button>
              <button type="button" role="radio" aria-checked={!move} onClick={() => setMove(false)} className={`${choice} ${!move ? 'border-good bg-good/10 text-good' : 'border-white/15 text-neutral-300'}`} data-testid="skip-drop">
                Se queda sin hacer
              </button>
            </div>
          ) : (
            <p className="text-sm text-neutral-200">Se queda sin hacer (esta semana no hay hueco para pasarla a mañana).</p>
          )}
          {plan && move && (
            <ul className="mt-2 flex flex-col gap-0.5 text-[11px] text-neutral-500" data-testid="skip-preview">
              {tomorrowRows.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <p className="mb-1.5 text-xs text-neutral-400">¿Has entrenado otra cosa?</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setLogging(true)} className={`${choice} border-brand-orange bg-brand-orange text-black`} data-testid="skip-log">
              Sí, anotarlo
            </button>
            <button type="button" onClick={() => finish()} className={`${choice} border-white/15 text-neutral-200`} data-testid="skip-nothing">
              No, nada
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

/** El día ya apartado, en la pestaña Sesión: qué pasó con la sesión y el botón para recuperarla. */
export function SkippedCard({ session, todayIso, onChanged }: { session: DailySession; todayIso: string; onChanged: () => void }) {
  const moved = session.skipped?.moved;
  return (
    <div className="card flex flex-col gap-3 p-4" data-testid="skipped-card">
      <p className="text-sm text-neutral-300">{moved ? 'La sesión de hoy pasa a mañana y las siguientes se corren un día.' : 'La sesión de hoy se queda sin hacer. No cuenta como hecha.'}</p>
      <button
        type="button"
        onClick={() => {
          if (restoreSkipped(todayIso)) {
            onChanged();
            toast.show('Sesión de hoy recuperada');
          }
        }}
        className="self-start rounded-full border border-white/15 px-4 py-2 text-sm font-semibold text-white hover:bg-white/5"
        data-testid="skip-restore"
      >
        Recuperar la sesión
      </button>
    </div>
  );
}
