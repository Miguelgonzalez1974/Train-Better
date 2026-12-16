import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link2, Lock, Watch } from 'lucide-react';
import type { StrapNight } from '../../engine/strapNights';
import { hoursText } from '../../engine/energy';
import { addDaysIso } from '../../engine/periodization';
import { clearIntervals, fetchNights, IntervalsError, isStrapMuted, loadIntervals, muteStrap, saveIntervals, type IntervalsCredentials, type IntervalsProblem } from '../../lib/intervals';

/** Cuántos días de noches anteriores se traen (para el rango de HRV). */
const DAYS_BACK = 29;

export type StrapState = { status: 'off' } | { status: 'loading' } | { status: 'ok'; night: StrapNight } | { status: 'pending' } | { status: 'error'; problem: IntervalsProblem };

/**
 * La conexión de la pulsera en la tarjeta de la mañana: al abrirla pide las noches a Intervals y se las pasa a `onNights`.
 */
export function useStrap(todayIso: string, onNights: (nights: StrapNight[]) => void, /** Ya ha recibido datos de la pulsera alguna vez (ver `usedStrap`). */ expected = false) {
  const [muted, setMuted] = useState(() => isStrapMuted());
  const [credentials, setCredentials] = useState<IntervalsCredentials | null>(() => loadIntervals());
  const [state, setState] = useState<StrapState>(() => ({ status: loadIntervals() ? 'loading' : 'off' }));
  const deliver = useRef(onNights);
  deliver.current = onNights;
  /** Cambia con cada petición: una respuesta antigua no pisa a la nueva. */
  const turn = useRef(0);

  const read = useCallback(
    async (using: IntervalsCredentials) => {
      const mine = ++turn.current;
      setState({ status: 'loading' });
      try {
        const nights = await fetchNights(using, addDaysIso(todayIso, -DAYS_BACK), todayIso);
        if (mine !== turn.current) return;
        deliver.current(nights);
        const night = nights.find((n) => n.date === todayIso && (n.sleepHours !== undefined || n.hrv !== undefined));
        setState(night ? { status: 'ok', night } : { status: 'pending' });
      } catch (error) {
        if (mine !== turn.current) return;
        setState({ status: 'error', problem: error instanceof IntervalsError ? error.problem : 'red' });
      }
    },
    [todayIso],
  );

  useEffect(() => {
    const saved = loadIntervals();
    if (saved) void read(saved);
    return () => {
      turn.current++;
    };
  }, [read]);

  return {
    state,
    connected: credentials !== null,
    /** La usaba y en este móvil ya no está conectada (se perdió al cerrar sesión o reinstalar), sin que él la quitara. */
    lost: expected && credentials === null && !muted,
    /** No volver a avisar en este móvil. */
    mute() {
      muteStrap();
      setMuted(true);
    },
    retry: () => {
      if (credentials) void read(credentials);
    },
    /** Comprueba la clave antes de guardarla; devuelve el problema, o null si ha conectado. */
    async connect(next: IntervalsCredentials): Promise<IntervalsProblem | null> {
      try {
        await fetchNights(next, todayIso, todayIso);
      } catch (error) {
        return error instanceof IntervalsError ? error.problem : 'red';
      }
      saveIntervals(next);
      setMuted(false);
      setCredentials(next);
      void read(next);
      return null;
    },
    disconnect() {
      turn.current++;
      clearIntervals();
      // Quitarla a mano es una decisión: no se le recuerda.
      muteStrap();
      setMuted(true);
      setCredentials(null);
      setState({ status: 'off' });
    },
  };
}

export type Strap = ReturnType<typeof useStrap>;

const BOX = 'rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3 py-3';
const PROBLEM: Record<IntervalsProblem, string> = {
  clave: 'Intervals no acepta ese ID o esa clave. Revísalos.',
  red: 'No he podido hablar con Intervals.icu. Mira tu conexión y vuelve a probar.',
};

/** La marca de que un dato viene de la pulsera. */
export function StrapTag() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-white/15 px-2 py-0.5 text-[11px] font-medium normal-case tracking-normal text-neutral-400" data-testid="strap-tag">
      <Watch size={11} aria-hidden="true" />
      de tu pulsera
    </span>
  );
}

const DOT = { ok: 'bg-good', loading: 'bg-neutral-500', wait: 'bg-warn', off: 'bg-bad' };
const LINE = 'flex items-center gap-2.5 rounded-xl bg-white/[0.05] px-3 py-2';
const ACTION = 'shrink-0 rounded-lg bg-brand-orange px-2.5 py-1.5 text-[12px] font-semibold text-black';

/** Lo que ha llegado de la noche, en pocas palabras: las horas; sin ellas, la HRV. */
function arrived(night: StrapNight): string {
  if (night.sleepHours !== undefined) return `noche recibida: ${hoursText(night.sleepHours)}`;
  return night.hrv !== undefined ? `noche recibida: HRV ${Math.round(night.hrv)} ms` : 'noche recibida';
}

function Dot({ tone }: { tone: keyof typeof DOT }) {
  return <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[tone]}`} aria-hidden="true" />;
}

/**
 * La línea de arriba del check-in: si la pulsera está conectada y si tu noche ha llegado, antes de contestar nada. «Conectada» solo dice que la clave
 * está en este móvil; «recibida», que Zepp ya la ha mandado. Sin pulsera (y sin haberla usado nunca) no sale.
 */
export function StrapStatus({ strap }: { strap: Strap }) {
  const { state } = strap;
  if (strap.lost) {
    return (
      <div className="flex flex-col gap-2" data-testid="strap-lost">
        <div className={LINE} role="status">
          <Dot tone="off" />
          <p className="min-w-0 flex-1 text-[13px] leading-snug text-neutral-200">
            Pulsera desconectada en este móvil
            <button type="button" onClick={strap.mute} className="block text-[12px] text-neutral-500 underline underline-offset-2 hover:text-white" data-testid="strap-mute">
              No volver a avisar
            </button>
          </p>
        </div>
        <StrapConnection strap={strap} prominent />
      </div>
    );
  }
  if (!strap.connected) return null;
  const view =
    state.status === 'ok'
      ? { tone: 'ok' as const, testId: 'strap-ok', text: `Pulsera conectada · ${arrived(state.night)}` }
      : state.status === 'pending'
        ? { tone: 'wait' as const, testId: 'strap-notice', text: 'Pulsera conectada · tu noche no ha llegado, abre Zepp' }
        : state.status === 'error'
          ? { tone: 'wait' as const, testId: 'strap-notice', text: `Pulsera conectada, pero no puedo leerla. ${PROBLEM[state.problem]}` }
          : { tone: 'loading' as const, testId: 'strap-loading', text: 'Pulsera conectada, buscando tu noche…' };
  return (
    <div className={LINE} role="status" data-testid={view.testId}>
      <Dot tone={view.tone} />
      <p className="min-w-0 flex-1 text-[13px] leading-snug text-neutral-200">{view.text}</p>
      {view.tone === 'wait' && (
        <button type="button" onClick={strap.retry} className={ACTION} data-testid="strap-retry">
          Reintentar
        </button>
      )}
    </div>
  );
}

const FIELD = 'h-10 w-full rounded-lg border border-brand-border bg-brand-bg px-3 text-[15px] text-white focus:border-brand-orange focus:outline-none';

/** Conectar (una vez) o desconectar la pulsera. */
export function StrapConnection({ strap, prominent = false }: { strap: Strap; /** Como botón grande (para reconectar desde el aviso). */ prominent?: boolean }) {
  const [open, setOpen] = useState(false);
  const [athleteId, setAthleteId] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<IntervalsProblem | null>(null);
  const ready = athleteId.trim() !== '' && apiKey.trim() !== '' && !busy;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!ready) return;
    setBusy(true);
    const failed = await strap.connect({ athleteId: athleteId.trim(), apiKey: apiKey.trim() });
    setBusy(false);
    setProblem(failed);
    if (!failed) {
      setOpen(false);
      setApiKey('');
    }
  }

  if (!open && prominent) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-brand-orange text-[13px] font-semibold text-black" data-testid="strap-reconnect">
        <Link2 size={14} aria-hidden="true" />
        Reconectar la pulsera
      </button>
    );
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-1.5 self-start px-1 py-1 text-[12px] font-semibold text-neutral-400 underline decoration-dotted underline-offset-2 hover:text-white" data-testid="strap-open">
        <Link2 size={13} aria-hidden="true" />
        {strap.connected ? 'Conexión de la pulsera' : 'Conectar tu pulsera'}
      </button>
    );
  }

  return (
    <section className={BOX} aria-label="Conexión de la pulsera" data-testid="strap-connection">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[13px] font-semibold text-white">{strap.connected ? 'Pulsera conectada' : 'Conectar tu pulsera'}</p>
        <button type="button" onClick={() => setOpen(false)} className="py-1 text-[12px] text-neutral-500 hover:text-white">
          Cerrar
        </button>
      </div>
      {strap.connected ? (
        <>
          <p className="mt-1 text-[12px] leading-snug text-neutral-400">Cada mañana leo de Intervals.icu tus horas de sueño, tu HRV y tu pulso en reposo.</p>
          <button
            type="button"
            onClick={() => {
              strap.disconnect();
              setOpen(false);
            }}
            className="mt-2 h-9 w-full rounded-full border border-brand-border text-[12px] font-semibold text-neutral-200 hover:border-brand-gold hover:text-white"
          >
            Desconectar
          </button>
        </>
      ) : (
        <form onSubmit={submit} className="mt-1 flex flex-col gap-2">
          <p className="text-[12px] leading-snug text-neutral-400">A través de Intervals.icu. Los dos datos están en su apartado Ajustes, al final, en los ajustes de desarrollador.</p>
          <label className="flex flex-col gap-1 text-[11px] text-neutral-500">
            ID de atleta
            <input value={athleteId} onChange={(e) => setAthleteId(e.target.value)} placeholder="i123456" autoCapitalize="none" autoComplete="off" spellCheck={false} className={FIELD} />
          </label>
          <label className="flex flex-col gap-1 text-[11px] text-neutral-500">
            Clave de API
            <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} autoComplete="off" spellCheck={false} className={FIELD} />
          </label>
          {problem && (
            <p className="text-[12px] leading-snug text-warn" role="alert">
              {PROBLEM[problem]}
            </p>
          )}
          <button type="submit" disabled={!ready} className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-brand-orange text-[13px] font-semibold text-black disabled:cursor-not-allowed disabled:opacity-50">
            <Link2 size={14} aria-hidden="true" />
            {busy ? 'Comprobando…' : 'Conectar'}
          </button>
          <p className="flex items-start gap-1.5 text-[11px] leading-snug text-neutral-500">
            <Lock size={12} className="mt-px shrink-0" aria-hidden="true" />
            La clave se guarda solo en este dispositivo y solo se envía a Intervals.icu. La app únicamente lee.
          </p>
        </form>
      )}
    </section>
  );
}
