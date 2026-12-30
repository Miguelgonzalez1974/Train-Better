import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useClockActive } from '../../lib/clockState';
import { toLocalIsoDate } from '../../engine/periodization';
import { rexBus } from '../../lib/rexBus';
import { rexVoice } from '../../lib/rexVoice';
import { useBlockingOverlay } from '../../lib/useBlockingOverlay';
import { RexMascot } from '../objetivos/RexMascot';
import type { TabId } from './navItems';
import { loadTour, nextDiscovery, saveTour, TOUR_STOPS, type TourStop } from './rexTourStops';

/** Lo que tarda en salir un descubrimiento; Rex guía, si tiene algo, habla antes. */
const DISCOVERY_MS = 2500;
/** Cuánto se espera a que la pestaña pinte lo que hay que iluminar antes de saltar la parada. */
const FIND_MS = 3000;
const FOLLOW_MS = 200;
const PAD = 4;

interface Run {
  stops: readonly TourStop[];
  index: number;
  full: boolean;
  from: TabId;
}

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Rex enseñando la app: oscurece la pantalla, ilumina una parte, se coloca al lado y la explica en una frase. */
export function RexTour({ tab, onGo, paused }: { tab: TabId; onGo: (tab: TabId) => void; /** Hay algo de la app abierto encima. */ paused: boolean }) {
  const [run, setRun] = useState<Run | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [cardTop, setCardTop] = useState(0);
  const card = useRef<HTMLDivElement>(null);
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const goRef = useRef(onGo);
  goRef.current = onGo;
  const blocked = useBlockingOverlay();
  const clock = useClockActive();
  const stop = run ? run.stops[run.index] : null;

  // «Enséñame la app», desde RexLab.
  useEffect(
    () =>
      rexBus.on('tour', () => {
        rexVoice.mark('toured');
        saveTour(localStorage, { seen: TOUR_STOPS.map((s) => s.id), day: toLocalIsoDate(new Date()) });
        setRun({ stops: TOUR_STOPS, index: 0, full: true, from: tabRef.current });
      }),
    [],
  );

  // Un descubrimiento suelto al estar en una pestaña.
  useEffect(() => {
    if (run || paused || blocked || clock) return;
    const timer = window.setTimeout(() => {
      if (rexVoice.recently('guided')) return;
      const today = toLocalIsoDate(new Date());
      const memory = loadTour(localStorage);
      const next = nextDiscovery(memory, tab, today, (selector) => document.querySelector(selector) !== null);
      // Con la sesión empezada no se interrumpe.
      if (!next || (tab === 'planificacion' && localStorage.getItem('train-better:session-started') === today)) return;
      rexVoice.mark('toured');
      saveTour(localStorage, { seen: [...memory.seen, next.id], day: today });
      setRun({ stops: [next], index: 0, full: false, from: tab });
    }, DISCOVERY_MS);
    return () => window.clearTimeout(timer);
  }, [tab, run, paused, blocked, clock]);

  const close = () => {
    if (run?.full) {
      if (tabRef.current !== run.from) goRef.current(run.from);
      window.scrollTo(0, 0);
    }
    setRun(null);
    setBox(null);
  };
  const next = () => {
    if (!run || run.index >= run.stops.length - 1) close();
    else setRun({ ...run, index: run.index + 1 });
  };
  const nextRef = useRef(next);
  nextRef.current = next;

  // Un solo Rex a la vista: el de la esquina se esconde salvo cuando la parada es él mismo (ver index.css).
  useEffect(() => {
    if (!stop) return;
    document.body.dataset.rexTour = stop.id;
    return () => {
      delete document.body.dataset.rexTour;
    };
  }, [stop]);

  // Si la app cambia de pestaña por su cuenta, el descubrimiento suelto ya no señala nada: se quita.
  useEffect(() => {
    if (run && !run.full && tab !== run.from) {
      setRun(null);
      setBox(null);
    }
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ir a la pestaña de la parada, encontrar lo que se ilumina y seguirlo si se mueve.
  useEffect(() => {
    if (!stop) return;
    if (stop.tab !== tabRef.current) {
      goRef.current(stop.tab);
      window.scrollTo(0, 0);
    }
    setBox(null);
    let found = false;
    const started = Date.now();
    const look = () => {
      const el = document.querySelector(stop.selector);
      if (!el) {
        if (!found && Date.now() - started > FIND_MS) {
          window.clearInterval(timer);
          nextRef.current();
        }
        return;
      }
      let rect = el.getBoundingClientRect();
      if (!found && (rect.top < 0 || rect.bottom > window.innerHeight - 70)) {
        el.scrollIntoView({ block: 'center' });
        rect = el.getBoundingClientRect();
      }
      found = true;
      const now = { left: rect.left - PAD, top: rect.top - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 };
      setBox((prev) => (prev && prev.left === now.left && prev.top === now.top && prev.width === now.width && prev.height === now.height ? prev : now));
    };
    const timer = window.setInterval(look, FOLLOW_MS);
    return () => window.clearInterval(timer);
  }, [stop]);

  const below = box ? box.top + box.height / 2 < window.innerHeight / 2 : true;
  useLayoutEffect(() => {
    if (!box || !card.current) return;
    const height = card.current.offsetHeight;
    const wanted = below ? box.top + box.height + 14 : box.top - height - 14;
    setCardTop(Math.max(8, Math.min(window.innerHeight - height - 8, wanted)));
  }, [box, below, run?.index]);

  useEffect(() => {
    if (!run) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [run]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!run || !stop) return null;
  const last = run.index === run.stops.length - 1;
  return (
    <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-label="Rex te enseña la app" data-testid="rex-tour" data-stop={stop.id}>
      {box ? (
        <div
          className="pointer-events-none fixed rounded-2xl border-2 border-brand-orange transition-all duration-500 motion-reduce:transition-none"
          style={{ ...box, boxShadow: '0 0 0 200vmax rgb(0 0 0 / 0.76)' }}
        />
      ) : (
        <div className="fixed inset-0 bg-black/75" />
      )}
      <div ref={card} className={`fixed inset-x-3 mx-auto flex max-w-md items-end gap-2 transition-[top] duration-500 motion-reduce:transition-none ${box ? '' : 'invisible'}`} style={{ top: cardTop }}>
        <RexMascot size={58} mood="idle" point={below ? 'up' : 'down'} />
        <div className="min-w-0 flex-1 rounded-2xl rounded-bl-sm border border-brand-orange bg-brand-surface p-3 shadow-xl shadow-black/50">
          <p className="text-[13px] leading-snug text-white" aria-live="polite">
            {stop.text}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <span className="flex-1 text-[11px] text-neutral-500">{run.full ? `${run.index + 1} de ${run.stops.length}` : ''}</span>
            {run.full && (
              <button type="button" onClick={close} className="min-h-9 px-2 text-xs font-semibold text-neutral-400 hover:text-white">
                Salir
              </button>
            )}
            <button type="button" onClick={next} className="min-h-9 rounded-full bg-brand-orange px-4 text-xs font-semibold text-black hover:bg-brand-orange-dark">
              {!run.full ? 'Entendido' : last ? 'Terminar' : 'Siguiente'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
