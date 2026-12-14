import type { MovementPattern } from '../data/movements/types';
import { doubleWodDayIndex, isStrengthOnlyDay, type OlyFamily } from './periodization';
import { stalledOlyFamily, stalledStrengthPattern, type ResponseProfile } from './responseProfile';
import { PHASE_DOMINANT_ENERGY, type EnergySystem, type WodDomain } from './wodDomains';

/**
 * Planificador de microciclo: en vez de decidir cada dia en aislamiento (ciclo crudo de patron +
 * parche reactivo de "esta semana falta X"), reparte los patrones de fuerza y las familias de oly
 * sobre LA SEMANA ENTERA de una vez — como hace un coach de verdad: primero dibuja la semana
 * (cuantas sentadillas, cuantas bisagras, familias de oly alternadas, mismo patron nunca en dias
 * seguidos), luego se rellena cada dia.
 *
 * Es una CAPA DE PREFERENCIA, no un reemplazo: `generateDailySession` pasa el patron/familia
 * planificados a `buildStrengthBlock`/`buildOlyBlock` como base, y encima siguen actuando por dia
 * el forzado por objetivo, la sustitucion por dolor, el anti-repeticion entre semanas y toda la
 * autorregulacion. Sin macrociclo activo no se construye plan y el motor cae al comportamiento
 * anterior exacto.
 *
 * Determinista por `${macroId}:${weekNumber}`: la semana es estable (regenerar un dia no rebaraja
 * el resto) pero cada semana del macro sale distinta.
 */

export interface MicrocyclePlan {
  weekNumber: number;
  phase: 1 | 2 | 3 | 4;
  /** Patron de fuerza por `trainingDayIndex` (0..n-1). Los slots que no haran fuerza (dia de solo
   *  metcon, dia de recuperacion de n=6) tambien llevan uno — se ignora aguas abajo. */
  strengthPattern: MovementPattern[];
  /** Familia de oly por `trainingDayIndex`. */
  olyFamily: OlyFamily[];
  /** `true` en el último día de oly de la semana: ese día cierra combinando snatch y clean&jerk
   *  (estilo Day 5 de Mayhem Burgener). Solo se marca si la semana tuvo ≥2 días de oly separados. */
  olyCombined: boolean[];
  /** `true` en el día de la semana que lleva un complejo de oly: el primer día de cada familia (una vez snatch y una vez clean),
   *  sin contar el día combinado. Ver `engine/olyComplexes.ts`. */
  olyComplex?: boolean[];
  /** `true` en el día de clean de la semana que lleva el Clean & Jerk completo, también en las semanas técnicas (si no, entre semana casi nunca salía):
   *  el último día de la familia clean que no lleva complejo. Ver `buildOlyBlock`. */
  olyJerk?: boolean[];
  /** Sistema energetico del WOD por `trainingDayIndex` — rota alrededor del dominante de la fase para
   *  que dos dias seguidos no repitan estimulo metabolico. Los slots sin WOD (recuperacion de n=6)
   *  llevan el dominante como relleno inocuo. */
  energySystem: EnergySystem[];
  /** Dominio que manda en el WOD de cada `trainingDayIndex` (barra / gimnasticos / cardio) — repartido
   *  para que los WODs de la semana queden equilibrados. Ver `planWodDomains`. */
  wodDomain: WodDomain[];
  /** Intensidad relativa del dia por `trainingDayIndex` — onda dura/media/suave para que la semana
   *  no sea plana y dos dias exigentes no caigan seguidos. El dia 0 (benchmark) siempre es 'alta'. */
  dayIntensity: DayIntensity[];
}

export type DayIntensity = 'alta' | 'media' | 'baja';

/**
 * Lo que el diagnostico del atleta inclina en la semana (ver `engine/programmingEmphasis.ts`): un empujon dentro de lo que ya hay,
 * nunca una estructura nueva. Todo opcional; sin nada, la semana sale exactamente como antes.
 */
export interface EmphasisLevers {
  /** Sistema energetico con margen: la semana lleva dos dias de WOD de ese tipo (uno si hay pocos WODs). */
  engine?: 'base-aerobica' | 'umbral' | 'potencia';
  /** Patron de fuerza con margen: gana el dia libre del reparto semanal. */
  pattern?: 'squat' | 'hinge' | 'horizontalPush' | 'verticalPush';
  /** Familia de oly con margen: empieza la alternancia de la semana. */
  olyFamily?: 'snatch' | 'clean';
  /** Gimnasticos con margen: un WOD mas liderado por gimnasticos. */
  gymnastics?: boolean;
}

/**
 * Onda de intensidad de la semana por `trainingDayIndex` (el dia 0 se fuerza a 'alta' — es el
 * benchmark). Plantillas fijas por frecuencia, hechas a mano: ningun dia 'alta' pegado a otro, y
 * siempre al menos un dia 'baja' que actue de valle. En Descarga nada sube de 'media'.
 */
const INTENSITY_TEMPLATE: Record<3 | 4 | 5 | 6, DayIntensity[]> = {
  3: ['alta', 'baja', 'media'],
  4: ['alta', 'media', 'baja', 'alta'],
  5: ['alta', 'media', 'alta', 'baja', 'media'],
  6: ['alta', 'media', 'alta', 'baja', 'media', 'baja'],
};

export function planDayIntensity(trainingDaysPerWeek: 3 | 4 | 5 | 6, phase: 1 | 2 | 3 | 4): DayIntensity[] {
  const out = [...INTENSITY_TEMPLATE[trainingDaysPerWeek]];
  // El dia de recuperacion activa de n=6 (jueves) es siempre valle.
  if (trainingDaysPerWeek === 6) out[3] = 'baja';
  // Semana de descarga: se recorta el techo, nada exigente.
  if (phase === 4) return out.map((d) => (d === 'alta' ? 'media' : d));
  return out;
}

/** Los 4 patrones que el bloque de fuerza cicla (STRENGTH_PATTERN_CYCLE). */
type StrengthPattern = 'squat' | 'hinge' | 'verticalPush' | 'horizontalPush';
const STRENGTH_PATTERNS: StrengthPattern[] = ['squat', 'hinge', 'verticalPush', 'horizontalPush'];
const isStrengthPattern = (p: MovementPattern): p is StrengthPattern =>
  (STRENGTH_PATTERNS as MovementPattern[]).includes(p);

/**
 * Peso relativo de cada patron por fase — cuanto "presupuesto" de sesiones de fuerza se lleva a la
 * semana. Acumulacion carga mas la sentadilla y la bisagra (base de volumen); hacia el pico y en
 * descarga se aplana.
 */
const PATTERN_WEIGHT: Record<1 | 2 | 3 | 4, Record<StrengthPattern, number>> = {
  1: { squat: 4, hinge: 3, verticalPush: 2, horizontalPush: 2 },
  2: { squat: 3, hinge: 2, verticalPush: 2, horizontalPush: 2 },
  3: { squat: 3, hinge: 2, verticalPush: 2, horizontalPush: 2 },
  4: { squat: 2, hinge: 2, verticalPush: 2, horizontalPush: 2 },
};

/** Hash de string -> semilla de 32 bits (para el PRNG determinista de la semana). */
function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** mulberry32 — PRNG determinista pequeño. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(xs: T[], rand: () => number): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Reordena la bolsa para que no queden dos elementos iguales seguidos siempre que sea posible. */
function spaceOut<T>(bag: T[]): T[] {
  const remaining = [...bag];
  const out: T[] = [];
  while (remaining.length > 0) {
    let pick = remaining.findIndex((p) => p !== out[out.length - 1]);
    if (pick === -1) pick = 0; // solo queda el mismo elemento: no hay mas remedio
    out.push(remaining[pick]);
    remaining.splice(pick, 1);
  }
  return out;
}

/**
 * Menu de sistemas energeticos por fase, en orden de prioridad. El primero es el dominante de la
 * fase (mismo que `PHASE_DOMINANT_ENERGY`); los siguientes son los contrastes que la semana rota
 * para no encadenar el mismo estimulo. La cobertura la marca el conjunto de sistemas distintos del
 * menu; los dias que sobren se rellenan con el dominante.
 *  - Acumulacion: base aerobica manda, con un dia de umbral y uno de potencia para no perder chispa.
 *  - Intensificacion: umbral manda, potencia arriba y un dia aerobico de descarga activa.
 *  - Pico: potencia manda, umbral como unico contraste — nada de dias largos aerobicos esta semana.
 *  - Descarga: casi todo recuperacion, algun dia de aerobico continuo algo mas largo.
 */
const PHASE_ENERGY_MENU: Record<1 | 2 | 3 | 4, EnergySystem[]> = {
  1: ['base-aerobica', 'umbral', 'potencia'],
  2: ['umbral', 'potencia', 'base-aerobica'],
  3: ['potencia', 'umbral'],
  4: ['recuperacion', 'base-aerobica'],
};

/**
 * Reordena por conteo: en cada paso coloca el elemento con mas repeticiones pendientes que no sea el
 * ultimo colocado. Optimo para "no dos iguales seguidos" cuando es alcanzable (el `spaceOut` greedy
 * de arriba, pensado para repartos casi planos como los patrones de fuerza, deja adyacencias
 * evitables cuando un elemento domina 3:1 como pasa en los menus de energia).
 */
function spaceOutByCount<T>(bag: T[]): T[] {
  const counts = new Map<T, number>();
  for (const x of bag) counts.set(x, (counts.get(x) ?? 0) + 1);
  const out: T[] = [];
  while (out.length < bag.length) {
    const last = out[out.length - 1];
    const live = [...counts.entries()].filter(([, c]) => c > 0);
    const avoidingLast = live.filter(([x]) => x !== last);
    const [pick] = (avoidingLast.length > 0 ? avoidingLast : live).sort((a, b) => b[1] - a[1])[0];
    out.push(pick);
    counts.set(pick, counts.get(pick)! - 1);
  }
  return out;
}

/** `trainingDayIndex` de los dias que haran WOD generado esta semana — todos menos el de recuperacion de n=6. */
function wodDoingSlots(n: 3 | 4 | 5 | 6): number[] {
  const recoveryIdx = n === 6 ? 3 : -1;
  const slots: number[] = [];
  for (let idx = 0; idx < n; idx++) if (idx !== recoveryIdx) slots.push(idx);
  return slots;
}

/**
 * Reparte los sistemas energeticos sobre los dias de WOD de la semana: cubre cada sistema del menu
 * de la fase, rellena los dias sobrantes con el dominante, baraja de forma determinista y separa
 * iguales adyacentes para que dos dias seguidos no lleven el mismo estimulo metabolico.
 */
function allocateEnergySystems(wodSlotCount: number, phase: 1 | 2 | 3 | 4, rand: () => number): EnergySystem[] {
  if (wodSlotCount <= 0) return [];
  const menu = PHASE_ENERGY_MENU[phase];
  const bag: EnergySystem[] = [...new Set(menu)].slice(0, wodSlotCount);
  while (bag.length < wodSlotCount) bag.push(menu[0]);
  return spaceOutByCount(shuffle(bag, rand));
}

/**
 * Sistema energetico del WOD por `trainingDayIndex` para una semana concreta del macrociclo. La fase
 * fija el dominante (`PHASE_DOMINANT_ENERGY`) y los dias de WOD rotan a su alrededor (ver
 * `PHASE_ENERGY_MENU`). Los slots sin WOD generado (dia de recuperacion de n=6) llevan el dominante
 * como relleno inocuo.
 *
 * PRNG propio sembrado en `${macroId}:${weekNumber}:energy` — NO comparte el flujo con el reparto de
 * fuerza/oly, asi que este resultado se puede reconstruir para cualquier semana pasada o futura solo
 * con `(macroId, weekNumber, phase, trainingDaysPerWeek)`, sin conocer el estado del atleta ese dia.
 * Eso lo usa el Dashboard (`conditioningBalance.ts`) para el reparto planificado del bloque.
 */
export function planEnergySystems(
  macroId: string,
  weekNumber: number,
  phase: 1 | 2 | 3 | 4,
  trainingDaysPerWeek: 3 | 4 | 5 | 6,
  engineBias?: EmphasisLevers['engine'],
): EnergySystem[] {
  const rand = mulberry32(hashSeed(`${macroId}:${weekNumber}:energy`));
  const wodSlots = wodDoingSlots(trainingDaysPerWeek);
  const allocated = allocateEnergySystems(wodSlots.length, phase, rand);
  const out: EnergySystem[] = Array.from({ length: trainingDaysPerWeek }, () => PHASE_DOMINANT_ENERGY[phase]);
  wodSlots.forEach((slotIdx, i) => {
    out[slotIdx] = allocated[i];
  });
  return applyEngineBias(out, engineBias, phase, trainingDaysPerWeek);
}

/**
 * Sesgo del diagnostico sobre el reparto de sistemas energeticos: asegura dos dias de WOD del sistema con margen (uno si la semana
 * tiene menos de cuatro WODs), cambiando el de un sistema repetido y sin dejar dos iguales seguidos si se puede. Nunca en la
 * descarga, ni el aerobico largo en el pico. El dia 0 (benchmark) no se toca. Determinista.
 */
function applyEngineBias(systems: EnergySystem[], bias: EmphasisLevers['engine'], phase: 1 | 2 | 3 | 4, n: 3 | 4 | 5 | 6): EnergySystem[] {
  if (!bias || phase === 4 || (bias === 'base-aerobica' && phase === 3)) return systems;
  const slots = wodDoingSlots(n).filter((s) => s !== 0);
  if (slots.length === 0) return systems;
  const target = slots.length >= 4 ? 2 : 1;
  const out = [...systems];
  while (slots.filter((s) => out[s] === bias).length < target) {
    const counts = new Map<EnergySystem, number>();
    for (const s of slots) counts.set(out[s], (counts.get(out[s]) ?? 0) + 1);
    const candidates = slots.filter((s) => out[s] !== bias);
    if (candidates.length === 0) break;
    // Primero el sistema mas repetido (no se pierde ninguno de la fase); a igualdad, el que deja menos iguales juntos y el mas tardio.
    const touching = (s: number) => (out[s - 1] === bias ? 1 : 0) + (out[s + 1] === bias ? 1 : 0);
    candidates.sort((a, b) => counts.get(out[b])! - counts.get(out[a])! || touching(a) - touching(b) || b - a);
    out[candidates[0]] = bias;
  }
  return out;
}

/** Dominio "natural" de cada sistema energetico — desempata cuando la semana esta equilibrada. */
const ENERGY_DOMAIN_AFFINITY: Record<EnergySystem, WodDomain> = {
  'base-aerobica': 'monostructural',
  umbral: 'gymnastics',
  potencia: 'weighted',
  recuperacion: 'monostructural',
};
const WOD_DOMAIN_ORDER: WodDomain[] = ['gymnastics', 'weighted', 'monostructural'];
const MONO_HEAVY_ENERGY = new Set<EnergySystem>(['base-aerobica', 'recuperacion']);

/**
 * Reparte que dominio manda en cada WOD generado de la semana: equilibra los tres (barra, gimnasticos,
 * cardio) en vez de dejarlo al azar dia a dia, sin repetir el mismo dos dias seguidos, y a igualdad
 * favorece el dominio natural del sistema energetico del dia. Determinista y sin PRNG. El slot 0 es el
 * dia de benchmark (no genera WOD) y no cuenta para el reparto.
 */
export function planWodDomains(n: 3 | 4 | 5 | 6, energySystem: EnergySystem[], gymnasticsBias = false): WodDomain[] {
  // Con los gimnasticos con margen, empiezan un paso por detras en la cuenta: ganan un WOD mas del reparto.
  const counts: Record<WodDomain, number> = { gymnastics: gymnasticsBias ? -1 : 0, weighted: 0, monostructural: 0 };
  const out: WodDomain[] = Array.from({ length: n }, () => 'gymnastics');
  let prev: WodDomain | null = null;
  for (const slot of wodDoingSlots(n)) {
    if (slot === 0) continue;
    // Base aerobica y recuperacion ya exigen 2 de 3 movimientos ciclicos (`monoFloor` del sistema
    // energetico): ese dia es de cardio por definicion, y asignarle barra o gimnasticos como "lider"
    // seria una promesa que el WOD no puede cumplir.
    if (MONO_HEAVY_ENERGY.has(energySystem[slot])) {
      out[slot] = 'monostructural';
      counts.monostructural++;
      prev = 'monostructural';
      continue;
    }
    const preferred = ENERGY_DOMAIN_AFFINITY[energySystem[slot]];
    const score = (d: WodDomain) => counts[d] * 10 + (d === preferred ? 0 : 3) + (d === prev ? 100 : 0);
    const best = [...WOD_DOMAIN_ORDER].sort((a, b) => score(a) - score(b))[0];
    out[slot] = best;
    counts[best]++;
    prev = best;
  }
  return out;
}

/** `trainingDayIndex` de los slots que de verdad haran bloque de fuerza esta semana. */
function strengthDoingSlots(n: 3 | 4 | 5 | 6, doubleIdx: number): number[] {
  // Todos los días de entreno llevan fuerza + oly (los 4 principales cada día). El único día sin
  // bloque de fuerza es el de recuperación activa de mitad de semana en el calendario de 6 días.
  // Antes se excluían los días de "solo metcon" de la fase pico; ahora esos días siguen haciendo
  // fuerza y oly pero en técnico-ligero (ver `technicalLight` en generateSession).
  // Tampoco el dia de doble WOD (solo acondicionamiento), cuando esta semana lo tiene (`doubleIdx` >= 0).
  const recoveryIdx = n === 6 ? 3 : -1;
  const slots: number[] = [];
  for (let idx = 0; idx < n; idx++) {
    if (idx === recoveryIdx || idx === doubleIdx) continue;
    slots.push(idx);
  }
  return slots;
}

function allocatePatterns(
  slotCount: number,
  phase: 1 | 2 | 3 | 4,
  responseProfile: ResponseProfile,
  avoidedPatterns: Set<MovementPattern>,
  goalForcedPattern: StrengthPattern | null,
  rand: () => number,
  emphasisPattern: StrengthPattern | null = null,
): StrengthPattern[] {
  if (slotCount <= 0) return [];

  const weight: Record<StrengthPattern, number> = { ...PATTERN_WEIGHT[phase] };
  for (const p of STRENGTH_PATTERNS) if (avoidedPatterns.has(p)) weight[p] = 0;
  const stalled = stalledStrengthPattern(responseProfile);
  if (stalled && isStrengthPattern(stalled) && weight[stalled] > 0) weight[stalled] += 2;
  if (goalForcedPattern && !avoidedPatterns.has(goalForcedPattern)) weight[goalForcedPattern] += 2;
  if (emphasisPattern && weight[emphasisPattern] > 0) weight[emphasisPattern] += 2;

  const avail = STRENGTH_PATTERNS.filter((p) => weight[p] > 0);
  if (avail.length === 0) {
    // Todos los patrones bajo aviso de dolor (extremo) — reparto plano, la sustitucion por dolor de
    // `buildStrengthBlock` se encarga dia a dia.
    return Array.from({ length: slotCount }, (_, i) => STRENGTH_PATTERNS[i % STRENGTH_PATTERNS.length]);
  }

  const totalW = avail.reduce((s, p) => s + weight[p], 0);
  const counts = new Map<StrengthPattern, number>();
  for (const p of avail) counts.set(p, Math.max(0, Math.round((weight[p] / totalW) * slotCount)));

  const sum = () => [...counts.values()].reduce((s, c) => s + c, 0);
  // Ajuste de redondeo hasta cuadrar con slotCount.
  while (sum() > slotCount) {
    const p = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
    counts.set(p, counts.get(p)! - 1);
  }
  while (sum() < slotCount) {
    // Al patron con mas peso relativo por slot ya asignado (mayor deficit proporcional).
    const p = avail.sort((a, b) => weight[b] / (counts.get(b)! + 1) - weight[a] / (counts.get(a)! + 1))[0];
    counts.set(p, counts.get(p)! + 1);
  }

  // Ningun patron se lleva mas de ~la mitad de los dias de fuerza de la semana. Un sesgo por
  // objetivo o por estancamiento da MAS frecuencia a un patron, no monopoliza la semana entera —
  // aunque el peso diga "hinge x3 de 4", sigue habiendo un dia de sentadilla y uno de press. El
  // excedente pasa al patron disponible con menos slots (a igualdad, el de mas peso).
  if (avail.length >= 2) {
    const maxPerPattern = Math.max(1, Math.ceil(slotCount / 2));
    for (const p of avail) {
      while ((counts.get(p) ?? 0) > maxPerPattern) {
        const recipient = avail
          .filter((q) => q !== p && (counts.get(q) ?? 0) < maxPerPattern)
          .sort((a, b) => counts.get(a)! - counts.get(b)! || weight[b] - weight[a])[0];
        if (!recipient) break;
        counts.set(p, counts.get(p)! - 1);
        counts.set(recipient, counts.get(recipient)! + 1);
      }
    }
  }

  // Garantiza al menos un slot para el patron del objetivo forzado.
  if (goalForcedPattern && !avoidedPatterns.has(goalForcedPattern) && (counts.get(goalForcedPattern) ?? 0) === 0) {
    const donor = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
    counts.set(donor, counts.get(donor)! - 1);
    counts.set(goalForcedPattern, 1);
  }

  const bag: StrengthPattern[] = [];
  for (const [p, c] of counts) for (let i = 0; i < c; i++) bag.push(p);
  return spaceOut(shuffle(bag, rand));
}

/**
 * Reparto semanal por días ("split"): cada día de fuerza tiene su patrón fijo, en este orden — piernas (sentadilla y sus
 * variantes), pecho (press horizontal), hombro (press vertical) y peso muerto (bisagra). Con 6 días eso es lunes, martes,
 * miércoles y viernes; con 3-4 días manda la prioridad piernas, pecho, peso muerto, hombro. El día que sobra (el sábado
 * de 6 días, el quinto de 5) es LIBRE: va al patrón que más lo necesita (el de un objetivo, el estancado, o el que más
 * pesa en la fase), distinto del día anterior. Si en una semana el viernes se lo queda el doble WOD, el peso muerto pasa al
 * día libre para no perder la bisagra de la semana.
 */
const SPLIT_ORDER: Record<3 | 4 | 5 | 6, StrengthPattern[]> = {
  3: ['squat', 'horizontalPush', 'hinge'],
  4: ['squat', 'horizontalPush', 'hinge', 'verticalPush'],
  5: ['squat', 'horizontalPush', 'verticalPush', 'hinge'],
  6: ['squat', 'horizontalPush', 'verticalPush', 'hinge'],
};

function allocateSplitPatterns(
  slotCount: number,
  n: 3 | 4 | 5 | 6,
  phase: 1 | 2 | 3 | 4,
  responseProfile: ResponseProfile,
  avoidedPatterns: Set<MovementPattern>,
  goalForcedPattern: StrengthPattern | null,
  rand: () => number,
  emphasisPattern: StrengthPattern | null = null,
): StrengthPattern[] {
  const fixed = SPLIT_ORDER[n].slice(0, slotCount);
  if (slotCount <= fixed.length) return fixed;

  // Dia libre: patron de mas peso (fase + estancado + objetivo), sin el del dia anterior ni uno bajo aviso de molestia.
  const weight: Record<StrengthPattern, number> = { ...PATTERN_WEIGHT[phase] };
  const stalled = stalledStrengthPattern(responseProfile);
  if (stalled && isStrengthPattern(stalled)) weight[stalled] += 2;
  if (goalForcedPattern) weight[goalForcedPattern] += 2;
  if (emphasisPattern && !avoidedPatterns.has(emphasisPattern)) weight[emphasisPattern] += 3;
  // Ni el del dia anterior ni el del lunes siguiente (la sentadilla): nunca el mismo patron en dos dias de entreno seguidos
  // (el sabado o el quinto dia de 5 dejan un hueco de descanso antes del lunes).
  const previous = fixed[fixed.length - 1];
  const nextWeekOpener = SPLIT_ORDER[n][0];
  const candidates = shuffle(STRENGTH_PATTERNS, rand).filter((p) => p !== previous && p !== nextWeekOpener && !avoidedPatterns.has(p));
  const free = [...(candidates.length > 0 ? candidates : STRENGTH_PATTERNS)].sort((a, b) => weight[b] - weight[a])[0];
  return [...fixed, ...Array.from({ length: slotCount - fixed.length }, () => free)];
}

export function buildMicrocyclePlan(input: {
  /** Reparto semanal por días en vez del adaptativo — ver `allocateSplitPatterns`. */
  weeklySplit?: boolean;
  macroId: string;
  /** Semana del macrociclo, 1-indexada. */
  weekNumber: number;
  /** Fase de mesociclo ya resuelta (incluye descargas forzadas). */
  phase: 1 | 2 | 3 | 4;
  trainingDaysPerWeek: 3 | 4 | 5 | 6;
  responseProfile: ResponseProfile;
  /** Patrones bajo aviso de molestia activo. */
  avoidedPatterns: Set<MovementPattern>;
  /** Patron del levantamiento de un objetivo de fuerza intensivo, si lo hay — se le reserva sitio. */
  goalForcedPattern: MovementPattern | null;
  /** Familia de un objetivo de oly intensivo, si lo hay. */
  goalForcedFamily: OlyFamily | null;
  /** Esta semana lleva un dia de doble WOD (sin fuerza ni oly): el hueco se saca de los dias de fuerza. Un dia normal que cae en ese hueco (semana sin doble) reparte fuerza como cualquier otro. */
  doubleWodActive?: boolean;
  /** Lo que el diagnostico del atleta inclina esta semana (ver EmphasisLevers). */
  emphasis?: EmphasisLevers | null;
}): MicrocyclePlan {
  const { macroId, weekNumber, phase, trainingDaysPerWeek: n, responseProfile, avoidedPatterns, goalForcedFamily } = input;
  // El patron del objetivo solo cuenta si es uno de los 4 que el bloque de fuerza cicla — un objetivo
  // sobre, p.ej., una dominada no reserva slot de barra.
  const goalForcedPattern: StrengthPattern | null =
    input.goalForcedPattern && isStrengthPattern(input.goalForcedPattern) ? input.goalForcedPattern : null;
  const rand = mulberry32(hashSeed(`${macroId}:${weekNumber}`));

  // El llamador ya decidio si esta semana lleva doble (`doubleWodActive`); aqui solo se resuelve en que dia cae.
  // El hueco del doble WOD ya no necesita familia/combinado planificados aqui: el viernes monta su
  // propio oly simetrico (`buildFridayOlyBlock`, ambas familias siempre) independiente del reparto
  // semanal — ver `generateSession.ts`.
  const strengthSlots = strengthDoingSlots(n, input.doubleWodActive ? doubleWodDayIndex(n) : -1);
  const emphasisPattern: StrengthPattern | null = input.emphasis?.pattern && isStrengthPattern(input.emphasis.pattern) ? input.emphasis.pattern : null;
  const allocated = input.weeklySplit
    ? allocateSplitPatterns(strengthSlots.length, n, phase, responseProfile, avoidedPatterns, goalForcedPattern, rand, emphasisPattern)
    : allocatePatterns(strengthSlots.length, phase, responseProfile, avoidedPatterns, goalForcedPattern, rand, emphasisPattern);

  // Patron por trainingDayIndex: el planificado para los slots de fuerza, y el del ciclo natural
  // como relleno inocuo para el resto (dia de solo metcon / recuperacion — no generan bloque de fuerza).
  const strengthPattern: MovementPattern[] = Array.from(
    { length: n },
    (_, idx) => STRENGTH_PATTERNS[idx % STRENGTH_PATTERNS.length],
  );
  strengthSlots.forEach((slotIdx, i) => {
    strengthPattern[slotIdx] = allocated[i];
  });

  // Familias de oly: se alternan estrictamente a lo largo de los slots de fuerza a partir de un
  // ancla. El ancla la fija un objetivo/estancamiento de oly; si no, alterna por semana para que el
  // mismo dia no lleve siempre la misma.
  const anchorFam: OlyFamily = goalForcedFamily ?? input.emphasis?.olyFamily ?? stalledOlyFamily(responseProfile) ?? (weekNumber % 2 === 0 ? 'snatch' : 'clean');
  const other = (f: OlyFamily): OlyFamily => (f === 'snatch' ? 'clean' : 'snatch');
  const olyFamily: OlyFamily[] = Array.from({ length: n }, (_, idx) => (idx % 2 === 0 ? 'snatch' : 'clean'));
  strengthSlots.forEach((slotIdx, i) => {
    olyFamily[slotIdx] = i % 2 === 0 ? anchorFam : other(anchorFam);
  });

  // El último día de oly de la semana combina las dos familias (estilo Day 5 de Mayhem): cierra con
  // un toque ligero de la familia contraria. Solo si la semana tuvo al menos 2 días de oly separados.
  const olyCombined: boolean[] = Array.from({ length: n }, () => false);
  if (strengthSlots.length >= 2) {
    olyCombined[strengthSlots[strengthSlots.length - 1]] = true;
  }

  // Complejos de oly: una vez a la semana de cada familia, en el primer día de oly de esa familia (el día combinado ya cierra con un
  // toque de la otra, y el de solo fuerza no lleva oly).
  const olyComplex: boolean[] = Array.from({ length: n }, () => false);
  const olyDays = strengthSlots.filter((idx) => !isStrengthOnlyDay(n, idx));
  for (const fam of ['snatch', 'clean'] as const) {
    const first = olyDays.find((idx) => olyFamily[idx] === fam && !olyCombined[idx]);
    if (first !== undefined) olyComplex[first] = true;
  }

  // Clean & Jerk completo una vez a la semana: el último día de clean sin complejo (el de complejo ya trabaja el jerk con su propia estructura).
  const olyJerk: boolean[] = Array.from({ length: n }, () => false);
  const jerkDay = [...olyDays].reverse().find((idx) => olyFamily[idx] === 'clean' && !olyComplex[idx]);
  if (jerkDay !== undefined) olyJerk[jerkDay] = true;

  // Rotacion de dominios energeticos: la fase fija el sistema dominante y los dias de WOD rotan a su
  // alrededor para no encadenar el mismo estimulo metabolico dos dias seguidos. PRNG propio (ver
  // `planEnergySystems`), independiente del flujo de fuerza/oly.
  const energySystem = planEnergySystems(macroId, weekNumber, phase, n, input.emphasis?.engine);

  // Onda de intensidad dura/media/suave de la semana (ver `planDayIntensity`).
  const dayIntensity = planDayIntensity(n, phase);

  // Dominio que manda en el WOD de cada dia (ver `planWodDomains`).
  const wodDomain = planWodDomains(n, energySystem, Boolean(input.emphasis?.gymnastics));

  return { weekNumber, phase, strengthPattern, olyFamily, olyCombined, olyComplex, olyJerk, energySystem, wodDomain, dayIntensity };
}
