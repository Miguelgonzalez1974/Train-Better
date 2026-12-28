/** Lo que se escribe en la columna derecha de las filas de una tarjeta y cómo se separa el calentamiento. Sin pantalla: solo texto. */

import type { SessionBlockResult } from '../../data/athlete/types';
import { STRENGTH_WARMUP_SUBGROUP, WOD_WARMUP_SUBGROUP } from '../../engine/warmupSubgroups';

/** Repeticiones sueltas («8», «3-2-1», «6 · 4») llevan «reps» detrás; «30-45 s», «8/pierna» o «máximo» van tal cual. */
export function repsText(reps: string): string {
  if (reps.trim() === '1') return '1 rep';
  return /^[\d,\-\s·]+$/.test(reps) ? `${reps} reps` : reps;
}

/** «5 × 8», «5 × (1+1+1)», «2 olas · 3-2-1», «3 series», «8 reps»; vacío si la entrada no dice cuánto. */
export function doseOf(e: Pick<SessionBlockResult, 'sets' | 'reps' | 'waveSize' | 'complex'>): string {
  const { sets, reps, waveSize, complex } = e;
  if (sets && waveSize && waveSize >= 2 && sets > waveSize && sets % waveSize === 0) {
    return `${sets / waveSize} olas${reps ? ` · ${reps}` : ''}`;
  }
  if (sets && reps) return `${sets} × ${complex ? `(${reps})` : reps}`;
  if (sets) return `${sets} series`;
  return reps ? repsText(reps) : '';
}

/** Una rampa con kilos («5 a 36 kg · 3 a 60 kg») se lee mejor con un escalón por línea. */
export function doseLines(text: string): string[] {
  const parts = text.split(' · ');
  return parts.length > 1 && parts.every((p) => p.includes('kg')) ? parts : [text];
}

export interface WarmupSection {
  label?: string;
  items: SessionBlockResult[];
  /** El consejo del subgrupo, una sola vez: bajo su última parte. */
  note?: string;
}

/** La rampa del WOD se parte en lo que sube el pulso, los movimientos parecidos y los del propio WOD; el resto, por su subgrupo. */
function sectionOf(e: SessionBlockResult): string | undefined {
  if (e.subgroup === STRENGTH_WARMUP_SUBGROUP) return 'Activa el movimiento';
  const forWod = e.subgroup === WOD_WARMUP_SUBGROUP || e.subgroup === 'Específico del WOD';
  // Sin dosis, lo «específico» de las sesiones antiguas es calentamiento general.
  if (!forWod || !e.reps) return e.subgroup === 'Específico del WOD' ? 'General' : e.subgroup;
  if (/\bmin\b/.test(e.reps)) return 'Sube el pulso';
  return e.reps.endsWith('ligeras') ? 'Parecidos, suaves' : 'Con los del WOD';
}

export function warmupSections(entries: SessionBlockResult[]): WarmupSection[] {
  const out: (WarmupSection & { subgroup?: string })[] = [];
  for (const entry of entries) {
    const label = sectionOf(entry);
    const last = out[out.length - 1];
    if (last && last.label === label && last.subgroup === entry.subgroup) last.items.push(entry);
    else out.push({ label, subgroup: entry.subgroup, items: [entry] });
  }
  return out.map((s, i) => {
    const endOfSubgroup = i === out.length - 1 || out[i + 1].subgroup !== s.subgroup;
    const note = endOfSubgroup ? out.find((x) => x.subgroup === s.subgroup)?.items[0]?.notes : undefined;
    return { label: s.label, items: s.items, ...(note ? { note } : {}) };
  });
}
