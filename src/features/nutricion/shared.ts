import type { AthleteProfile, BodyweightEntry, NutritionPrefs, SessionHistoryEntry } from '../../data/athlete/types';
import type { WeekDay } from './nutritionData';

/** Lo que comparten las pestañas del módulo de nutrición. */
export interface NutritionShared {
  profile: AthleteProfile;
  history: SessionHistoryEntry[];
  weightKg: number;
  /** Los pesajes, para la tendencia de «Mi peso». */
  bodyweightLog: BodyweightEntry[];
  /** Abre el registro del peso. */
  openWeight: () => void;
  prefs: NutritionPrefs;
  todayIso: string;
  /** Aplica un cambio a las preferencias y lo guarda en el perfil (y lo sincroniza). */
  updatePrefs: (update: (prefs: NutritionPrefs) => NutritionPrefs) => void;
  /** Tipos de día de la semana que contiene la fecha (con caché). */
  getWeek: (anyIsoInWeek: string) => WeekDay[];
}
