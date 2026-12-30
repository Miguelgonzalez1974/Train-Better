import { useEffect, useRef, useState } from 'react';
import { useClockActive } from '../../lib/clockState';
import { rexVoice } from '../../lib/rexVoice';
import { useBlockingOverlay } from '../../lib/useBlockingOverlay';
import { RexMascot } from '../objetivos/RexMascot';
import { GUIDE_TEXT, type GuideId } from './rexGuide';

/** Lo que tarda en salir, para que la pantalla se haya asentado. */
const SETTLE_MS = 900;
/** Cuánto espera a que lo toques antes de volver a su esquina. */
const STAY_MS = 8000;
/** Alto del hueco que abre, y lo que la barra de pestañas tapa por abajo. */
const SLOT_PX = 76;
const NAV_PX = 64;

const still = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Rex fuera de su esquina: un hueco justo debajo de la tarjeta a la que señala, así no tapa ningún botón y se mueve con la página. Si el hueco
 * no se ve sin desplazar, se queda en la esquina.
 */
export function RexGuide({ id, onArrive, onGo, onLeave }: { id: GuideId; onArrive: () => void; onGo: () => void; onLeave: () => void }) {
  const slot = useRef<HTMLDivElement>(null);
  const rex = useRef<HTMLSpanElement>(null);
  const [here, setHere] = useState(false);
  const blocked = useBlockingOverlay();
  const clock = useClockActive();

  useEffect(() => {
    if (here || blocked || clock) return;
    const timer = window.setTimeout(() => {
      const box = slot.current?.getBoundingClientRect();
      if (!box || box.top < 0 || box.top + SLOT_PX > window.innerHeight - NAV_PX || rexVoice.recently('toured')) return;
      rexVoice.mark('guided');
      setHere(true);
      onArrive();
    }, SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [here, blocked, clock]); // eslint-disable-line react-hooks/exhaustive-deps

  // Se vuelve solo, o en cuanto abres otra cosa o arrancas el reloj.
  useEffect(() => {
    if (!here) return;
    if (blocked || clock) {
      onLeave();
      return;
    }
    const timer = window.setTimeout(onLeave, STAY_MS);
    return () => window.clearTimeout(timer);
  }, [here, blocked, clock]); // eslint-disable-line react-hooks/exhaustive-deps

  // El viaje desde la esquina; con la sesión hecha, además salta.
  useEffect(() => {
    const el = rex.current;
    if (!here || !el || typeof el.animate !== 'function' || still()) return;
    const box = el.getBoundingClientRect();
    const dx = window.innerWidth - 48 - (box.left + box.width / 2);
    const dy = window.innerHeight - 116 - (box.top + box.height / 2);
    el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }], { duration: 550, easing: 'cubic-bezier(.3,1.3,.5,1)' });
    if (id === 'hecha') el.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-10px)' }, { transform: 'translateY(0)' }], { duration: 600, delay: 600, iterations: 4 });
  }, [here, id]);

  // Sin estar aún, ocupa cero y se come la separación de la lista.
  return (
    <div ref={slot} className={here ? 'flex h-[76px] items-center justify-end' : '-mt-3 h-0'}>
      {here && (
        <button type="button" onClick={onGo} className="flex items-center gap-2 pr-1 active:scale-95" data-testid="rex-guide" data-guide={id}>
          <span role="status" className="animate-section-in rounded-2xl rounded-br-sm bg-brand-orange px-3.5 py-2 text-[13px] font-semibold text-black motion-reduce:animate-none">
            {GUIDE_TEXT[id]}
          </span>
          <span ref={rex} className="relative flex h-[68px] w-[68px] shrink-0 items-center justify-center rounded-full border border-brand-orange bg-brand-surface shadow-xl shadow-black/40">
            <RexMascot size={50} mood={id === 'entrenar' ? 'lift' : id === 'hecha' ? 'happy' : 'think'} />
          </span>
        </button>
      )}
    </div>
  );
}
