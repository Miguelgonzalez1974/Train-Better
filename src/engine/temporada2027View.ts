/**
 * La «Temporada 2027» para mirarla entera: las 26 barras, los tramos de cada bloque y lo que hay escrito en los días de una semana.
 * Solo lee el plan (`temporada2027.ts`); no monta sesiones ni guarda nada.
 */

import { SEASON_PICKS } from '../data/library/temporada2027Picks';
import { seasonGymFor } from './seasonGymDose';
import { getCatalogWod } from './wodCatalog';
import { getWodProfile } from './wodProfile';
import { localizeWodText } from './wodUnits';
import { BUILTIN_COMPLEXES, complexNotation } from '../data/complexes';
import { getMovementById } from '../data/movements';
import type { PersonalRecords } from '../data/athlete/types';
import { roundToNearestPlate } from './oneRepMaxTables';
import {
  TEMPORADA_END,
  TEMPORADA_WEEKS,
  temporadaDay,
  temporadaMonday,
  type TemporadaBlock,
  type TemporadaDay,
  type TemporadaLift,
  type TemporadaOly,
  type TemporadaWeek,
} from './temporada2027';

function addDays(iso: string, days: number): string {
  const d = new Date(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)) + days));
  return d.toISOString().slice(0, 10);
}

export interface SeasonBar {
  week: TemporadaWeek;
  monday: string;
  /** Alto de la barra, de 0 a 1: según el % de fuerza; los tests van a tope y el cierre casi a ras. */
  height: number;
}

export function seasonBars(): SeasonBar[] {
  const pcts = TEMPORADA_WEEKS.filter((w) => w.pct > 0).map((w) => w.pct);
  const min = Math.min(...pcts);
  const max = Math.max(...pcts);
  return TEMPORADA_WEEKS.map((week) => ({
    week,
    monday: temporadaMonday(week.n),
    height: week.block === 'tests' ? 1 : week.pct === 0 ? 0.12 : 0.3 + (0.7 * (week.pct - min)) / (max - min),
  }));
}

export interface SeasonStretch {
  block: TemporadaBlock;
  from: number;
  to: number;
  /** Del lunes de la primera semana al sábado de la última. */
  start: string;
  end: string;
}

export function seasonStretches(): SeasonStretch[] {
  const out: SeasonStretch[] = [];
  for (const w of TEMPORADA_WEEKS) {
    const last = out[out.length - 1];
    const saturday = addDays(temporadaMonday(w.n), 5);
    const end = saturday > TEMPORADA_END ? TEMPORADA_END : saturday;
    if (last && last.block === w.block) {
      last.to = w.n;
      last.end = end;
    } else out.push({ block: w.block, from: w.n, to: w.n, start: temporadaMonday(w.n), end });
  }
  return out;
}

export interface PlanLine {
  label: 'Gimnasia' | 'Fuerza' | 'Oly' | 'Test' | 'WOD' | 'Después' | 'Descanso';
  text: string;
}

export interface PlanDay {
  date: string;
  lines: PlanLine[];
}

const LIFT_PR: Record<TemporadaLift['movementId'], keyof PersonalRecords> = {
  'back-squat': 'backSquat',
  'bench-press': 'benchPress',
  'strict-press': 'strictPress',
  deadlift: 'deadlift',
  'front-squat': 'frontSquat',
};

const TEST_WOD_TEXT: Record<NonNullable<TemporadaDay['testWod']>, string> = { fran: 'Fran', row2k: '2 km de remo', row5k: '5 km de remo' };

const nameOf = (id: string): string => getMovementById(id)?.name ?? id;

/** « · 90 kg», o nada si falta la marca: los mismos kilos que pondrá la sesión, sin recortes del día. */
function kgText(pr: number | undefined, pct: number): string {
  return pr && pr > 0 ? ` · ${String(roundToNearestPlate((pr * pct) / 100)).replace('.', ',')} kg` : '';
}

function liftText(l: TemporadaLift, prs: PersonalRecords): string {
  if (l.max) return `${nameOf(l.movementId)} · máximo`;
  return `${nameOf(l.movementId)} ${l.sets}×${l.reps} · ${l.pct} %${kgText(prs[LIFT_PR[l.movementId]], l.pct)}`;
}

function olyText(o: TemporadaOly, prs: PersonalRecords): string {
  if (o.max) return `${nameOf(o.movementId)} · máximo`;
  const kg = kgText(o.movementId === 'snatch' ? prs.snatch : prs.cleanAndJerk, o.pct);
  const complex = BUILTIN_COMPLEXES.find((c) => c.id === o.complexId);
  if (complex) return `${complex.name} ${o.sets}×(${complexNotation(complex)}) · ${o.pct} %${kg}`;
  if (o.waves) return `${nameOf(o.movementId)} · 2 olas 3-2-1 · ${o.pct} %${kg}`;
  return `${nameOf(o.movementId)} ${o.sets}×${o.reps} · ${o.pct} %${kg}`;
}

function gymText(day: TemporadaDay): string {
  const names = day.skills.map((s) => (s === 'hsw' ? 'handstand walk' : 'muscle-up'));
  if (names.length === 0) return '';
  const text = names.join(' y ');
  return day.lightSkills ? `${text} suaves; luego aeróbico suave` : text;
}

/** El WOD fijado para ese día, con lo que suele durar; `null` los días sin él (jueves, tests y descansos). */
function wodText(date: string): string | null {
  const wod = getCatalogWod(SEASON_PICKS[date] ?? '');
  if (!wod) return null;
  const minutes = getWodProfile(wod.id)?.expectedMin;
  return `${minutes ? `unos ${Math.round(minutes)} min\n` : ''}${localizeWodText(wod.text.replace(/\s*Repeat from [^\n]*$/i, ''))}`;
}

/** Los días de lunes a sábado de la semana `n`, con lo que el plan tiene escrito. */
export function seasonWeekDays(n: number, prs: PersonalRecords): PlanDay[] {
  return [0, 1, 2, 3, 4, 5].map((offset) => {
    const date = addDays(temporadaMonday(n), offset);
    const day = temporadaDay(date);
    if (!day) return { date, lines: [{ label: 'Descanso', text: 'Fuera de la temporada' }] };
    if (day.rest) return { date, lines: [{ label: 'Descanso', text: day.rest }] };
    const lines: PlanLine[] = [];
    const gym = gymText(day);
    if (gym) lines.push({ label: 'Gimnasia', text: gym.charAt(0).toUpperCase() + gym.slice(1) });
    const strength: PlanLine[] = day.strength.map((l) => ({ label: 'Fuerza', text: liftText(l, prs) }));
    const oly: PlanLine[] = day.oly.map((o) => ({ label: 'Oly', text: olyText(o, prs) }));
    lines.push(...(day.olyFirst ? [...oly, ...strength] : [...strength, ...oly]));
    if (day.testWod) lines.push({ label: 'Test', text: TEST_WOD_TEXT[day.testWod] });
    if (day.gymTest) lines.push({ label: 'Test', text: 'Máximo de muscle-ups y metros de handstand walk' });
    const wod = day.testWod ? null : wodText(date);
    if (wod) lines.push({ label: 'WOD', text: wod });
    const piece = seasonGymFor(date);
    if (piece) lines.push({ label: 'Después', text: `${nameOf(piece)} (la cantidad sale de lo que vengas haciendo)` });
    return { date, lines };
  });
}
