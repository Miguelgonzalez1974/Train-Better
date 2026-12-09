/**
 * WODs por intervalos («5 rondas x AMRAP 3 min con 1 min de descanso entre rondas»): el tiempo total está fijado por el formato, así que no se anota
 * como resultado (el resultado son las repeticiones o rondas); solo se enseña como dato. Lee el texto del formato y devuelve los bloques y el descanso.
 */

export interface WodIntervals {
  /** Duración de cada bloque de trabajo, en segundos. */
  blocks: number[];
  /** Descanso entre bloques, en segundos. */
  restSeconds: number;
  /** Trabajo + descansos entre bloques (sin descanso tras el último), en segundos. */
  totalSeconds: number;
}

export function wodIntervalsOf(format: string | undefined | null): WodIntervals | null {
  if (!format) return null;
  const rest = /con (\d+) min de descanso/i.exec(format) ?? /\((\d+) min de descanso/i.exec(format);
  if (!rest) return null;
  const restSeconds = Number(rest[1]) * 60;
  let blocks: number[] | null = null;

  // «5 rondas x AMRAP 3 min …», «5 rondas de AMRAP 4 min …», «3 bloques AMRAP 5 …», «3 bloques de AMRAP 4 (…) …»
  const equal = /(\d+) (?:rondas|bloques)(?: x| de)? AMRAP (\d+)(?: min)?\b/i.exec(format);
  if (equal) blocks = Array.from({ length: Number(equal[1]) }, () => Number(equal[2]) * 60);

  // «Bloques AMRAP 2-2-2-3 con 1 min de descanso entre bloques»
  const listed = /bloques AMRAP (\d+(?:-\d+)+)/i.exec(format);
  if (!blocks && listed) blocks = listed[1].split('-').map((n) => Number(n) * 60);

  if (!blocks || blocks.length < 2 || blocks.some((b) => !(b > 0))) return null;
  const totalSeconds = blocks.reduce((sum, b) => sum + b, 0) + restSeconds * (blocks.length - 1);
  return { blocks, restSeconds, totalSeconds };
}

/** «5 × 3 min con 1 min de descanso · 19 min en total» (o «4 bloques de 2-2-2-3 min…» cuando no son iguales). */
export function describeWodIntervals(iv: WodIntervals): string {
  const min = (s: number) => Math.round((s / 60) * 10) / 10;
  const same = iv.blocks.every((b) => b === iv.blocks[0]);
  const work = same ? `${iv.blocks.length} × ${min(iv.blocks[0])} min` : `${iv.blocks.length} bloques (${iv.blocks.map(min).join('-')} min)`;
  return `${work} con ${min(iv.restSeconds)} min de descanso · ${min(iv.totalSeconds)} min en total`;
}
