import { useEffect, useRef } from 'react';
import { beatRate } from '../../engine/zoneGauge';

/** Un corazón centrado en el origen, de 22 × 19. */
const HEART = 'M0 9C-3 6.6-11 2-11-4C-11-7.6-8.5-10-5.5-10C-3-10-1-8.6 0-6.5C1-8.6 3-10 5.5-10C8.5-10 11-7.6 11-4C11 2 3 6.6 0 9Z';
const SCALE = 3.4;
/** Un latido de un segundo: golpe, golpe suave y reposo. El ritmo real se pone acelerando o frenando la animación. */
const BEAT: Keyframe[] = [
  { offset: 0, transform: 'scale(1)', easing: 'ease-out' },
  { offset: 0.12, transform: 'scale(1.12)', easing: 'ease-in' },
  { offset: 0.24, transform: 'scale(1)', easing: 'ease-out' },
  { offset: 0.36, transform: 'scale(1.06)', easing: 'ease-in' },
  { offset: 0.48, transform: 'scale(1)' },
  { offset: 1, transform: 'scale(1)' },
];

/**
 * El corazón que late detrás de las pulsaciones en el reloj, al ritmo del pulso y del color de la zona. Sin lectura (`bpm` null) se queda
 * apagado y quieto; también quieto si el móvil pide menos movimiento. El ritmo cambia sin reiniciar el latido, para que no dé saltos.
 * `backing`: una base negra debajo, para que se distinga cuando el fondo del reloj va teñido.
 */
export function BeatingHeart({ x, y, bpm, color, backing }: { x: number; y: number; bpm: number | null; color: string; backing: boolean }) {
  const ref = useRef<SVGGElement>(null);
  const animation = useRef<Animation | null>(null);
  const beating = bpm !== null;
  useEffect(() => {
    const element = ref.current;
    if (!beating || !element?.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const running = element.animate(BEAT, { duration: 1000, iterations: Infinity });
    animation.current = running;
    return () => {
      running.cancel();
      animation.current = null;
    };
  }, [beating]);
  useEffect(() => {
    const running = animation.current;
    if (bpm === null || !running) return;
    if (running.updatePlaybackRate) running.updatePlaybackRate(beatRate(bpm));
    else running.playbackRate = beatRate(bpm);
  }, [bpm, beating]);

  return (
    <g transform={`translate(${x} ${y})`} aria-hidden="true">
      <g ref={ref} data-testid="hr-heart">
        {backing && <path d={HEART} transform={`scale(${SCALE})`} fill="#000" fillOpacity={0.6} />}
        <path d={HEART} transform={`scale(${SCALE})`} fill={color} fillOpacity={beating ? 0.55 : 0.22} />
      </g>
    </g>
  );
}
