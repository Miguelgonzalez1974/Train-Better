import { useMemo, useState } from 'react';
import { ArrowRight, Undo2 } from 'lucide-react';
import type { DailySession } from '../../data/athlete/types';
import { Modal } from '../shell/Modal';
import { toast } from '../../lib/toast';
import { dayLabel } from '../../lib/sessionMove';
import { isLegacyOther, movePlanFor, restoreSkipped, skipToday } from './skipStore';
import { DaySessionBlocks } from './DaySessionBlocks';
import type { MovementProgressData } from './LoadStat';

const choice = 'flex items-center justify-center gap-1.5 rounded-full border px-3 py-3 text-sm font-semibold transition-colors';

/** «No voy a hacerla»: solo qué pasa con la sesión de hoy (a mañana o se queda sin hacer). Lo que hagas en su lugar va en «Actividades». */
export function SkipFlow({
  planned,
  todayIso,
  onChanged,
  onClose,
}: {
  /** La sesión de hoy que se va a saltar. */
  planned: DailySession;
  todayIso: string;
  /** Se ha guardado algo: refrescar la pantalla. */
  onChanged: () => void;
  onClose: () => void;
}) {
  const plan = useMemo(() => movePlanFor(todayIso, planned), [planned, todayIso]);
  const [move, setMove] = useState(plan !== null);

  const confirm = () => {
    const { moved } = skipToday(todayIso, planned, move);
    onChanged();
    onClose();
    toast.show(moved ? 'La sesión de hoy pasa a mañana' : 'La sesión de hoy queda sin hacer', {
      action: {
        label: 'Deshacer',
        run: () => {
          if (restoreSkipped(todayIso)) onChanged();
        },
      },
    });
  };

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
        <button type="button" onClick={confirm} className={`${choice} border-brand-orange bg-brand-orange text-black`} data-testid="skip-confirm">
          Vale, hoy no la hago
        </button>
      </div>
    </Modal>
  );
}

/** El día ya apartado, en la pestaña Plan: la sesión que había, apagada pero legible por si se retoma entera o en parte. */
export function SkippedView({ session, progress }: { session: DailySession; progress?: MovementProgressData }) {
  const planned = session.skipped?.restore[0];
  return (
    <div className="flex flex-col gap-3" data-testid="skipped-card">
      <p className="px-1 text-sm text-neutral-400">{session.skipped?.moved ? 'Pasa a mañana y las siguientes se corren un día.' : 'No cuenta como hecha.'}</p>
      {planned && !isLegacyOther(planned) && (
        <div className="opacity-55" data-testid="skipped-blocks">
          <DaySessionBlocks session={planned} progress={progress} noClock />
        </div>
      )}
    </div>
  );
}

/** En el sitio de «Empezar»: recuperar la sesión apartada. */
export function RecoverBar({ todayIso, onChanged }: { todayIso: string; onChanged: () => void }) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-[calc(3.9rem+env(safe-area-inset-bottom))] z-20 mx-auto flex max-w-xl flex-col bg-gradient-to-t from-brand-bg via-brand-bg/95 to-transparent px-4 pb-2.5 pt-6 md:bottom-3"
      data-testid="recover-bar"
    >
      <button
        type="button"
        onClick={() => {
          if (restoreSkipped(todayIso)) {
            onChanged();
            toast.show('Sesión de hoy recuperada');
          }
        }}
        className="pointer-events-auto flex h-[3.25rem] items-center justify-center gap-2 rounded-full bg-brand-orange px-5 text-base font-bold text-black shadow-md shadow-brand-orange/25 transition-all duration-200 hover:bg-brand-orange-dark active:scale-[0.98]"
        data-testid="skip-restore"
      >
        <Undo2 size={18} strokeWidth={3} aria-hidden="true" />
        Recuperar la sesión
      </button>
    </div>
  );
}
