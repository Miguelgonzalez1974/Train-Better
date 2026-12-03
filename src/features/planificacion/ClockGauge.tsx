import { GAUGE_START_DEG, GAUGE_ZONE_DEG, gaugePosition, markerDegrees } from '../../engine/zoneGauge';
import { ZONE_META } from '../shell/HeartZones';
import { BeatingHeart } from './BeatingHeart';
import { useReference, useShownBpm } from './HeartRate';

const CX = 150;
const CY = 150;
const RADIUS = 118;
const GAP_DEG = 2.2;

const point = (deg: number): string => {
  const rad = (deg * Math.PI) / 180;
  return `${(CX + RADIUS * Math.cos(rad)).toFixed(1)} ${(CY + RADIUS * Math.sin(rad)).toFixed(1)}`;
};
/** Un trozo del arco, en el sentido de las agujas del reloj; con más de media vuelta hay que pedir «arco grande» o se dibuja por el otro lado. */
const arc = (from: number, to: number): string => `M${point(from)} A${RADIUS} ${RADIUS} 0 ${to - from > 180 ? 1 : 0} 1 ${point(to)}`;

/**
 * El reloj a pantalla completa con la pulsera conectada: la cifra del tiempo en el centro y alrededor un arco de cinco zonas de pulso
 * (de Muy suave a Máxima, con los colores de siempre) con una marca que dice dónde estás. Debajo del tiempo, el pulso (con un corazón
 * detrás que late a su ritmo) y el nombre de la zona. Sin pulsera no se usa: el reloj se queda como era. La marca y el color usan el pulso suavizado, no saltan con una lectura mala.
 */
export function ClockGauge({ time, backing = true, timeClass = 'text-white' }: { time: string; backing?: boolean; timeClass?: string }) {
  const { bpm } = useShownBpm();
  const reference = useReference();
  const position = bpm === null ? null : gaugePosition(bpm, reference);
  const zone = position ? ZONE_META[position.zone] : null;
  const text = bpm === null ? '—' : String(Math.round(bpm));
  return (
    <svg
      viewBox="0 0 300 262"
      className={`absolute inset-0 h-full w-full ${timeClass}`}
      role="img"
      aria-label={zone ? `Pulso ${text}, zona ${zone.name}. Tiempo ${time}` : `Sin lectura de pulso. Tiempo ${time}`}
      data-testid="hr-fullscreen"
    >
      {backing && <path d={arc(GAUGE_START_DEG, GAUGE_START_DEG + GAUGE_ZONE_DEG * 5)} fill="none" stroke="#000" strokeOpacity={0.6} strokeWidth={30} strokeLinecap="round" />}
      {ZONE_META.map((z, i) => (
        <path
          key={z.name}
          d={arc(GAUGE_START_DEG + GAUGE_ZONE_DEG * i + GAP_DEG, GAUGE_START_DEG + GAUGE_ZONE_DEG * (i + 1) - GAP_DEG)}
          fill="none"
          stroke={z.color}
          strokeWidth={position?.zone === i ? 20 : 13}
          opacity={position === null ? 0.35 : position.zone === i ? 1 : 0.3}
        />
      ))}
      {position && (
        <g style={{ transform: `rotate(${markerDegrees(position.units)}deg)`, transformOrigin: `${CX}px ${CY}px`, transition: 'transform 600ms ease-out' }}>
          <circle cx={CX + RADIUS} cy={CY} r={9} fill="#fff" stroke={zone?.color} strokeWidth={4} />
        </g>
      )}
      <BeatingHeart x={CX} y={204} bpm={bpm} color={zone?.color ?? '#a3a3a3'} backing={backing} />
      <text x={CX} y={168} textAnchor="middle" fill="currentColor" fontSize={time.length > 5 ? 50 : 64} fontWeight={900} style={{ fontVariantNumeric: 'tabular-nums' }} aria-live="off">
        {time}
      </text>
      {/* El número, en blanco sobre el corazón (en el tema claro, `white` es el color oscuro del texto). */}
      <text x={CX} y={209} textAnchor="middle" className={bpm === null ? 'fill-neutral-400' : 'fill-white'} fontSize={30} fontWeight={900} style={{ fontVariantNumeric: 'tabular-nums' }}>
        {text}
      </text>
      <text x={CX} y={252} textAnchor="middle" fill={zone?.color ?? '#a3a3a3'} fontSize={15} fontWeight={700}>
        {zone ? zone.name : 'Sin señal'}
      </text>
    </svg>
  );
}
