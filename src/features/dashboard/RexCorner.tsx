import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { ChevronLeft, FlaskConical, GraduationCap, Keyboard, Mic, MicOff, Send, X, type LucideIcon } from 'lucide-react';
import { createRecognizer, getSpeechCtor, numberWordsToDigits, speechProblem, type Recognizer, type SpeechProblem } from '../../lib/speech';
import { useBlockingOverlay } from '../../lib/useBlockingOverlay';
import { RexMascot } from '../objetivos/RexMascot';
import { RexBar } from './RexBar';
import type { AskAnswer } from './rexAsk';
import { toLocalIsoDate } from '../../engine/periodization';
import { appNav } from '../../lib/appNav';
import { handoff } from '../../lib/handoff';
import { rexBus } from '../../lib/rexBus';
import type { TabId } from '../shell/navItems';
import type { RexSuggestion, RexTarget } from './rexDashboard';
import type { RexScreen } from './rexAskRouter';
import { RexTileGrid, type PanelTile } from './RexTileGrid';
import { ExplainRows } from './ExplainRows';
import { DayCurveChart } from './DayCurveChart';
import { StrapBlockView } from './StrapBlockView';
import { TILE_ICONS } from './rexTileIcons';
import { GLOBAL_TILES, groupOfSection, loadTilePrefs, saveTilePrefs, type TileContext, type TilePrefs } from './rexTiles';

/** El nombre de una opción sin id: la etiqueta en minúsculas, sin acentos y con guiones. */
const slug = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const LEAD_COLOR: Record<NonNullable<RexSuggestion['tone']>, string> = {
  good: 'rgb(var(--c-state-good))',
  mid: 'rgb(var(--c-state-mid))',
  bad: 'rgb(var(--c-state-low))',
  info: 'rgb(var(--c-state-cool))',
  gold: 'rgb(var(--c-brand-gold))',
};

/** Una opción de RexLab de la pantalla: abre algo (onClick) o hace una pregunta ahí mismo (sk). */
export interface LabItem {
  /** Cómo se llama en la biblioteca de teselas (para fijarla, esconderla y puntuarla según el momento). Sin él, sale de la etiqueta. */
  id?: string;
  label: string;
  hint?: string;
  icon: LucideIcon;
  onClick?: () => void;
  ask?: string;
}

/** Un grupo de opciones de RexLab con su título. */
export interface LabSection {
  title: string;
  items: LabItem[];
}

const NAV_TARGET: Partial<Record<RexTarget, TabId>> = { 'ir-dashboard': 'dashboard', 'ir-planificacion': 'planificacion', 'ir-nutricion': 'nutricion', 'ir-objetivos': 'objetivos' };

/** Lo que la pantalla ya está enseñando (la frase del día, el cierre, el estado de la sesión): no es una novedad y no enciende el punto. */
const ON_SCREEN = new Set(['quiet', 'consejo', 'cierre', 'plan-estado', 'plan-completada', 'plan-descanso', 'plan-editando']);
/** Lo que Rex tenía que contar y ya has abierto hoy, para que el punto no se quede encendido. */
const SEEN_KEY = 'tb-rex-seen';

function seenToday(): string[] {
  try {
    const saved = JSON.parse(window.localStorage.getItem(SEEN_KEY) ?? 'null') as { day: string; ids: string[] } | null;
    return saved && saved.day === toLocalIsoDate(new Date()) ? saved.ids : [];
  } catch {
    return [];
  }
}

/** ¿Hay algo que merezca un punto en el botón? Lo urgente que aún no has abierto (check-in, revisión…) o un módulo con aviso. */
export function cornerNeedsAttention(suggestion: RexSuggestion, dots: RexTarget[], seen: string[] = []): boolean {
  return dots.length > 0 || (!ON_SCREEN.has(suggestion.id) && !seen.includes(suggestion.id) && suggestion.priority >= 80);
}

/** ¿Se está escribiendo en un campo? Con el teclado abierto el botón estorba, así que se esconde. */
function useTyping(): boolean {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const isField = (t: EventTarget | null) => t instanceof HTMLElement && (t.matches('input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea, select') || t.isContentEditable);
    const onIn = (e: FocusEvent) => setTyping(isField(e.target));
    const onOut = () => setTyping(false);
    document.addEventListener('focusin', onIn);
    document.addEventListener('focusout', onOut);
    return () => {
      document.removeEventListener('focusin', onIn);
      document.removeEventListener('focusout', onOut);
    };
  }, []);
  return typing;
}

/**
 * Rex en la esquina, siempre a mano: un botón flotante abajo a la derecha, sin globo encima de la pantalla. Cuando tiene algo nuevo que
 * contar le sale un punto; al tocarlo se abre un panel desde abajo con su frase, sus atajos y las otras cosas que tiene.
 * Qué decir y qué recordar viene de `rexDashboard.ts`; esto solo lo dibuja.
 */
export function RexCorner({
  returnsToPanel = true,
  dots = [],
  showDate = true,
  raised = false,
  ask,
  lab,
  hints,
  screen = 'dashboard',
  tileContext,
  openWith = null,
  away = false,
  nudge = null,
  ...bar
}: Omit<ComponentProps<typeof RexBar>, 'showDate'> & {
  /** Rex está fuera, señalando algo en la pantalla: la esquina se queda vacía. */
  away?: boolean;
  /** Señaló algo y no lo tocaste: deja el punto hasta que abras el panel. */
  nudge?: string | null;
  /** Abrir el panel con una pregunta ya hecha y su respuesta (tocar un aro del Dashboard): cada `id` nuevo vuelve a abrirlo. */
  openWith?: { id: number; question: string; answer: AskAnswer } | null;
  /** En qué pantalla está Rex: decide qué atajos suben. */
  screen?: RexScreen;
  /** Cómo está el momento (la sesión de hoy, si llegas cansado, si hay una molestia) para colocar los atajos. */
  tileContext?: Partial<Omit<TileContext, 'screen' | 'hour'>>;
  /** Lo que se abre desde el panel (una ventana) devuelve al panel al cerrarse: solo en el Dashboard. */
  returnsToPanel?: boolean;
  /** Avisos sin ver: ponen un punto en el botón de Rex. */
  dots?: RexTarget[];
  showDate?: boolean;
  /** Más arriba de lo normal, para no tapar el reloj de entreno flotante (Planificación). */
  raised?: boolean;
  /** La caja «Pregúntale a Rex…»: recibe lo escrito y devuelve la respuesta, o 'close' si ya hizo lo pedido (abrir un módulo, ir a Nutrición). */
  ask?: (text: string) => AskAnswer | 'close';
  /** Las opciones propias de esta pantalla, bajo la frase de Rex (Planificación, Nutrición, Objetivos…). */
  lab?: LabSection[];
  /** Frases que Rex entiende y que no tienen botón, para enseñarlas rotando en el hueco de la caja («Prueba: «tengo 30 minutos»»). */
  hints?: readonly string[];
}) {
  const [open, setOpen] = useState(false);
  // Los atajos que el atleta fija o esconde: se recuerdan en este dispositivo, para todas las pantallas.
  const [tilePrefs, setTilePrefs] = useState<TilePrefs>(() => loadTilePrefs(typeof window !== 'undefined' ? window.localStorage : null));
  const updateTilePrefs = (next: TilePrefs) => {
    setTilePrefs(next);
    saveTilePrefs(typeof window !== 'undefined' ? window.localStorage : null, next);
  };
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<AskAnswer | null>(null);
  /** La pregunta que se hizo al tocar un aro: sale a la derecha, como un mensaje tuyo, sobre la respuesta. */
  const [topic, setTopic] = useState<string | null>(null);
  // Tocar un aro o un número del Dashboard abre a Rex con esa pregunta ya hecha y su respuesta.
  useEffect(() => {
    if (!openWith) return;
    setOpen(true);
    setAnswer(openWith.answer);
    setTopic(openWith.question);
    setQuestion('');
    setHeard('');
    setVoiceProblem(null);
  }, [openWith?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const inputRef = useRef<HTMLInputElement>(null);
  // La pista del hueco de la caja cambia cada 4 s mientras el panel está abierto y no has escrito nada (se salta con «reducir movimiento»).
  const [hintIdx, setHintIdx] = useState(0);
  useEffect(() => {
    if (!open || !hints || hints.length < 2 || typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const t = window.setInterval(() => setHintIdx((i) => (i + 1) % hints.length), 4000);
    return () => window.clearInterval(t);
  }, [open, hints]);
  const blocked = useBlockingOverlay();
  const typingInField = useTyping();
  // Lo que se abre desde el panel (una ventana) devuelve al panel al cerrarse. Solo en el Dashboard: en las demás pantallas el panel no vuelve solo.
  const returns = returnsToPanel;
  const [waiting, setWaiting] = useState(false);
  const sawOverlay = useRef(false);
  useEffect(() => {
    if (!waiting) return;
    if (blocked) sawOverlay.current = true;
    else if (sawOverlay.current) {
      setWaiting(false);
      setOpen(true);
    }
  }, [waiting, blocked]);
  useEffect(() => {
    if (!waiting) return;
    // Si en un momento no se ha abierto ninguna ventana, no había nada a lo que volver (una pestaña interna, un cambio de día…).
    const timer = window.setTimeout(() => {
      if (!sawOverlay.current) setWaiting(false);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [waiting]);
  /** Lanza algo desde el panel: el panel se cierra y, si abre una ventana, vuelve al cerrarla. */
  const leave = () => {
    setOpen(false);
    if (returns) {
      sawOverlay.current = false;
      setWaiting(true);
    }
  };
  const launch = (run: () => void) => {
    leave();
    run();
  };
  const { suggestion } = bar;

  /** El atleta cierra RexLab (X, fuera o Escape). Irse a abrir un módulo es `leave`, que vuelve al cerrarlo. */
  const dismiss = () => setOpen(false);

  // Escape cierra el panel.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  // La biblioteca de teselas: las opciones de esta pantalla (con su id, si lo tienen) más las globales, que son frases que la caja de Rex entiende.
  // Si una opción de la pantalla comparte id con una global, manda la de la pantalla (sabe hacerlo ahí mismo).
  const labTiles: PanelTile[] = (lab ?? []).flatMap((section) =>
    section.items.map((item) => ({
      id: item.id ?? slug(item.label),
      label: item.label,
      hint: item.hint,
      Icon: item.icon,
      group: groupOfSection(section.title),
      run: () => {
        if (item.ask) send(item.ask);
        else if (item.onClick) launch(item.onClick);
      },
    })),
  );
  const globalTiles: PanelTile[] = ask
    ? GLOBAL_TILES.filter((g) => !labTiles.some((l) => l.id === g.id)).map((g) => ({
        id: g.id,
        label: g.label,
        hint: g.hint,
        Icon: TILE_ICONS[g.iconKey] ?? FlaskConical,
        group: g.group,
        run: () => {
          if (g.prefill) {
            setQuestion(g.prefill);
            inputRef.current?.focus();
          } else if (g.ask) send(g.ask);
        },
      }))
    : [];
  const panelTiles = [...labTiles, ...globalTiles];

  const [seen, setSeen] = useState(seenToday);
  const nudged = nudge ? `guia-${nudge}` : null;
  const attention = cornerNeedsAttention(suggestion, dots, seen) || (nudged !== null && !seen.includes(nudged));
  const markSeen = () => {
    const fresh = [suggestion.id, ...(nudged ? [nudged] : [])].filter((id) => !seen.includes(id));
    if (fresh.length === 0) return;
    const next = [...seenToday(), ...fresh];
    try {
      window.localStorage.setItem(SEEN_KEY, JSON.stringify({ day: toLocalIsoDate(new Date()), ids: next }));
    } catch {
      /* sin almacenamiento, el punto vuelve al recargar */
    }
    setSeen(next);
  };
  const openPanelRef = useRef<() => void>(() => {});
  // «Adaptar» de la barra de la sesión abre el panel con todas las opciones.
  useEffect(() => rexBus.on('open-rex', () => openPanelRef.current()), []);
  const openPanel = () => {
    markSeen();
    setAnswer(null);
    setTopic(null);
    setQuestion('');
    setOpen(true);
  };
  openPanelRef.current = openPanel;
  /** El recorrido por la app: el panel se cierra y no vuelve solo. */
  const startTour = () => {
    setOpen(false);
    rexBus.emit('tour');
  };
  /** De la respuesta de Rex a la vista de inicio (la sugerencia del momento y las teselas). */
  const backToHome = () => {
    setAnswer(null);
    setTopic(null);
    setHeard('');
    setVoiceProblem(null);
  };
  const send = (text: string) => {
    const value = text.trim();
    if (!value || !ask) return;
    if (/ens[eé][nñ]ame\s+(la\s+)?(app|aplicaci[oó]n)/i.test(value)) {
      startTour();
      return;
    }
    const result = ask(value);
    if (result === 'close') {
      // Ya hizo lo pedido (abrió un módulo o llevó a otra pestaña): el panel se va y vuelve al cerrarse lo abierto.
      leave();
      return;
    }
    setAnswer(result);
    setTopic(null);
    setQuestion('');
  };

  // --- La voz: dictar en lugar de escribir. La frase dicha pasa por la misma caja de Rex que la escrita (con los números en cifras). ---
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  /** Lo que Rex entendió de lo último que dijiste: se enseña sobre su respuesta, para ver si te oyó bien. */
  const [heard, setHeard] = useState('');
  const [voiceProblem, setVoiceProblem] = useState<SpeechProblem | null>(null);
  const recRef = useRef<Recognizer | null>(null);
  const voiceState = useRef({ final: false, error: false, cancelled: false });
  const speechCtor = getSpeechCtor();
  const cancelVoice = () => {
    voiceState.current.cancelled = true;
    recRef.current?.abort();
    recRef.current = null;
    setListening(false);
    setInterim('');
  };
  const startVoice = () => {
    const Ctor = getSpeechCtor();
    if (!Ctor) {
      setVoiceProblem(speechProblem('unsupported'));
      return;
    }
    recRef.current?.abort();
    voiceState.current = { final: false, error: false, cancelled: false };
    setAnswer(null);
    setHeard('');
    setInterim('');
    setQuestion('');
    setVoiceProblem(null);
    const rec = createRecognizer(Ctor, {
      onStart: () => setListening(true),
      onInterim: (text) => setInterim(numberWordsToDigits(text)),
      onFinal: (text) => {
        if (voiceState.current.cancelled) return;
        voiceState.current.final = true;
        const said = numberWordsToDigits(text);
        setHeard(said);
        setInterim('');
        send(said);
      },
      onError: (code) => {
        if (code === 'aborted' || voiceState.current.cancelled) return;
        voiceState.current.error = true;
        setVoiceProblem(speechProblem(code));
      },
      onEnd: () => {
        setListening(false);
        setInterim('');
        const s = voiceState.current;
        if (!s.final && !s.error && !s.cancelled) setVoiceProblem(speechProblem('no-speech'));
      },
    });
    recRef.current = rec;
    try {
      rec.start();
    } catch {
      setVoiceProblem(speechProblem('audio-capture'));
    }
  };
  // Al cerrar el panel o irse de la pantalla, se deja de escuchar.
  useEffect(() => {
    if (!open) cancelVoice();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => recRef.current?.abort(), []);

  return (
    <>
      {!open && !typingInField && !away && (
        <div
          className={`pointer-events-none fixed right-3 z-30 md:right-6 ${raised ? 'bottom-[calc(12.5rem+env(safe-area-inset-bottom))] md:bottom-[8.5rem]' : 'bottom-[calc(5rem+env(safe-area-inset-bottom))] md:bottom-6'}`}
        >
          <button
            onClick={openPanel}
            aria-label="Hablar con Rex (RexLab)"
            aria-haspopup="dialog"
            className="pointer-events-auto relative flex h-[72px] w-[72px] items-center justify-center rounded-full border border-white/20 bg-brand-surface shadow-xl shadow-black/40 transition-transform duration-200 active:scale-95"
          >
            <RexMascot size={56} mood={attention ? suggestion.mood : 'idle'} />
            {attention && <span className="absolute right-1 top-1 h-3.5 w-3.5 rounded-full bg-brand-orange ring-2 ring-brand-bg" aria-label="Hay algo sin ver" />}
          </button>
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-[55]">
          <button aria-label="Cerrar a Rex" onClick={dismiss} className="absolute inset-0 cursor-default bg-black/60 backdrop-blur-[2px]" />
          <section
            role="dialog"
            aria-label="Rex"
            className="absolute inset-x-0 bottom-0 mx-auto max-h-[88vh] w-full max-w-xl animate-section-in overflow-y-auto rounded-t-3xl border border-b-0 border-white/15 bg-brand-bg px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 shadow-2xl motion-reduce:animate-none md:bottom-6 md:right-6 md:left-auto md:mx-0 md:rounded-3xl md:border-b"
          >
            <div className="mb-2 flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-[12px] font-semibold tracking-[0.06em] text-neutral-400">
                <FlaskConical size={14} aria-hidden="true" />
                RexLab
              </span>
              <button type="button" onClick={startTour} data-testid="rex-tour-start" className="ml-auto flex h-8 items-center gap-1.5 rounded-full border border-brand-border px-3 text-xs font-semibold text-neutral-200 transition-colors hover:border-white/30 hover:bg-white/5">
                <GraduationCap size={14} aria-hidden="true" />
                Enséñame la app
              </button>
              <button onClick={dismiss} aria-label="Cerrar a Rex" className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-400 transition-colors hover:bg-white/10 hover:text-white">
                <X size={16} />
              </button>
            </div>
            {/* Pregúntale a Rex: escribes como lo dirías y Rex lo lee con reglas (peso, comida, qué toca, cómo estás, módulos). */}
            {ask && (
              <div className="mb-3">
                {/* La voz: un botón grande para hablar; mientras escucha, enseña lo que va entendiendo; si falla, lo dice y deja reintentar o escribir. */}
                {speechCtor && !listening && (
                  <div className="mb-3 flex flex-col items-center gap-1.5">
                    <button
                      type="button"
                      onClick={startVoice}
                      data-testid="rex-mic"
                      aria-label="Hablar con Rex"
                      className="flex h-[88px] w-[88px] items-center justify-center rounded-full bg-brand-orange text-black shadow-lg shadow-brand-orange/20 ring-4 ring-brand-orange/15 transition-transform duration-200 hover:bg-brand-orange-dark active:scale-95"
                    >
                      <Mic size={40} strokeWidth={2.25} aria-hidden="true" />
                    </button>
                    <span className="text-base font-semibold text-white">Toca y habla</span>
                  </div>
                )}
                {listening && (
                  <div className="mb-2 rounded-2xl border border-brand-orange/40 bg-brand-surface px-4 py-4 text-center" data-testid="rex-listening" aria-live="polite">
                    <div className="relative mx-auto flex h-20 w-20 items-center justify-center">
                      <span className="absolute inset-0 animate-ping rounded-full bg-brand-orange/30 motion-reduce:animate-none" aria-hidden="true" />
                      <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-brand-orange text-black">
                        <Mic size={30} strokeWidth={2.25} aria-hidden="true" />
                      </span>
                    </div>
                    <p className="mt-3 min-h-[2rem] text-xl font-semibold leading-snug text-white">{interim ? `«${interim}»` : <span className="text-neutral-400">Te escucho…</span>}</p>
                    <div className="mt-3 flex gap-2">
                      <button type="button" onClick={() => recRef.current?.stop()} className="h-12 flex-1 rounded-xl bg-brand-orange text-base font-semibold text-black transition-colors hover:bg-brand-orange-dark">
                        Ya está
                      </button>
                      <button type="button" onClick={cancelVoice} className="h-12 flex-1 rounded-xl border border-brand-border text-base font-semibold text-neutral-200 transition-colors hover:bg-white/5">
                        Cancelar
                      </button>
                    </div>
                    <p className="mt-2 text-[11px] text-neutral-500">Se para solo cuando dejas de hablar</p>
                  </div>
                )}
                {voiceProblem && !listening && (
                  <div className="mb-2 rounded-2xl border border-white/15 bg-brand-surface px-4 py-3 text-center" data-testid="rex-voice-problem" role="alert">
                    <MicOff size={26} strokeWidth={2} aria-hidden="true" className="mx-auto text-brand-gold" />
                    <p className="mt-1 text-base font-semibold text-white">{voiceProblem.title}</p>
                    <p className="mt-0.5 text-[13px] text-neutral-400">{voiceProblem.detail}</p>
                    <div className="mt-3 flex gap-2">
                      {voiceProblem.canRetry && speechCtor && (
                        <button type="button" onClick={startVoice} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-brand-orange text-base font-semibold text-black transition-colors hover:bg-brand-orange-dark">
                          <Mic size={18} aria-hidden="true" />
                          Otra vez
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setVoiceProblem(null);
                          inputRef.current?.focus();
                        }}
                        className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-brand-border text-base font-semibold text-neutral-200 transition-colors hover:bg-white/5"
                      >
                        <Keyboard size={18} aria-hidden="true" />
                        Escribir
                      </button>
                    </div>
                  </div>
                )}
                <form
                  className="mb-2 flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    send(question);
                  }}
                >
                  <input
                    ref={inputRef}
                    type="text"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder={hints && hints.length > 0 ? `Prueba: «${hints[hintIdx % hints.length]}»` : 'Pregúntale a Rex…'}
                    aria-label="Pregúntale a Rex"
                    autoComplete="off"
                    enterKeyHint="send"
                    className="h-11 min-w-0 flex-1 rounded-xl border border-brand-border bg-brand-surface px-3.5 text-sm text-white placeholder:text-neutral-600 focus:border-brand-gold focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={question.trim() === ''}
                    aria-label="Enviar a Rex"
                    className="flex h-11 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-orange text-black transition-colors hover:bg-brand-orange-dark disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Send size={17} strokeWidth={2.25} />
                  </button>
                </form>
                {answer && (
                  <button
                    type="button"
                    onClick={backToHome}
                    data-testid="rex-back"
                    className="mb-2 flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold text-neutral-400 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <ChevronLeft size={14} aria-hidden="true" />
                    Volver
                  </button>
                )}
                {answer && topic && (
                  <div className="mb-1.5 flex justify-end" data-testid="rex-topic">
                    <p className="max-w-[88%] rounded-2xl rounded-br-md bg-white/10 px-3.5 py-2 text-[13px] text-neutral-100">{topic}</p>
                  </div>
                )}
                {answer && heard && (
                  <p className="mb-1 px-1 text-xs text-neutral-500" data-testid="rex-heard">
                    Has dicho: «{heard}»
                  </p>
                )}
                {answer && (
                  <div className="mb-2 flex items-start gap-3 rounded-2xl border border-white/15 bg-brand-surface px-3.5 py-3" aria-live="polite">
                    <RexMascot size={32} mood="think" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] leading-relaxed text-neutral-100">
                        <strong className="font-bold" style={{ color: LEAD_COLOR[answer.tone] }}>
                          {answer.lead}
                        </strong>{' '}
                        {answer.text}
                      </p>
                      {answer.rows && answer.rows.length > 0 && <ExplainRows rows={answer.rows} />}
                      {answer.curve && <DayCurveChart curve={answer.curve} />}
                      {answer.strap && <StrapBlockView block={answer.strap} />}
                      {answer.foot && <p className="mt-2 text-[11px] leading-snug text-neutral-500">{answer.foot}</p>}
                      {answer.actions.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {answer.actions.map((a, i) => (
                            <button
                              key={a.label}
                              onClick={() => {
                                const tab = NAV_TARGET[a.target];
                                if (a.ask) send(a.ask);
                                else if (a.target === 'ir-marcas') {
                                  // «Mis marcas» vive en el Dashboard: se va allí y se abre sola.
                                  handoff.put('analisis-tab', 'marcas');
                                  setOpen(false);
                                  appNav.goTo('dashboard');
                                } else if (tab) {
                                  setOpen(false);
                                  appNav.goTo(tab);
                                } else launch(() => bar.onAction(a.target));
                              }}
                              className={
                                i === 0
                                  ? 'rounded-full bg-brand-orange px-3.5 py-1.5 text-xs font-semibold text-black transition-colors hover:bg-brand-orange-dark'
                                  : 'rounded-full border border-brand-border px-3.5 py-1.5 text-xs font-semibold text-neutral-200 transition-colors hover:border-white/30 hover:bg-white/5'
                              }
                            >
                              {a.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Con una respuesta a la vista solo se ve ella (y la caja de arriba): la sugerencia del momento y las teselas vuelven con «Volver» o al reabrir a Rex. */}
            {!answer && (
              <>
            <RexBar
              {...bar}
              showDate={showDate}
              // El panel se abre a pedido: la frase sale entera, sin escribirse letra a letra.
              typedAlready
              onAction={(target, askText) => {
                // Un botón que es una frase (el seguimiento de una molestia, acortar a tus minutos): se le dice a Rex ahí mismo.
                if (askText && ask) send(askText);
                else launch(() => bar.onAction(target));
              }}
            />

            {/* Los atajos como teselas: las opciones de esta pantalla y las frases que Rex entiende desde cualquiera, colocadas según el momento. */}
            <RexTileGrid tiles={panelTiles} ctx={{ screen, hour: new Date().getHours(), ...tileContext }} prefs={tilePrefs} onPrefs={updateTilePrefs} />
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}
