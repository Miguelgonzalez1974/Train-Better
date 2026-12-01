/**
 * LA CURVA DE LA ENERGÍA DEL DÍA: de la preparación de la mañana baja poco a poco por estar activo (el gasto del día, ver `dayDrainRaw`) y a saltos
 * por cada entreno, en su hora. Es lo que dibuja el detalle del aro. Puro.
 */
import { clampEnergy, DAY_DRAIN_FROM, DAY_DRAIN_TO, dayDrainRaw } from './energy';

export interface CurveStep {
  hour: number;
  label: string;
  cost: number;
  /** false = previsto (aún no hecho). */
  done: boolean;
}

export interface DayCurve {
  /** De las 7:00 a las 23:00 cada media hora; en cada hora de un salto hay dos puntos (antes y después). */
  points: { hour: number; energy: number }[];
  /** La hora de ahora; null en un día cerrado. */
  nowHour: number | null;
  steps: CurveStep[];
}

export interface DayCurveInput {
  morning: number;
  /** La hora de ahora; null si el día ya pasó (la curva va entera). */
  nowHour: number | null;
  /** Lo hecho: su hora de inicio (null = no se sabe: se pone en «ahora») y lo que restó. */
  done: { name: string; hour: number | null; cost: number }[];
  /** Lo que sumó el descanso, la movilidad y la respuesta de la noche: entra «ahora» (o al acabar el día). */
  adjust: number;
  /** El entreno que falta, a la hora en que sueles entrenar. */
  pending: { name: string; hour: number; cost: number } | null;
}

const STEP_HOURS = Array.from({ length: (DAY_DRAIN_TO - DAY_DRAIN_FROM) * 2 + 1 }, (_, i) => DAY_DRAIN_FROM + i / 2);

export function buildDayCurve(input: DayCurveInput): DayCurve {
  const { morning, nowHour, adjust } = input;
  const at = nowHour ?? DAY_DRAIN_TO;
  const steps: CurveStep[] = [
    ...input.done.filter((d) => d.cost > 0).map((d) => ({ hour: Math.max(DAY_DRAIN_FROM, Math.min(DAY_DRAIN_TO, d.hour ?? at)), label: d.name, cost: d.cost, done: true })),
    ...(input.pending && input.pending.cost > 0 ? [{ hour: input.pending.hour, label: input.pending.name, cost: input.pending.cost, done: false }] : []),
  ].sort((a, b) => a.hour - b.hour);

  /** La energía a esa hora; `after` incluye los saltos que caen justo en ella. */
  const energyAt = (hour: number, after: boolean) => {
    const spent = steps.reduce((sum, s) => sum + (s.hour < hour || (after && s.hour === hour) ? s.cost : 0), 0);
    const extra = hour >= at ? adjust : 0;
    return clampEnergy(morning - dayDrainRaw(hour) - spent + extra);
  };

  const hours = [...new Set([...STEP_HOURS, ...steps.map((s) => s.hour), at])].sort((a, b) => a - b);
  const points: DayCurve['points'] = [];
  for (const hour of hours) {
    if (steps.some((s) => s.hour === hour)) points.push({ hour, energy: energyAt(hour, false) });
    points.push({ hour, energy: energyAt(hour, true) });
  }
  return { points, nowHour, steps };
}

/** La energía de la curva a una hora (la de después de los saltos de esa hora). */
export function curveAt(curve: DayCurve, hour: number): number {
  const upto = curve.points.filter((p) => p.hour <= hour);
  return upto.length > 0 ? upto[upto.length - 1].energy : (curve.points[0]?.energy ?? 0);
}
