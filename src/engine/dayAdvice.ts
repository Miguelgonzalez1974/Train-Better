import type { DailySession } from '../data/athlete/types';
import type { FormState } from './formCurve';
import type { RecoveryLevel } from './recovery';

/**
 * El consejo del día para el Resumen: un verbo ("Baja el ritmo hoy.") y el motivo en una frase corta, con un icono y un color
 * de estado. No calcula nada propio: lee lo que ya dicen los anillos y el semáforo del coach (para que nunca se contradigan) y
 * escoge qué decir con este orden: competición (el día, la víspera, la activación, el simulacro y el después) → semáforo rojo →
 * semáforo ámbar → molestia activa → taper → semáforo verde → sin semáforo (carga y preparación). Un día de descanso habla de
 * recuperar.
 */
/** El color del consejo: verde/ámbar/rojo/azul son los de estado; el dorado es el de la competición. */
export type AdviceTone = 'good' | 'mid' | 'bad' | 'info' | 'gold';
export type AdviceIcon = 'check' | 'bolt' | 'down' | 'alert' | 'sun' | 'moon' | 'trophy';

export interface DayAdvice {
  /** Lo que hacer, en pocas palabras y con punto final. */
  lead: string;
  /** Por qué, con los números que lo justifican. */
  reason: string;
  tone: AdviceTone;
  icon: AdviceIcon;
}

export interface DayAdviceInput {
  /** La sesión de hoy (la del semáforo y la competición); null si no hay ninguna prevista. */
  session: Pick<DailySession, 'isRestDay' | 'dayLight' | 'competition' | 'mesocycleWeek' | 'skipped'> | null;
  /** Ya hiciste el check-in de hoy. */
  hasCheckIn: boolean;
  /** Preparación de hoy y su nivel (null sin datos). */
  prep: number | null;
  level: RecoveryLevel | null;
  /** Zona de la carga (ACWR); null si aún no hay historial para medirla. */
  loadZone: 'baja' | 'optima' | 'moderada' | 'alta' | null;
  hrvLow: boolean;
  /** Áreas de los avisos de molestia vigentes (`PainFlag.area`). */
  painAreas: string[];
  /** Lo que se prevé de la sesión frente a tu objetivo de esfuerzo; null si no hay sesión o no se puede estimar. */
  fit: { kind: 'dentro' | 'se-pasa' | 'se-queda-corta'; planned: number; diff: number } | null;
  target: { low: number; high: number };
  /** Tu energía de hoy (la curva «Tu forma»: lo que has gastado, no cómo respondes) y por qué; null sin historial suficiente. */
  energy?: { state: FormState; reason: string | null } | null;
  /** Hoy lo marcaste como descanso a propósito ("Hoy descanso"). */
  restMarked?: boolean;
  /** El esfuerzo previsto ya suma la sesión del programa de fuerza (el Texas) que aceptaste hacer hoy. */
  withProgram?: boolean;
  /** Hoy ya entrenaste y lo anotaste: el consejo habla de cerrar el día (la sesión prevista ya no existe), no de lo que toca. `real` es el esfuerzo del día (null si no se pudo medir). */
  done?: { real: number | null; status: 'dentro' | 'por-debajo' | 'pasado' | 'sin-entrenar'; /** Cómo recuperó el pulso tras el WOD, si la pulsera lo midió (ver `recoverySentence`). */ recovery?: string | null } | null;
}

const PAIN_LABEL: Record<string, string> = {
  hombro: 'el hombro',
  'cadera-lumbar': 'la cadera y la lumbar',
  rodilla: 'la rodilla',
  'codo-muneca': 'el codo y la muñeca',
};

const LOAD_WORD: Record<'baja' | 'optima' | 'moderada' | 'alta', string> = { baja: 'baja', optima: 'óptima', moderada: 'alta', alta: 'muy alta' };

const joinAnd = (items: string[]) => (items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`);

/** "La sesión (~6) encaja con tu objetivo (5–7)." */
function fitClause(fit: DayAdviceInput['fit'], target: DayAdviceInput['target'], withProgram = false): string {
  if (!fit) return '';
  const range = `${target.low}–${target.high}`;
  // Con el programa de fuerza de hoy sumado, se dice: el aviso de «se pasa» es de macro + programa, y las salidas son quitar algo del macro o aplazar el programa.
  if (withProgram) {
    if (fit.kind === 'se-pasa') return `Con el programa de fuerza de hoy llegas a ~${fit.planned}, ${fit.diff} por encima de tu objetivo (${range}): quita el accesorio o aplaza el programa.`;
    if (fit.kind === 'dentro') return `La sesión y el programa de fuerza (~${fit.planned}) encajan con tu objetivo (${range}).`;
    return `La sesión y el programa de fuerza (~${fit.planned}) te dejan margen sobre tu objetivo (${range}).`;
  }
  if (fit.kind === 'dentro') return `La sesión (~${fit.planned}) encaja con tu objetivo (${range}).`;
  if (fit.kind === 'se-pasa') return `La sesión (~${fit.planned}) se pasa ${fit.diff} de tu objetivo (${range}): puedes ajustarla.`;
  return `La sesión (~${fit.planned}) te deja margen sobre tu objetivo (${range}).`;
}

const sentence = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');
const withStop = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);

export function dayAdvice(input: DayAdviceInput): DayAdvice {
  const { session, hasCheckIn, prep, level, loadZone, hrvLow, painAreas, fit, target, restMarked, energy, done } = input;
  // Si ya entrenaste hoy, la sesión prevista desaparece y no tiene sentido hablar de «lo que toca»: se cierra el día con el esfuerzo que llevas.
  if (done) {
    const range = `${target.low}–${target.high}`;
    // Con el pulso medido, la frase cuenta cómo recuperaste; sin él, el consejo de siempre.
    const care = done.recovery ?? 'Come bien y duerme: así se recupera lo de hoy.';
    if (done.real !== null && done.status === 'pasado') {
      return { lead: 'Sesión hecha, con carga alta.', reason: `Has llegado a ${Math.round(done.real)}, ${Math.round(done.real - target.high)} por encima de tu objetivo (${range}). ${care} Mañana, con cuidado.`, tone: 'mid', icon: 'alert' };
    }
    if (done.real !== null && done.status === 'por-debajo') {
      return { lead: 'Sesión hecha.', reason: `Has cerrado con ${Math.round(done.real)}, por debajo de tu objetivo (${range}): había margen. ${care}`, tone: 'good', icon: 'check' };
    }
    if (done.real !== null) {
      return { lead: 'Sesión hecha.', reason: `Has cerrado con ${Math.round(done.real)} de esfuerzo, dentro de tu objetivo (${range}). ${care}`, tone: 'good', icon: 'check' };
    }
    return { lead: 'Sesión hecha.', reason: care, tone: 'good', icon: 'check' };
  }
  // Lo que tú has decidido manda: si marcaste el día como descanso, el consejo es descansar.
  if (restMarked && !session?.skipped) return { lead: 'Hoy descansas.', reason: 'Lo marcaste como descanso: descansar bien también suma para mañana.', tone: 'info', icon: 'moon' };
  const fitText = fitClause(fit, target, input.withProgram);
  const comp = session?.competition;
  const light = session?.dayLight ?? null;

  // La competición manda: ese día, la víspera, la activación y el simulacro tienen su propio guion.
  if (comp) {
    if (comp.eventDay || comp.phase === 'evento') {
      return { lead: 'Hoy compites.', reason: 'Calienta como un WOD, come y bebe lo de siempre y no pruebes nada nuevo.', tone: 'gold', icon: 'trophy' };
    }
    if (comp.phase === 'vispera') {
      return { lead: 'Mañana compites: hoy no se entrena.', reason: 'Movilidad, cardio suave, dormir y comer bien.', tone: 'gold', icon: 'trophy' };
    }
    if (comp.simulacro) {
      return { lead: 'Hoy es el simulacro.', reason: 'Trátalo como la competición y apunta cómo te sientes antes y mañana.', tone: 'gold', icon: 'trophy' };
    }
    if (comp.phase === 'activacion') {
      const d = comp.daysToEvent;
      return { lead: 'Sesión corta y técnica.', reason: `${d === 1 ? 'Mañana compites' : `Faltan ${d} días`}: mueves sangre y afinas sin cansarte.`, tone: 'gold', icon: 'trophy' };
    }
    if (comp.phase === 'post') {
      return { lead: 'Muévete, no te vacíes.', reason: 'Tras competir, baja la carga unos días y después volvemos al plan.', tone: 'gold', icon: 'trophy' };
    }
  }

  // Has dicho que hoy no haces la sesión: no es un descanso del plan.
  if (session?.skipped) {
    return { lead: session.skipped.moved ? 'La sesión pasa a mañana.' : 'Hoy no haces la sesión.', reason: `Si entrenas otra cosa, tu objetivo es ${target.low}–${target.high}.`, tone: 'info', icon: 'moon' };
  }

  // Descanso (o nada previsto).
  if (!session || session.isRestDay) {
    const targetText = `Si entrenas, tu objetivo es ${target.low}–${target.high}.`;
    if (!session) return { lead: 'Hoy no hay sesión prevista.', reason: targetText, tone: 'info', icon: 'moon' };
    const low = level === 'baja' || (level === 'normal' && hrvLow);
    if (level === null) return { lead: 'Hoy toca descansar.', reason: targetText, tone: 'info', icon: 'moon' };
    if (low) return { lead: 'Hoy toca recuperar.', reason: sentence('Duerme y come bien, y nada de extras.', targetText), tone: 'bad', icon: 'moon' };
    return {
      lead: 'Hoy toca descansar.',
      reason: sentence(level === 'alta' ? 'Vas muy bien de recuperación.' : 'Vas normal de recuperación: descansa tranquilo.', targetText),
      tone: 'info',
      icon: 'moon',
    };
  }

  const near = comp?.phase === 'taper' ? `A ${comp.daysToEvent} días de competir` : null;

  if (light?.choice) {
    const how = light.color === 'rojo' ? 'una sesión de recuperación activa' : light.color === 'ambar' ? 'la sesión recortada' : 'la sesión completa';
    if (light.choice === -1) return { lead: 'Hoy vas más suave.', reason: `Lo has elegido tú: ${how}.`, tone: 'info', icon: 'down' };
    return { lead: 'Atento a cómo respondes.', reason: `${withStop(light.reasons.join(', '))} Has elegido ${how}, por encima de lo recomendado.`, tone: 'mid', icon: 'alert' };
  }
  if (light?.color === 'rojo') {
    return { lead: 'Hoy toca recuperar, no entrenar.', reason: `${withStop(light.reasons.join(', '))} El coach ha dejado una sesión de recuperación activa.`, tone: 'bad', icon: 'alert' };
  }
  if (light?.color === 'ambar') {
    return { lead: 'Baja el ritmo hoy.', reason: `${withStop(light.reasons.join(', '))} El coach ya ha recortado la sesión.`, tone: 'mid', icon: 'down' };
  }
  if (painAreas.length > 0) {
    const where = joinAnd(painAreas.map((a) => PAIN_LABEL[a] ?? a));
    return { lead: `Entrena, cuidando ${where}.`, reason: sentence('El coach evita los movimientos que la cargan.', fitText), tone: 'mid', icon: 'alert' };
  }
  if (comp?.phase === 'taper') {
    return { lead: 'Entrena, pero sin pasarte.', reason: sentence(`${near}, el volumen ya baja: mantén la intensidad y no añadas nada.`, fitText), tone: 'good', icon: 'check' };
  }
  // Preparación buena pero vienes cargado (tu forma: lo gastado, no cómo respondes): ni «a por todas» ni «a apretar», y se dice por qué.
  if (light?.color === 'verde' && energy?.state === 'cargado') {
    const why = sentence(`Preparación ${prep ?? '—'} %, pero tu energía está baja.`, energy.reason, 'No subas la carga.');
    return { lead: 'Entrena, pero sin pasarte.', reason: sentence(why, fitText), tone: 'mid', icon: 'down' };
  }
  if (light?.color === 'verde') {
    const push = !comp && session.mesocycleWeek !== 4;
    const why = withStop(`Preparación ${prep ?? '—'} %${loadZone === 'optima' || loadZone === 'baja' ? ` y carga ${LOAD_WORD[loadZone]}` : ''}`);
    return { lead: push ? 'Buen día para apretar.' : 'Llegas bien: a por la sesión.', reason: sentence(why, fitText), tone: 'good', icon: push ? 'bolt' : 'check' };
  }

  // Sin semáforo (aún sin check-in): solo hay carga y una preparación estimada.
  const careful = loadZone === 'alta' || (prep !== null && prep <= 40) || energy?.state === 'cargado';
  const cause = [
    prep !== null && `preparación ${prep} %`,
    loadZone === 'alta' && 'carga muy alta',
    energy?.state === 'cargado' && 'energía baja',
  ].filter(Boolean) as string[];
  const provisional = !hasCheckIn && 'Aún sin check-in: esto sale solo de tu carga.';
  if (careful) {
    const cap = cause.length ? withStop(cause.join(' y ').replace(/^./, (c) => c.toUpperCase())) : '';
    return { lead: 'Hoy, mejor con cuidado.', reason: sentence(cap, provisional, fitText), tone: 'mid', icon: 'alert' };
  }
  const reason = sentence(provisional, fitText) || (prep !== null ? `Preparación ${prep} %.` : '');
  return hasCheckIn
    ? { lead: 'Entrena como está previsto.', reason, tone: 'good', icon: 'check' }
    : { lead: 'Entrena como está previsto.', reason, tone: 'info', icon: 'sun' };
}
