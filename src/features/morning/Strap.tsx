import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Clock, Link2, Lock, RefreshCw, Unlink, Watch } from 'lucide-react';
import type { StrapNight } from '../../engine/strapNights';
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

/** Lo que pasa con la noche de hoy cuando no está: buscando, aún no ha llegado o ha fallado. Nada si ya ha llegado o no hay pulsera. */
export function StrapNotice({ strap }: { strap: Strap }) {
  const { state } = strap;
  if (strap.lost) {
    return (
      <div className="flex flex-col gap-2" data-testid="strap-lost">
        <section className={BOX} aria-label="Pulsera desconectada">
          <p className="flex items-center gap-2 text-[13px] font-semibold text-white">
            <Unlink size={15} className="shrink-0 text-warn" aria-hidden="true" />
            Pulsera desconectada en este móvil
          </p>
          <p className="mt-1 text-[12px] leading-snug text-neutral-400">Tus horas, HRV y pulso no se están rellenando. Lo que ves en gris no es un dato tuyo.</p>
          <button type="button" onClick={strap.mute} className="mt-1.5 py-1 text-[12px] text-neutral-500 underline underline-offset-2 hover:text-white" data-testid="strap-mute">
            No volver a avisar
          </button>
        </section>
        <StrapConnection strap={strap} prominent />
      </div>
    );
  }
  if (state.status === 'off' || state.status === 'ok') return null;
  if (state.status === 'loading') {
    return (
      <p className="px-1 text-[12px] text-neutral-500" role="status" data-testid="strap-loading">
        Buscando tu noche en la pulsera…
      </p>
    );
  }
  return (
    <section className={BOX} aria-label="Datos de la pulsera" data-testid="strap-notice">
      <p className="flex items-center gap-2 text-[13px] font-semibold text-white">
        <Clock size={15} className="shrink-0 text-brand-orange" aria-hidden="true" />
        {state.status === 'pending' ? 'Aún no tengo tu noche' : 'No he podido leer tu noche'}
      </p>
      <p className="mt-1 text-[12px] leading-snug text-neutral-400">
        {state.status === 'pending' ? 'Abre Zepp para sincronizar la pulsera y vuelve a probar. Mientras, puedes rellenarlo como siempre.' : PROBLEM[state.problem]}
      </p>
      <button type="button" onClick={strap.retry} className="mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-brand-orange text-[13px] font-semibold text-black">
        <RefreshCw size={14} aria-hidden="true" />
        Reintentar
      </button>
    </section>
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
