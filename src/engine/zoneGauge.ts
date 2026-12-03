/**
 * EL ARCO DE ZONAS DEL RELOJ: dónde está el pulso en un arco de cinco tramos iguales (de Muy suave a Máxima) y cómo se suaviza la lectura
 * para que la marca y el color no salten con una lectura mala. Las zonas son las de siempre (`wodHeart.ts`); aquí solo se coloca el pulso.
 * Puro.
 */
import { zoneOf, ZONE_FROM, type HeartReference } from './wodHeart';

/** Dónde empieza el arco, en grados (0 = a la derecha, hacia abajo es positivo): abajo a la izquierda, y gira por arriba. */
export const GAUGE_START_DEG = 135;
/** Lo que ocupa cada zona del arco; cinco zonas = 270°, abierto por abajo. */
export const GAUGE_ZONE_DEG = 54;
/** Cuánto de la diferencia con la lectura nueva se recorre en cada actualización (una por segundo): una lectura suelta mueve poco la marca. */
export const SMOOTHING = 0.4;

/** El pulso que se pinta: la lectura nueva tira del que se pintaba, sin saltar. Sin pintado previo (primera lectura) es la lectura. */
export const smoothBpm = (shown: number | null, reading: number): number => (shown === null ? reading : shown + (reading - shown) * SMOOTHING);

/** Los bordes de cada zona como parte del recorrido entre el reposo (0) y el máximo (1). */
const EDGES = [0, ...ZONE_FROM, 1] as const;

export interface GaugePosition {
  /** La zona, de 0 (Muy suave) a 4 (Máxima). */
  zone: number;
  /** El sitio en el arco, de 0 a 5: la parte entera es la zona y el resto, lo avanzado dentro de ella. */
  units: number;
}

/** Cada zona ocupa el mismo ancho del arco aunque no midan lo mismo en pulsaciones: así la Máxima no queda diminuta. */
export function gaugePosition(bpm: number, ref: HeartReference): GaugePosition {
  const part = (bpm - ref.rest) / Math.max(1, ref.maxRef - ref.rest);
  const zone = zoneOf(bpm, ref) - 1;
  const inside = (part - EDGES[zone]) / (EDGES[zone + 1] - EDGES[zone]);
  return { zone, units: zone + Math.min(1, Math.max(0, inside)) };
}

/** A cuánto late el corazón del reloj: latidos por segundo, con topes para que una lectura rara no lo pare ni lo vuelva loco. */
export const beatRate = (bpm: number): number => Math.min(220, Math.max(40, bpm)) / 60;

/** El ángulo (en grados) al que va la marca para un sitio del arco. */
export const markerDegrees = (units: number): number => GAUGE_START_DEG + GAUGE_ZONE_DEG * units;
