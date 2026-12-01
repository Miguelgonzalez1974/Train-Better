import type { SessionBlockResult } from '../../data/athlete/types';
import { wodWhat } from '../dashboard/sessionCardWod';

/**
 * De qué entreno es el pulso de cada parte del WOD: su nombre («Fran») o, si no lo tiene, sus movimientos («Row · Wall Ball»). Con dos partes
 * (doble WOD) se añade cuál es de las dos.
 */
export function wodLabelsOf(blocks: SessionBlockResult[] | undefined): Partial<Record<1 | 2, string>> {
  const wod = (blocks ?? []).filter((b) => b.block === 'wod');
  const parts = [...new Set(wod.map((b) => (b.wodPart === 2 ? 2 : 1)))].sort() as (1 | 2)[];
  const out: Partial<Record<1 | 2, string>> = {};
  for (const part of parts) {
    const own = wod.filter((b) => (b.wodPart === 2 ? 2 : 1) === part);
    const name = wodWhat(own) || own[0]?.title || 'WOD';
    out[part] = parts.length > 1 ? `${name} (${part}/2)` : name;
  }
  return out;
}
