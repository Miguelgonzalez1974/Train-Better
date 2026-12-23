import { useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { DailySession } from '../../data/athlete/types';
import { Modal } from '../shell/Modal';
import { toast } from '../../lib/toast';
import { dayLabel } from '../../lib/sessionMove';
import { movePlanFor, restoreSkipped, skipToday } from './skipStore';

const choice = 'flex items-center justify-center gap-1.5 rounded-full border px-3 py-3 text-sm font-semibold transition-colors';

/** «No voy a hacerla»: solo qué pasa con la sesión de hoy (a mañana o se queda sin hacer). Lo que hagas en su lugar va en «Por mi cuenta». */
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

/** El día ya apartado, en la pestaña Plan: qué pasó con la sesión y el botón para recuperarla. */
export function SkippedCard({ session, todayIso, onChanged, onOwn }: { session: DailySession; todayIso: string; onChanged: () => void; onOwn: () => void }) {
  const moved = session.skipped?.moved;
  return (
    <div className="card flex flex-col gap-3 p-4" data-testid="skipped-card">
      <p className="text-sm text-neutral-300">{moved ? 'La sesión de hoy pasa a mañana y las siguientes se corren un día.' : 'La sesión de hoy se queda sin hacer. No cuenta como hecha.'}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            if (restoreSkipped(todayIso)) {
              onChanged();
              toast.show('Sesión de hoy recuperada');
            }
          }}
          className="rounded-full border border-white/15 px-4 py-2 text-sm font-semibold text-white hover:bg-white/5"
          data-testid="skip-restore"
        >
          Recuperar la sesión
        </button>
        <button type="button" onClick={onOwn} className="rounded-full px-3 py-2 text-sm font-semibold text-neutral-400 underline underline-offset-4 hover:text-white" data-testid="skip-own">
          ¿Has hecho otra cosa?
        </button>
      </div>
    </div>
  );
}
