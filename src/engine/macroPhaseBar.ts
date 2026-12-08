import type { IntensityRamp, Macrocycle } from '../data/athlete/types';
import { addDaysIso, isoDiffDays, resolvePhaseAtWeek, totalMacrocycleWeeks } from './periodization';

/**
 * Lo que pintan las tarjetas de Objetivos por dentro: la barra de un macrociclo partida en sus fases, las casillas de semanas de un
 * programa de fuerza y los escalones de la rampa de vuelta. Lectura pura: no decide nada que el motor no use ya.
 */

export type MacroPhaseIndex = 1 | 2 | 3 | 4;

export const MACRO_PHASE_LABEL: Record<MacroPhaseIndex, { label: string; short: string }> = {
  1: { label: 'Acumulación', short: 'Acum.' },
  2: { label: 'Intensificación', short: 'Intens.' },
  3: { label: 'Pico', short: 'Pico' },
  4: { label: 'Descarga', short: 'Desc.' },
};

export interface MacroPhaseSegment {
  phaseIndex: MacroPhaseIndex;
  /** Semanas del tramo y semana (0 = la primera del macro) en que empieza. */
  weeks: number;
  startWeek: number;
  /** Ancho en la barra, en %. */
  widthPct: number;
  /** Ya pasado (o en curso), en curso, o por venir. */
  state: 'pasado' | 'actual' | 'futuro';
}

export interface MacroPhaseBar {
  segments: MacroPhaseSegment[];
  totalWeeks: number;
  /** Dónde cae hoy en la barra (0-100), o null si el macro no está en curso. */
  todayPct: number | null;
  /** Frase bajo la barra, o null si el macro no está en curso. */
  line: string | null;
}

const dayText = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('es', { day: 'numeric', month: 'short' }).replace('.', '');

/** La barra de un macrociclo: sus fases seguidas (las semanas iguales juntas), hoy y una frase de dónde estás y cuándo llega el pico. */
export function buildMacroPhaseBar(macro: Macrocycle, todayIso: string): MacroPhaseBar {
  const totalWeeks = totalMacrocycleWeeks(macro);
  const segments: MacroPhaseSegment[] = [];
  for (let w = 0; w < totalWeeks; w++) {
    const { phaseIndex } = resolvePhaseAtWeek(macro, w);
    const last = segments[segments.length - 1];
    if (last && last.phaseIndex === phaseIndex) last.weeks += 1;
    else segments.push({ phaseIndex, weeks: 1, startWeek: w, widthPct: 0, state: 'futuro' });
  }

  const active = todayIso >= macro.startDate && todayIso <= macro.endDate;
  const days = isoDiffDays(macro.startDate, todayIso);
  const currentWeek = Math.min(totalWeeks - 1, Math.max(0, Math.floor(days / 7)));
  for (const s of segments) {
    s.widthPct = (s.weeks / totalWeeks) * 100;
    if (!active) s.state = todayIso > macro.endDate ? 'pasado' : 'futuro';
    else s.state = currentWeek >= s.startWeek + s.weeks ? 'pasado' : currentWeek >= s.startWeek ? 'actual' : 'futuro';
  }
  if (!active) return { segments, totalWeeks, todayPct: null, line: null };

  const todayPct = Math.min(100, Math.max(0, (days / (totalWeeks * 7)) * 100));
  const current = segments.find((s) => s.state === 'actual')!;
  const name = MACRO_PHASE_LABEL[current.phaseIndex].label.toLowerCase();
  const where = current.phaseIndex === 3 ? 'el pico' : name;
  const weekText = current.weeks > 1 ? `, semana ${currentWeek - current.startWeek + 1} de ${current.weeks}` : '';
  const nextPeak = segments.find((s) => s.phaseIndex === 3 && s.startWeek > currentWeek);
  const peakText = nextPeak ? ` El pico empieza el ${dayText(addDaysIso(macro.startDate, nextPeak.startWeek * 7))}.` : '';
  return { segments, totalWeeks, todayPct, line: `Estás en ${where}${weekText}.${peakText}` };
}

export interface RampPart {
  key: 'fuerza' | 'oly' | 'wod';
  label: string;
  weeks: number;
  /** Semana de hoy (0 = la primera), o igual a `weeks` si esa parte ya está a carga completa. */
  weekNow: number;
  /** Primer día a carga completa. */
  fullFrom: string;
}

export interface RampView {
  parts: RampPart[];
  /** Último día de la rampa. */
  endDate: string;
  /** Frase de qué parte llega antes a la carga completa, o null si ya está todo. */
  line: string | null;
}

/** La rampa de vuelta por partes: semanas, en cuál vas y cuándo llega cada una a tu carga completa. */
export function buildRampView(ramp: IntensityRamp, todayIso: string): RampView {
  const elapsed = Math.max(0, Math.floor(isoDiffDays(ramp.startDate, todayIso) / 7));
  const raw: [RampPart['key'], string, number][] = [
    ['fuerza', 'Fuerza', ramp.strengthWeeks],
    ['oly', 'Oly', ramp.olyWeeks],
    ['wod', 'WOD', ramp.wodWeeks],
  ];
  const parts = raw
    .filter(([, , weeks]) => weeks > 0)
    .map(([key, label, weeks]) => ({ key, label, weeks, weekNow: Math.min(elapsed, weeks), fullFrom: addDaysIso(ramp.startDate, weeks * 7) }));
  const maxWeeks = Math.max(1, ...parts.map((p) => p.weeks));
  const endDate = addDaysIso(ramp.startDate, maxWeeks * 7 - 1);

  const going = parts.filter((p) => p.weekNow < p.weeks);
  if (going.length === 0) return { parts, endDate, line: null };
  const first = Math.min(...going.map((p) => p.weeks));
  const firsts = going.filter((p) => p.weeks === first);
  const date = dayText(firsts[0].fullFrom);
  const line =
    firsts.length === going.length
      ? `Todo vuelve a tu carga completa el ${date}.`
      : `${firsts.map((p) => p.label).join(' y ')} ${firsts.length > 1 ? 'llegan' : 'llega'} primero a tu carga completa: el ${date}.`;
  return { parts, endDate, line };
}

/** Lo que toca cada semana de un programa de 4 semanas que se repite (5/3/1, lineal, ruso); vacío si el método no tiene ese patrón. */
const WEEK_TAGS: Partial<Record<string, [string, string, string, string]>> = {
  '531': ['5s', '3s', '5/3/1', 'Desc.'],
  lineal: ['', '', '', 'Pico'],
  ruso: ['', '', '', 'Desc.'],
};

export interface ProgramWeeks {
  total: number;
  /** Semana de hoy (0 = la primera); -1 si aún no ha empezado; `total` si ya terminó. */
  now: number;
  /** Etiqueta bajo cada casilla (puede ser ''). */
  tags: string[];
}

/** Las semanas de un programa de fuerza como casillas: cuántas, en cuál vas y qué toca en cada una si el método lo marca. */
export function buildProgramWeeks(program: { startDate: string; endDate: string; method: string }, todayIso: string): ProgramWeeks {
  const total = Math.max(1, Math.ceil((isoDiffDays(program.startDate, program.endDate) + 1) / 7));
  const now = todayIso < program.startDate ? -1 : todayIso > program.endDate ? total : Math.min(total - 1, Math.floor(isoDiffDays(program.startDate, todayIso) / 7));
  const pattern = WEEK_TAGS[program.method];
  const tags = Array.from({ length: total }, (_, i) => (pattern ? pattern[i % 4] : ''));
  return { total, now, tags };
}
