import type { Block, MovementPattern } from '../movements/types';
import type { OlyComplex } from '../complexes';
import type { MobilityZone } from '../mobility';

export interface PersonalRecords {
  backSquat: number;
  frontSquat: number;
  benchPress: number;
  deadlift: number;
  strictPress: number;
  clean: number;
  snatch: number;
  cleanAndJerk: number;
}

/**
 * PRs de variantes concretas, aparte de los 8 levantamientos raiz — opcionales: si el atleta no
 * rellena una, esa variante sigue heredando el PR del movimiento raiz (comportamiento previo).
 * Solo cubre variantes que de verdad se entrenan como levantamiento propio con numero distinto al
 * raiz (ver CONJUGATE_ME_VARIANTS en strengthPrograms.ts, que es donde mas se nota la diferencia).
 */
export interface VariantPersonalRecords {
  sumoDeadlift?: number;
  pushPress?: number;
  splitJerk?: number;
  /** Movimiento independiente en CrossFit (tecnica + fuerza de tren superior en posicion de sentadilla), no una simple variante del back/front squat. */
  overheadSquat?: number;
  /** Version "power" (recepcion parcial) del snatch/clean — PR propio para comparar potencia vs tecnica de recepcion completa. */
  powerSnatch?: number;
  powerClean?: number;
}

export interface BodyweightEntry {
  /** Fecha ISO (yyyy-mm-dd) del pesaje — un registro por dia, el mas reciente sustituye al anterior de ese mismo dia */
  date: string;
  kg: number;
}

/** Una medida de cintura, a la altura del ombligo. */
export interface WaistEntry {
  date: string;
  cm: number;
}

/**
 * Un punto en el historial de un PR — se añade automaticamente cada vez que el valor de un
 * levantamiento cambia (test real, e1RM confirmado o edicion manual). Sin este log, "cuanto
 * progresa este atleta" no es medible: `prs` solo guarda el valor actual, sobrescrito. Ver
 * `src/engine/responseProfile.ts`.
 */
export interface PrLogEntry {
  /** Fecha ISO (yyyy-mm-dd) del cambio. */
  date: string;
  /** Clave del levantamiento — `keyof PersonalRecords` o `keyof VariantPersonalRecords`. */
  key: string;
  kg: number;
}

/** Sensacion de la primera serie de trabajo de un levantamiento, reportada en el momento (ver [[SetFeedbackEntry]]). */
export type SetFeel = 'sobro' | 'justo' | 'duro' | 'muy-duro';

/**
 * Feedback en caliente tras la primera serie de trabajo de un levantamiento de fuerza u oly: el
 * atleta toca como fue y el coach recalcula el peso (y a veces el numero) de las series que
 * quedan del MISMO ejercicio, sin parar la sesion ni tocar el resto de bloques. Aparte del ajuste
 * inmediato, cada punto es un dato de calibracion "carga prescrita vs. realidad, por
 * levantamiento" que el perfil de respuesta podra leer para afinar futuras prescripciones
 * (`src/engine/responseProfile.ts`). Un registro por dia y movimiento — volver a tocar lo
 * sustituye.
 */
export interface SetFeedbackEntry {
  /** Fecha ISO (yyyy-mm-dd) de la sesion. */
  date: string;
  /** Movimiento de la serie valorada. */
  movementId: string;
  /** De que bloque salio — fuerza u oly (nunca WOD: ahi no se puede parar). */
  block: 'strength' | 'oly';
  /** Carga prescrita de la primera serie, kg — se guarda para poder recalcular ajustes desde el original aunque el bloque ya se haya modificado. */
  prescribedKg: number;
  /** Reps por serie prescritas ese dia (ya parseadas a numero). */
  prescribedReps: number;
  /** Series totales prescritas ese dia. */
  prescribedSets: number;
  /** Sensacion reportada tras la primera serie de trabajo. */
  feel: SetFeel;
  /**
   * Clave de PR a la que pertenece este levantamiento (`keyof PersonalRecords` o
   * `keyof VariantPersonalRecords`), resuelta igual que la usa el motor — para que
   * `computeResponseProfile` pueda agregar la sensacion por levantamiento y el motor ajustar su
   * carga de trabajo. Ausente si el movimiento no mapea a ninguna clave de PR.
   */
  prKey?: string;
  /** Fraccion del PR de referencia que representaba `prescribedKg` (0-1), si se pudo resolver — para calibrar sensacion vs. intensidad real. */
  pctOf1rm?: number;
  /**
   * Registro cuantitativo opcional: la carga y reps REALES que el atleta movio en esa serie, y su
   * RPE. Si estan las tres, la app calcula `estimated1rm` y el perfil de respuesta lo usa como
   * medida directa del maximo de trabajo de ese lift para calibrar futuras prescripciones — una
   * senal mas precisa que la sensacion cualitativa (`feel`).
   */
  actualKg?: number;
  actualReps?: number;
  actualRpe?: number;
  /** e1RM estimado a partir de (actualKg, actualReps, actualRpe) — lo calcula la app al guardar (ver `estimateE1RMFromRpe`). */
  estimated1rm?: number;
}

export interface Macrocycle {
  id: string;
  /** Nombre libre del atleta, ej. "Prep competición otoño" */
  label: string;
  /** Fecha ISO de inicio (semana 1 del ciclo de 4 semanas) */
  startDate: string;
  /** Fecha ISO de fin — a partir de este dia, si no hay otro macrociclo activo, se cae a modo mantenimiento */
  endDate: string;
  /**
   * Duracion en semanas de cada fase — [acumulacion, intensificacion, pico, descarga], en ese
   * orden fijo. Si se omite, se usa el ciclo clasico de 4 semanas iguales en bucle indefinido
   * durante todo el macrociclo. Si se define, el atleta manda: puede tener 6 semanas de
   * acumulacion, 6 de intensificacion, 4 de pico y el resto de descarga, por ejemplo.
   */
  phaseWeeks?: [number, number, number, number];
  /** Bloque de una temporada que lleva a esa competición: si su fecha cambia, los bloques se reajustan (engine/seasonRefit.ts). */
  forGoalId?: string;
  /** Macro escrito de antemano (ver `engine/temporada2027.ts`): sus fases, series y porcentajes salen del plan, no de `phaseWeeks`. */
  plan?: 'temporada-2027';
}

export type StrengthMethod =
  | '531'
  | 'lineal'
  | 'ondulante'
  | 'conjugado'
  | 'ruso'
  | 'texas'
  | 'juggernaut'
  | 'haltero'
  | 'temporada'
  | 'dieSet'
  | 'mayhem-base'
  | 'mayhem-tecnica'
  | 'mayhem-pico';

export interface StrengthProgram {
  id: string;
  /** Fecha ISO de inicio. */
  startDate: string;
  /** Fecha ISO de fin — al pasar esta fecha, vuelve automaticamente al macrociclo (si sigue activo) o a mantenimiento. */
  endDate: string;
  method: StrengthMethod;
  /**
   * Levantamientos incluidos, en el orden en que rotan por dia de entreno. Vacio o ausente = los 4
   * clasicos (sentadilla trasera, press banca, peso muerto, press militar).
   */
  lifts: (keyof PersonalRecords)[];
  /**
   * Presente = el programa CONVIVE con el macro en vez de sustituirlo: el macro sigue mandando cada día y la sesión del programa se
   * ofrece debajo («¿quieres hacerla hoy?»). El programa avanza por sesiones hechas (no por fecha). Ver `engine/strengthCompanion.ts`.
   */
  companion?: ProgramCompanion;
}

/** Estado de un programa de fuerza que convive con el macro: qué sesión toca y cómo va. */
export interface ProgramCompanion {
  /** Días de la semana en que toca (0 = lunes … 6 = domingo), p. ej. [0, 2, 4]. */
  weekdays: number[];
  /** Cuántas semanas dura el programa (sesiones = semanas × días). Ausente = hasta su fecha de fin (el Bloque de Temporada siempre son 8). */
  weeks?: number;
  /**
   * Solo el Texas Method clásico: tu 5RM de trabajo por levantamiento (la última marca de 5 repeticiones que sacaste). De él salen el día de
   * volumen (90 %), el de recuperación y la marca a batir el viernes. Ausente = se estima de tu PR (~86 %) y sube con cada viernes logrado.
   */
  fiveRm?: Partial<Record<keyof PersonalRecords, number>>;
  /** Siguiente sesión (0 = la primera). Avanza al hacerla o saltarla, nunca por fecha. */
  cursor: number;
  /** Fecha ISO del último día en que se hizo o se saltó una sesión; de ahí sale cuándo toca la siguiente. */
  lastResolvedOn?: string;
  /** Fecha en que se aplazó («hoy no»): hoy no se vuelve a ofrecer, mañana sí. */
  declinedOn?: string;
  /** Fecha en que se aceptó («hacerla hoy»): la sesión sale como parte del día. */
  acceptedOn?: string;
  /** Aplazamientos seguidos (se reinicia al hacerla o saltarla). */
  deferrals: number;
  /** Pausado hasta esta fecha (inclusive). */
  pausedUntil?: string;
}

/** Una sesión de un programa que convive con el macro, hecha o saltada. */
export interface CompanionLogEntry {
  /** `programId|índice` — una entrada por sesión. */
  id: string;
  programId: string;
  /** Posición de la sesión en el programa (0 = la primera). */
  index: number;
  date: string;
  outcome: 'hecha' | 'saltada';
  /** Qué se hizo, tal como se enseña («Press banca · 4×4 al 80 %»). */
  label?: string;
  movementId?: string;
  loadKg?: number;
  rpe?: number;
  durationMin?: number;
  /** Hora a la que se apuntó («09:30»): sitúa la sesión en el día de «Tu energía». Ausente en las anteriores. */
  time?: string;
  /** Cada levantamiento de la sesión (el Texas lleva dos), con lo que se hizo. */
  lifts?: CompanionLogLift[];
}

/** Qué tipo de entreno libre es (ver `features/planificacion/otherActivity.ts`). */
export type WorkoutKind = 'clase' | 'running' | 'bici' | 'fuerza' | 'equipo' | 'otro';

/**
 * Un entreno que se suma al día además de la sesión prevista («Añadir entreno»): salir a correr, una clase, un partido. Cuenta como carga igual que
 * lo demás (RPE por minutos) y gasta energía ese día. Se puede corregir y borrar.
 */
export interface DayWorkout {
  id: string;
  date: string;
  /** Hora de inicio aproximada («13:00»). */
  time: string;
  kind: WorkoutKind;
  /** Cómo la llama el atleta; sin él vale el nombre del tipo. */
  name?: string;
  minutes: number;
  /** Percepción de esfuerzo, escala 1-10. */
  rpe: number;
  /** Si el RPE lo puso la sugerencia del pulso: el que el atleta había puesto antes de aceptarla. */
  rpeSelf?: number;
  /** Los movimientos que se hicieron, si se contaron (un extra con series, reps y kilos). */
  moves?: WorkoutMove[];
  /** El WOD, o lo que se hizo, escrito como se quiera (varias líneas). */
  wod?: string;
}

/** Un movimiento de un entreno añadido a mano: del catálogo (`movementId`) o escrito por el atleta. */
export interface WorkoutMove {
  movementId?: string;
  name: string;
  sets: number;
  reps: number;
  /** Kilos por serie; sin él, a peso corporal o sin carga. */
  kg?: number;
  /** Serie a serie, cuando se anotaron así: `sets`, `reps` y `kg` son entonces su resumen (cuántas, las repeticiones de la última y el mayor peso). */
  rows?: MoveSet[];
}

/** Una serie de un movimiento anotado. */
export interface MoveSet {
  reps: number;
  /** Sin él, a peso corporal. */
  kg?: number;
}

/** Cómo acaba el atleta el día («¿Cómo acabas el día?»): corrige la energía con la que se va a dormir. */
export type NightFeel = 'reventado' | 'cansado' | 'normal' | 'bien';

export interface NightEntry {
  date: string;
  feel: NightFeel;
}

/** Un levantamiento de una sesión de programa ya hecha. */
export interface CompanionLogLift {
  movementId: string;
  sets: number;
  reps: string;
  loadKg: number;
  /** Era la marca de 5 repeticiones a batir (Texas, viernes). */
  attempt?: boolean;
  /** Con qué peso salieron las 5 repeticiones; ausente en una marca que no salió. */
  achieved?: number;
}

/**
 * Rampa de vuelta al entrenar sin macrociclo ni programa de fuerza activo: en vez de arrancar al
 * 100% desde el primer dia, la carga de fuerza/oly y la exigencia de los WOD suben gradualmente a
 * lo largo del numero de semanas que elija el atleta en cada dominio (0 = sin rampa en ese dominio).
 */
export interface IntensityRamp {
  /** Fecha ISO en la que empezo la rampa. */
  startDate: string;
  strengthWeeks: number;
  olyWeeks: number;
  wodWeeks: number;
}

export type PainArea = 'hombro' | 'cadera-lumbar' | 'rodilla' | 'codo-muneca';

/**
 * Algo que el atleta le ha dicho a Rex que recuerde. `tiempo`: un día de la semana en que solo tiene unos minutos (0 = domingo … 6 = sábado);
 * `nota`: una frase libre. Rex solo propone con esto (acortar ese día): nunca cambia la sesión sin que el atleta lo confirme.
 */
export type RexNote =
  | { id: string; kind: 'tiempo'; weekday: number; minutes: number; createdAt: string }
  | { id: string; kind: 'nota'; text: string; createdAt: string };

export interface PainFlag {
  id: string;
  area: PainArea;
  /** Fecha ISO en la que se marco el aviso. */
  createdDate: string;
  /** Fecha ISO a partir de la cual el aviso deja de aplicarse; null = hasta que el atleta lo quite a mano. */
  until: string | null;
  /**
   * Fecha ISO en la que el atleta lo quito a mano ("ya estoy bien"). El aviso deja de evitar sus
   * patrones al instante, pero durante las siguientes semanas la carga de esos patrones vuelve de
   * forma progresiva en vez de saltar al 100% de golpe (ver `getPainReintroPatterns`).
   */
  clearedDate?: string;
}

export type SleepLevel = 'mal' | 'regular' | 'bien';
export type SorenessLevel = 'alto' | 'leve' | 'ninguno';
export type StressLevel = 'alto' | 'medio' | 'bajo';
export type MotivationLevel = 'baja' | 'normal' | 'alta';

/**
 * Check-in diario de energia (sueno, agujetas, estres, motivacion) — un coach real pregunta esto
 * antes de decidir cuanto exigir hoy, en vez de esperar a que el volumen acumulado (ACWR) lo note
 * dias despues. Ver `src/engine/readiness.ts` para como se convierte en un factor de carga.
 */
export interface ReadinessCheck {
  /** Fecha ISO (yyyy-mm-dd) — un check-in por dia, el mas reciente sustituye al anterior de ese mismo dia. */
  date: string;
  sleep: SleepLevel;
  soreness: SorenessLevel;
  stress: StressLevel;
  motivation: MotivationLevel;
  /** Horas dormidas (opcional, solo si el atleta las anota). Aún no entra en la nota: se guarda para aprender cuánto le afecta. */
  sleepHours?: number;
  /** Hábitos de ayer y de anoche que el atleta marca (opcional). Ausente = no los ha anotado; vacío = anotó que ninguno. Solo se usan para aprender qué le afecta. */
  habits?: HabitTag[];
  /** Cómo amaneció el atleta de un vistazo (Bien / Normal / Mal) en la tarjeta de la mañana. Solo para recuperarla al corregir el check-in. */
  overall?: 'bien' | 'normal' | 'mal';
  /** Calidad del sueño, de 1 (muy mala) a 5 (muy buena). Con las horas, decide el eje "sueño" del check-in. */
  sleepQuality?: number;
  /** Estrés y motivación en la escala de 5 tramos de la tarjeta (0 = muy bajo … 4 = muy alto). Los ejes `stress` y `motivation` salen de aquí. */
  stressLevel?: number;
  motivationLevel?: number;
  /** Energía general al levantarte, en 5 tramos (0 = muy baja … 4 = muy alta). Entra en el eje `motivation` junto con la motivación: manda la peor de las dos. */
  energyLevel?: number;
  /** Agujetas por zona (1 = leves, 2 = fuertes); una zona sin entrada no tiene. El eje `soreness` sale de aquí y el accesorio de hoy se ajusta (ver `engine/morningCheckIn.ts`). */
  soreZones?: Partial<Record<SoreZoneId, SoreLevelNum>>;
  /** Pulso en reposo de la mañana (ppm), si lo mide (con la medición de HRV, mejor). Se compara con tu media (ver `engine/hrv.ts`). */
  restingHr?: number;
  /** HRV de la mañana como rMSSD en milisegundos (p. ej. el de HRV4Training con la cámara del móvil). Se compara con tu rango normal (ver `engine/hrv.ts`). */
  hrv?: number;
  /** De dónde salen `hrv` y `restingHr`: la pulsera, o (ausente) lo que mides y apuntas tú. Dos aparatos no se comparan (ver `sameSource`). */
  hrvSource?: 'pulsera';
  /** Cómo estaba tu HRV frente a tu rango cuando contestaste (media de 7 días si la había, si no la de hoy). `bajo` cuenta como una señal en contra para la carga de hoy. Ausente = aún sin rango. */
  hrvVs?: 'bajo' | 'normal' | 'alto';
  /**
   * Ajuste PERSONAL del check-in al puntuar el día (de -2 a 2): lo que has aprendido de ti. Un factor en contra que en tus datos te
   * cuesta mucho cuenta doble (-1) y uno que apenas te afecta no se cuenta (+1). Se calcula al contestar (ver `learnedScoreShift`)
   * y se suma a la puntuación del check-in en `getReadinessFactor`. Ausente = sin datos suficientes o sin efecto.
   */
  learnedShift?: number;
}

/** Una medición de HRV de un día anterior, cargada a mano (rMSSD en ms) con su pulso en reposo si se tiene. */
export interface HrvHistoryEntry {
  date: string;
  hrv: number;
  restingHr?: number;
  /** Medición de la pulsera (ausente = cargada a mano). */
  source?: 'pulsera';
}

/** Zonas de la silueta donde se marcan agujetas (izquierda y derecha por separado). */
export type SoreZoneId =
  | 'cuello'
  | 'hombro-i'
  | 'hombro-d'
  | 'codo-i'
  | 'codo-d'
  | 'lumbar'
  | 'cadera-i'
  | 'cadera-d'
  | 'muslo-i'
  | 'muslo-d'
  | 'gemelo-i'
  | 'gemelo-d';
export type SoreLevelNum = 1 | 2;

/** Hábitos que se pueden marcar en el check-in para que el coach aprenda cuáles te afectan (ver `engine/habits.ts`). */
export type HabitTag = 'alcohol' | 'cafeina' | 'cena-tarde' | 'pantallas' | 'viaje' | 'estres-trabajo' | 'siesta' | 'enfermo';

/**
 * Preferencias del módulo de nutrición: los alimentos propios y lo que se apunta cada día. (Los menús del día y de la
 * semana ya no existen; sus campos antiguos se descartan al leer el perfil, ver `stripLegacyNutritionPrefs`.)
 */
export interface NutritionPrefs {
  /** Alimentos que el atleta ha dado de alta él mismo (ver [[CustomFood]]) — solo proteína e hidratos por 100 g. */
  customFoods?: CustomFood[];
  /**
   * Alimentos añadidos fuera de las 5 comidas del día ("me lo como ahora"), por fecha ISO — ver [[ExtraFoodEntry]].
   * Siempre cuentan como ya tomados: no hay un estado "pendiente" para un antojo.
   */
  extraFoods?: Record<string, ExtraFoodEntry[]>;
  /** Alimentos cambiados en el menú del plan: `*|alimento` (siempre) o `fecha|toma|alimento` (solo ese día); y en `fecha|menu`, el menú A o B elegido ese día. Ver `engine/menuSwaps`. */
  menuSwaps?: Record<string, MenuSwap>;
}

/** Un cambio del menú: por qué alimento (`null` = deshecho) y cuándo, para que entre dispositivos gane el último. */
export interface MenuSwap {
  to: string | null;
  at: number;
}

/** Grupo de un alimento propio — el mismo criterio que el selector al montar una comida (`BuilderGroup` en engine/mealBuilder.ts). */
export type CustomFoodGroup = 'Proteína' | 'Hidrato' | 'Fruta' | 'Verdura' | 'Bebida' | 'Extra';

/** Un alimento creado por el atleta: solo proteína e hidratos por 100 g, más el grupo donde debe aparecer al elegirlo. */
export interface CustomFood {
  id: string;
  name: string;
  proteinPer100: number;
  carbsPer100: number;
  group: CustomFoodGroup;
  /** Código de barras del producto si se creó escaneándolo: la próxima vez se reconoce sin consultar nada. */
  barcode?: string;
  /** Lo que pesa un envase y una ración (g o ml), si se conocían al escanear: para las cantidades rápidas. */
  packageGrams?: number;
  servingGrams?: number;
}

/** Un alimento (o varios) añadido fuera de las 5 comidas, a una hora concreta. */
export interface ExtraFoodEntry {
  id: string;
  /** Hora en horas decimales (13.5 = 13:30). */
  hour: number;
  items: CustomMealItem[];
}

/** Un alimento de una comida montada a mano: id del catálogo y gramos (o ml). */
export interface CustomMealItem {
  foodId: string;
  grams: number;
}

export interface AthleteProfile {
  prs: PersonalRecords;
  /** Cuándo cambió cada marca (ms), por clave de `prs` o `variantPrs`: al sincronizar gana la más reciente (ver `prSync.ts`). */
  prsAt?: Record<string, number>;
  trainingDaysPerWeek: 3 | 4 | 5 | 6;
  /** ISO del momento en que el atleta terminó (o saltó) el asistente de alta — ausente = no lo ha visto. */
  onboardedAt?: string;
  /**
   * Macrociclos planificados (pasados, activo, futuros). Solo puede haber uno "activo" a la vez
   * (el que contiene la fecha de hoy) — fuera de todos ellos se entrena en modo mantenimiento.
   */
  macrocycles: Macrocycle[];
  /** Historial de peso corporal, opcional para no romper perfiles guardados antes de esta funcion */
  bodyweightLog?: BodyweightEntry[];
  /** Medidas de cintura (Nutrición › Evolución): una por fecha. */
  waistLog?: WaistEntry[];
  /**
   * Fechas ISO (una por dia, deduplicadas) en las que se completo una sesion — a diferencia de
   * `SessionHistoryEntry[]` (limitado a las ultimas 30 para no crecer sin limite), este log solo
   * guarda la fecha y aguanta un cap mucho mayor, para poder calcular "dias entrenados este año"
   * sin que el contador se quede clavado al llegar al limite del historial detallado.
   */
  trainingDatesLog?: string[];
  /** El resumen de cada día entrenado por apartados, para verlo desde el calendario aunque salga del historial (ver `engine/dayLog.ts`). */
  dayLog?: DayRecord[];
  /**
   * Registro corto de cómo se hizo el WOD de cada día (qué se escaló y cómo de duro fue). El historial solo guarda las últimas 30 sesiones; esto
   * llega mucho más atrás para ver la evolución en «Tu WOD por zonas». Una entrada por fecha.
   */
  wodLog?: WodLogEntry[];
  /** Las fichas de los WODs hechos, para el informe del Escáner: llega más atrás que el historial (30 sesiones). Una por fecha y parte. */
  wodArchive?: WodFact[];
  /** El resumen por día de cada levantamiento (informe de fuerza del Escáner). */
  liftArchive?: LiftFact[];
  /** Los parciales de los WODs cronometrados por tramos, para el modo fantasma. Llega más atrás que el historial (30 sesiones). Una entrada por fecha y parte. */
  wodGhosts?: WodSplitsRecord[];
  /** Los resultados de WOD (en Rx) que cuentan para cada categoría de «Tu nivel», de más atrás que el historial. Ver `engine/levelCategories.ts`. */
  levelLog?: LevelResult[];
  /** Los tests de «Tu nivel» que programa el coach (`engine/levelTestPlan.ts`): encendido salvo que se apague, y los lunes que has aplazado. */
  testPlan?: { enabled?: boolean; skipped?: string[] };
  /** Los resultados de WOD escalados que cuentan con descuento (con su `factor`), aparte de `levelLog`, que es solo Rx. Ver `engine/scaling.ts`. */
  levelScaledLog?: LevelResult[];
  /** El pulso leído de la pulsera en cada cronómetro de WOD (ver `engine/wodHeart.ts`). De momento no cambia la energía. */
  wodHeartLog?: WodHeartRecord[];
  /** Año de nacimiento: solo para comparar tus marcas con gente de tu edad (`engine/levelReference.ts`). Sin él no se compara. */
  birthYear?: number;
  /** Tests de tiempo apuntados a mano en «Tu nivel» (remo 2 km, remo 5 km, Fran). Uno por fecha y test. */
  levelTests?: LevelTest[];
  /**
   * Días (ISO) que el atleta marcó como descanso a propósito ("Hoy descanso"). Sin marca, un día previsto sin registrar se
   * pinta "no registrado" y cuenta como fallo del plan; con ella es un descanso elegido: se pinta como descanso y no resta.
   * Si ese día se registra una sesión, la marca se quita sola. Ver `engine/restDays.ts`.
   */
  restDates?: string[];
  /** Lo que el atleta dijo de cada área del diagnóstico ("Cuadra" / "No cuadra" y por qué). Ver `engine/athleteDiagnosis.ts`. */
  diagnosisChecks?: Partial<Record<DiagnosisAreaKey, DiagnosisCheck>>;
  /** Programación según el perfil (el diagnóstico inclina la semana). Ver `engine/programmingEmphasis.ts`. */
  emphasisPlan?: EmphasisPlan;
  /** Cómo salió cada levantamiento de fuerza principal al cerrar la sesión; de aquí sale la progresión por resultados. Ver `engine/progression.ts`. */
  progressionLog?: ProgressionRecord[];
  /** Ajustes de la progresión por resultados que el atleta ha aceptado (ver `engine/progression.ts`). */
  progressionSettings?: ProgressionSettings;
  /** Objetivos activos concurrentes — ver [[Goal]]. Varios pueden convivir (p.ej. competicion + un PR puntual). */
  goals: Goal[];
  /**
   * Periodos de fuerza pura (ver [[StrengthProgram]]) — mientras uno esta activo, sustituye entera
   * la sesion del dia (sin wod/oly/skill salvo que el atleta lo añada) y pausa el macrociclo hasta
   * su fecha de fin. Como mucho uno activo a la vez; si el atleta solapa dos por error gana el
   * primero de la lista, igual que macrocycles.
   */
  strengthPrograms?: StrengthProgram[];
  /** Complejos de halterofilia creados por el atleta (ver `data/complexes.ts`): entran en el mismo sorteo que los de fábrica. */
  customComplexes?: OlyComplex[];
  /** Dureza que el atleta pidió para cada día (1 = «+1», 2 = «+2»; 0 o ausente = como lo programó el coach; el 0 se guarda para que «volver a normal» se sincronice). Ver `engine/hardness.ts`. */
  hardness?: Record<string, 0 | 1 | 2>;
  /** Cómo elegiste entrenar cada día frente al semáforo (1 = completo o subir a ámbar, -1 = más suave; 0 = como propone, guardado para que se sincronice). Ver `engine/dayLight.ts`. */
  dayChoice?: Record<string, -1 | 0 | 1>;
  /** Lo que se sabía al subir la dureza de un día (situación, previsión, objetivo, preparación): con ello el coach aprende cómo lo aguantas. Ver `engine/hardnessLearning.ts`. */
  hardnessLog?: HardnessLogEntry[];
  /** Favoritos (salen más) y ocultos (no salen) de la librería de complejos, por id. */
  complexPrefs?: { favorites: string[]; hidden: string[] };
  /** Avisos activos de molestia/dolor (ver [[PainFlag]]) — el motor evita el patron de movimiento asociado mientras esten vigentes. */
  painFlags?: PainFlag[];
  /** Rampa de vuelta activa (ver [[IntensityRamp]]), si el atleta configuro una. */
  intensityRamp?: IntensityRamp;
  /** PRs de variantes concretas (ver [[VariantPersonalRecords]]) — sumo deadlift, push press, split jerk. */
  variantPrs?: VariantPersonalRecords;
  /** Check-ins diarios de energia (ver [[ReadinessCheck]]) — el motor los lee por fecha para ajustar la carga de hoy. */
  readinessLog?: ReadinessCheck[];
  /** HRV (y pulso) de días anteriores cargados a mano, de antes de usar la app o de días sin check-in: sirven para calcular tu rango normal desde el primer día. Un check-in con HRV de esa fecha manda sobre esto. Ver `engine/hrv.ts`. */
  hrvHistory?: HrvHistoryEntry[];
  /** Rutinas de movilidad y estiramientos hechas con Rex (ver `engine/mobility.ts`). Cuentan como hábito, no como entreno. */
  mobilityLog?: MobilityLogEntry[];
  /** Sesiones hechas o saltadas de los programas de fuerza que conviven con el macro (ver `engine/strengthCompanion.ts`). */
  companionLog?: CompanionLogEntry[];
  /** Entrenos añadidos a mano además de la sesión («Añadir entreno»). Ver `engine/energy.ts`. */
  workouts?: DayWorkout[];
  /** Las respuestas de la noche («¿Cómo acabas el día?»), una por fecha. */
  nightLog?: NightEntry[];
  /** Zonas que el atleta quiere potenciar: Rex las tiene en cuenta en las rutinas siguientes. */
  mobilityFocus?: MobilityZone[];
  /** Cómo nota el atleta cada zona prioritaria (1 = muy limitada, 5 = fenomenal), para ver si la movilidad le sirve. */
  mobilityRatings?: MobilityRating[];
  /** Lo que el atleta le ha pedido a Rex que recuerde («los jueves solo tengo 45 minutos», una nota libre). Ver `engine/rexNotes.ts`. */
  rexNotes?: RexNote[];
  /**
   * Foco de skill (handstand walk y muscle-up): si el muscle-up es en barra o en anillas y en qué paso de su escalera está cada habilidad (el
   * paso base y desde qué día cuenta; sube solo cada 4 semanas). Ver `engine/skillFocus.ts`. Sin guardar, empieza el 23 nov 2026 por el primer paso.
   */
  skillFocus?: {
    muKind?: 'bar' | 'ring';
    mu?: { step: number; since: string };
    hsw?: { step: number; since: string };
    /** Días en que marcaste el skill como no hecho (ver `engine/skillFocus.ts`). */
    missed?: { mu?: string[]; hsw?: string[] };
    /** Cómo salió el skill cada día que se hizo (`limpio`, `justo`, `no`): mueve el paso (ver `engine/skillFocus.ts`). */
    results?: Record<string, { date: string; outcome: 'limpio' | 'justo' | 'no' }[]>;
  };
  /**
   * Claves `macroId:semana` de revisiones semanales del macrociclo ya mostradas (confirmadas o
   * descartadas) — ver `src/engine/macroReview.ts`. Evita repetir el mismo aviso cada dia dentro de
   * la misma semana del macrociclo.
   */
  reviewedMacroWeeks?: string[];
  /**
   * Historial de cambios de PR (ver [[PrLogEntry]]) — se añade solo cuando un valor de `prs` o
   * `variantPrs` cambia de verdad. Lo consume `src/engine/responseProfile.ts` para medir el ritmo
   * de progreso por levantamiento.
   */
  prLog?: PrLogEntry[];
  /**
   * Feedback en caliente de la primera serie de trabajo (ver [[SetFeedbackEntry]]) — alimenta el
   * ajuste inmediato de las series restantes y, mas adelante, la calibracion de carga por
   * levantamiento del perfil de respuesta.
   */
  setFeedbackLog?: SetFeedbackEntry[];
  /**
   * Registro serie a serie de fuerza/oly, marcado en el mazo de anotar (ver [[WorkSetEntry]]).
   * Persiste qué series se completaron y con qué carga real — de momento solo para mostrarlo en el
   * resumen y el diario; mas adelante puede alimentar la calibracion de carga (`analyzeSetLoads`).
   */
  workLog?: WorkSetEntry[];
  /**
   * Cache de sesiones diarias generadas, por fecha ISO — vive en el perfil (en vez de una clave de
   * localStorage aparte) para que viaje con el resto del perfil en cada `pushRemote`/`pullRemoteOrSeed`.
   * Sin esto, dos dispositivos que abrían la app en momentos distintos podían generar cada uno su
   * propia sesión para el mismo día (cada uno determinista respecto a SU perfil local del momento,
   * pero no coordinados entre sí) y quedarse cada uno con la suya para siempre. Con esto, el primer
   * dispositivo que genera el día "gana" y el otro la hereda al sincronizar en vez de generar la suya.
   */
  sessionCache?: Record<string, DailySession>;
  /** Preferencias del módulo de nutrición — ver [[NutritionPrefs]]. */
  nutritionPrefs?: NutritionPrefs;
  /**
   * Cómo reparte el coach la fuerza en la semana: 'weekly' (por defecto) = un patrón fijo por día (lunes piernas, martes
   * pecho, miércoles hombro, viernes peso muerto, el día libre al patrón que más lo necesita), cada día con su
   * complemento; 'adaptive' = reparto que se recalcula según fase, objetivos y estancamientos. Ver `weekPlan.ts`.
   */
  strengthSplit?: 'weekly' | 'adaptive';
  /**
   * Veces que el atleta ha pulsado "Regenerar sesión" en cada fecha ISO. Entra en la semilla del WOD de ese día (ver
   * `generateSessionForDate`): 0 o ausente = el WOD de siempre; cada regeneración da otro, igual en todos los
   * dispositivos. La fuerza, el oly y el accesorio no cambian (los fija el bloqueo semanal). Solo se guardan los últimos días.
   */
  regenVariants?: Record<string, number>;
  /**
   * De qué programaciones puede elegir el coach el WOD del día (ver `engine/wodSelection.ts`). Ausente = todas. Los días de
   * test (benchmark) no se ven afectados. Si quedan pocas, el coach puede recurrir a un WOD generado.
   */
  wodSources?: ('pushjerk' | 'mayhem' | 'comptrain' | 'invictus' | 'clasicos' | 'otros')[];
  /**
   * Elegir el WOD del día por tu esfuerzo de hoy (ver `engine/wodEffort.ts`): `off` = como antes; `shadow` (por defecto, ausente) = el
   * coach calcula qué WOD habría elegido para dejar el esfuerzo previsto dentro del objetivo y lo cuenta en las razones del día, pero
   * sirve el de siempre; `on` = sirve el elegido por esfuerzo.
   */
  wodEffortMode?: 'off' | 'shadow' | 'on';
  /**
   * Movimiento de fuerza/oly (y, si aplica, accesorio por rol / benchmark del día de test) bloqueado
   * para ese día, por fecha ISO — decidido una vez al planificar la semana (ver `planWeekLocks` en
   * generateSession.ts) para que "qué toca" no cambie solo entre una vista y otra; la carga/series
   * siguen calculándose frescas cada vez a partir de lo ya fijado. El WOD "normal" (no-benchmark) no
   * se bloquea — ver planWeekLocks.
   */
  /**
   * Esfuerzo objetivo de cada día, fijado una vez por la mañana (ver `engine/strainTarget.ts`): así lo que el coach
   * pedía no se mueve mientras entrenas y se puede comparar con lo que hiciste. Por fecha ISO.
   */
  strainTargets?: Record<string, StrainTarget>;
  weeklyLocks?: Record<
    string,
    {
      strengthMovementId?: string;
      olyMovementId?: string;
      /** Complejo de oly bloqueado para este día (ver `data/complexes.ts`): el día de complejo no bloquea un movimiento suelto sino el complejo entero. */
      olyComplexId?: string;
      /** Movimiento bloqueado por rol de accesorio (ver `AccessoryRole` en generateSession.ts) — unión inline para no acoplar esta capa al motor. */
      accessoryMovements?: Partial<
        Record<'unilateralLeg' | 'plyo' | 'posterior' | 'hPush' | 'vPush' | 'hPull' | 'vPull', string>
      >;
      /** Id (sin el prefijo "benchmark:") del WOD de referencia bloqueado para este día, si ese día salió como día de test al planificar la semana. */
      wodBenchmarkId?: string;
      /** El día salió como día de doble WOD (solo acondicionamiento) al planificar la semana. Un día del hueco de doble WOD con bloqueo pero sin esta marca se planificó como día normal y no cambia después. Ver `doubleWodSlot`. */
      doubleWod?: boolean;
      /** El bloqueo lo planificó un motor que ya conocía el día de doble WOD, así que la ausencia de `doubleWod` significa "día normal" a propósito. Un bloqueo anterior (sin esta marca) no decide la estructura del día: se resuelve con el estado de ese día. */
      doubleDecided?: boolean;
      /** El bloqueo lo planificó el reparto semanal por días (`AthleteProfile.strengthSplit` = 'weekly'). Si el modo del perfil cambia, un bloqueo del otro modo se considera viejo y la semana se re-planifica. */
      split?: boolean;
      /** Fecha ISO en que se decidio este bloqueo — permite saber si un dia perdido de la semana ocurrio DESPUES de planificar (y hay que re-planificar los dias que quedan). */
      plannedOn?: string;
      /** Versión del motor (`SESSION_GEN_VERSION`) con la que se planificó: un bloqueo de una versión muy anterior se replanifica (ver `WEEK_LOCKS_MIN_GEN`). */
      gen?: number;
    }
  >;
}

/** Esfuerzo recomendado para un día (rango 0-100), con los datos de los que salió. */
export interface StrainTarget {
  low: number;
  high: number;
  /** Preparación (0-100) con la que se calculó, antes de entrenar; null si no había datos. */
  readiness: number | null;
  /** Esfuerzo de ayer (0-100), o null si no entrenaste. */
  yesterday: number | null;
  /** Frases cortas con el porqué del rango. */
  reasons: string[];
  /** Se calculó sin el check-in de hoy: se rehace cuando lo hagas y, tras eso, queda fijo. */
  provisional: boolean;
  /** Fecha ISO en que se fijó. */
  setOn: string;
  /**
   * Esfuerzo previsto de la sesión de ese día (0-100) tal como estaba la última vez que se miró antes de entrenar: con él se
   * cuenta al cerrar el día "partías con X y has hecho Y". No se toca una vez entrenado. Ausente en días anteriores a esta función.
   */
  planned?: number;
  /** Con qué cálculo de preparación se fijó: 2 = la energía de la mañana. Uno anterior se rehace el mismo día. */
  modelo?: 2;
}

/** Las áreas del diagnóstico del atleta (ver `engine/athleteDiagnosis.ts`). */
export type DiagnosisAreaKey = 'fuerza' | 'halterofilia' | 'motor' | 'gimnasticos' | 'constancia';

/** Por qué el atleta dice que una conclusión no cuadra. */
export type DiagnosisReason = 'cansado' | 'marcas' | 'mejor' | 'otro';

/** Lo que dijo el atleta de un área: la conclusión cuadra o no, y con cuántos datos estaba el área cuando lo dijo (para volver a preguntar con datos nuevos). */
export interface DiagnosisCheck {
  verdict: 'cuadra' | 'no-cuadra';
  reason?: DiagnosisReason;
  /** Datos del área en ese momento (`DiagnosisArea.samples`). */
  samples: number;
  /** Fecha ISO. */
  date: string;
}

/** Algo que el coach prioriza en la programación según el diagnóstico del atleta (ver `engine/programmingEmphasis.ts`). */
export interface EmphasisItem {
  /** `área:fila` del diagnóstico, p. ej. `motor:base-aerobica`. */
  key: string;
  area: DiagnosisAreaKey;
  /** Fila del diagnóstico de la que sale (`base-aerobica`, `benchPress`...). */
  row: string;
  action: string;
  why: string;
  /** Cómo estaba la fila del diagnóstico al empezar (o en la última revisión) y con cuántos datos: la revisión compara contra esto. */
  baseline?: { ratio: number; samples: number };
  /** Revisiones seguidas sin mejora: con 2 (8 semanas) se rota a otra cosa. */
  stalled?: number;
}

/** Qué decide el coach de una cosa al revisarla a las 4 semanas. */
export type EmphasisDecision = 'graduar' | 'seguir' | 'rotar' | 'esperar';

/** Una cosa revisada: el antes y el después (ratio frente a lo esperable, 1 = en lo esperable) y la decisión con su motivo. */
export interface EmphasisReviewEntry {
  key: string;
  area: DiagnosisAreaKey;
  label: string;
  before: number | null;
  now: number | null;
  newSamples: number;
  decision: EmphasisDecision;
  reason: string;
}

/** La última revisión de las 4 semanas. `noticed`: el aviso del Resumen ya se abrió (no vuelve a salir); `seen`: el atleta la dio por vista con De acuerdo o Cambiar. */
export interface EmphasisReview {
  date: string;
  entries: EmphasisReviewEntry[];
  seen: boolean;
  noticed?: boolean;
}

/** La programación según el perfil: interruptor general, lo que aplica ahora (se revisa cada 4 semanas) y lo que el atleta quitó. */
export interface EmphasisPlan {
  enabled: boolean;
  /** Cuándo se calcularon los `items` (ISO). */
  computedOn?: string;
  /** Cuándo toca la próxima revisión (ISO); sin él, a los 28 días de `computedOn` (7 si no había nada que aplicar). */
  reviewOn?: string;
  /** Desde cuándo se aplica (ISO): ninguna sesión anterior cambia. */
  since?: string;
  items: EmphasisItem[];
  /** Claves de `items` que el atleta quitó con "Quitar": no vuelven hasta que las ponga. */
  removed: string[];
  /** Lo que ya llegó a lo esperable en una revisión: pasa a mantener. */
  maintained?: { key: string; action: string }[];
  /** Lo que no mejoró en 8 semanas y se dejó de insistir (clave → fecha): no vuelve en 8 semanas. */
  rotated?: Record<string, string>;
  review?: EmphasisReview;
}

/**
 * Cómo salió un levantamiento de fuerza al cerrar la sesión: `limpia` (todas las series con las reps pedidas y esfuerzo
 * razonable), `hecha` (series completas pero sin dato de esfuerzo), `dura` (completas pero al límite) o `fallo`
 * (alguna serie se quedó corta de reps o se bajó el peso).
 */
export type ProgressionVerdict = 'limpia' | 'hecha' | 'dura' | 'fallo';

/** El resultado de un levantamiento de fuerza en una sesión. Clave: date+movementId. */
export interface ProgressionRecord {
  date: string;
  movementId: string;
  /** Clave de PR del levantamiento (`keyof PersonalRecords` o `keyof VariantPersonalRecords`). */
  key: string;
  verdict: ProgressionVerdict;
  prescribedKg: number;
  /** Peso más alto que se movió. */
  topKg: number;
  prescribedSets: number;
  prescribedReps: number;
  /** RPE de la serie más pesada, si el atleta lo dio. */
  rpe?: number;
  /** De qué bloque salió; ausente = fuerza (los registros anteriores al oly). */
  block?: 'strength' | 'oly';
  /** Series marcadas como justas y como falladas, cuando las hubo. */
  justas?: number;
  falladas?: number;
}

/** Ajustes de la progresión por resultados que el atleta acepta o rechaza. */
export interface ProgressionSettings {
  /** Sesiones limpias seguidas que hacen falta para subir (2 por defecto). */
  cleanNeeded?: 2 | 3;
  /** Desde cuándo vale `cleanNeeded` (ISO): las decisiones anteriores se leen con 2. */
  cleanNeededSince?: string;
  /** El atleta dijo "Dejarlo como está" a la propuesta de pedir 3 sesiones limpias (ISO): no vuelve a salir en 28 días. */
  proposalDismissedOn?: string;
}

/** Cómo salió una serie de fuerza u oly cuando no fue limpia (ver [[WorkSetEntry]]). */
export type SetQuality = 'justa' | 'fallada';

export type DayPart = 'fuerza' | 'oly' | 'wod' | 'skill' | 'accesorio' | 'nota';

/** Una línea del resumen de un día: «Back Squat» — «5×60 · 3×90 kg». `planned`: no se anotaron series, es lo que estaba previsto. */
export interface DayRow {
  part: DayPart;
  name: string;
  text?: string;
  sub?: string;
  planned?: boolean;
}

export interface DayRecord {
  date: string;
  minutes?: number;
  rpe?: number;
  rows: DayRow[];
}

/**
 * El resumen de un levantamiento en un día, para el informe de fuerza del Escáner. Sale de las series anotadas y se archiva en
 * `AthleteProfile.liftArchive`, porque el registro de series solo guarda las últimas 300.
 */
export interface LiftFact {
  date: string;
  movementId: string;
  block: 'strength' | 'oly';
  /** Series anotadas ese día. */
  sets: number;
  /** De ellas, las dadas por buenas «como estaba previsto»: no dicen cómo salieron. */
  planned?: number;
  justas?: number;
  falladas?: number;
  /** La serie más pesada que se completó. */
  topKg?: number;
  topReps?: number;
  /** El mejor 1RM estimado del día, solo con series anotadas como salieron. */
  est?: number;
  /** El RPE de la serie más pesada, si se dio. */
  rpe?: number;
  /** Los kilos de un test de máximos de ese día. */
  test?: number;
}

/** Una serie de trabajo registrada de un levantamiento de fuerza u oly. Clave: date+movementId+setNumber. */
export interface WorkSetEntry {
  /** Fecha ISO (yyyy-mm-dd). */
  date: string;
  movementId: string;
  block: 'strength' | 'oly';
  /** 1-indexado. */
  setNumber: number;
  /** Carga real de esa serie (kg). */
  kg: number;
  /** Reps de esa serie — 0 si la prescripción no da un número limpio (rampas "5-3-1", EMOM…). */
  reps: number;
  /** Cómo salió la serie: ausente = bien; justa = salió pero con la técnica rota o por los pelos; allada = no se completó. */
  quality?: SetQuality;
  /**
   * La serie se dio por buena «como estaba previsto» (Todo como estaba previsto, Las hice…) en vez de anotarse como salió: cuenta para el volumen y
   * lo hecho, pero no como evidencia para la progresión, el 1RM estimado ni «Tu nivel». Se quita en cuanto el atleta toca el peso o cómo salió.
   */
  asPlanned?: boolean;
}

export interface SessionBlockResult {
  block: Block;
  movementId: string;
  sets?: number;
  reps?: string;
  loadKg?: number;
  /** Las series de aproximación de un levantamiento («barra × 10 · 55 kg × 5»): la tarjeta las enseña como preparación, aparte del trabajo. */
  approach?: string;
  /** Lo que se anotó de este ejercicio al acabar la sesión (hoy, solo los accesorios): las series que se hicieron y el peso que se usó, si lleva. Se guarda en la sesión del día, no en el registro de series. */
  loggedSets?: number;
  loggedKg?: number;
  /** Calentamiento y vuelta a la calma: el atleta desmarcó este ejercicio al anotar (no lo hizo). Ausente = hecho. No entra en el historial. */
  notDone?: boolean;
  notes?: string;
  /** Formato del WOD (ej. "For Time (3 rondas)"), usado solo por el bloque wod */
  format?: string;
  /** Etiqueta de subgrupo dentro del bloque (ej. "Para el WOD" / "Para Oly" en warmup) */
  subgroup?: string;
  /** Nombre propio del WOD custom del dia (ej. "Tormenta Salvaje"), usado solo por el bloque wod */
  title?: string;
  /** Nombre del movimiento original cuando este bloque se escalo a una alternativa (ver src/data/movements/scalingGuide.ts) — deja constancia de que hoy no fue el prescrito. */
  scaledFrom?: string;
  /** WOD de referencia (`movementId` = "benchmark:x"): escalados por movimiento, movementId original -> sustituto elegido. El formato oficial del benchmark no se toca (comparabilidad del resultado); esto solo anota que movimiento hacer en su lugar. */
  benchmarkSwaps?: Record<string, string>;
  /** Notacion de tempo real (ej. "3011", "10X0"): excentrica-pausa abajo-concentrica-pausa arriba, "X" = maxima velocidad. Solo bloque strength. */
  tempo?: string;
  /**
   * Formatos de serie unica (single pesado del dia, EMOM de 1 rep/min, test de 1RM): no llevan `sets`,
   * pero el atleta necesita registrar el peso realmente movido y valorar el esfuerzo. Con este flag,
   * El mazo de anotar pinta una unica fila de registro ("Top @ X kg") que escribe en `workLog` igual que el
   * stepper multiserie, y el bloque entra en la tarjeta de RPE. Bloques strength y oly.
   */
  logAsSingle?: boolean;
  /**
   * Plan serie a serie de una rampa o de una ola (5-3-1, "75/5 82/3 88/1 78/5…"): las repeticiones y el peso de CADA serie,
   * en orden. Sin esto solo se conoce la serie final (`sets` × `reps` @ `loadKg`) y el atleta no sabe cuánto hacer en las
   * de aproximación. `loadKg` y `reps` siguen siendo los de la serie de trabajo (la última). Solo fuerza y oly.
   */
  setPlan?: { reps: number; kg: number }[];
  /**
   * Series de cada ola cuando `setPlan` son varias olas seguidas (p. ej. 3 = olas de 5-3-1: `setPlan` trae 6 series para 2 olas).
   * Solo sirve para agrupar y rotular las series ("Ola 1", "Ola 2"); la carga y las repeticiones ya están en `setPlan`. Ausente en
   * una rampa de una sola ola.
   */
  waveSize?: number;
  /**
   * Complejo de halterofilia de este bloque (ver `data/complexes.ts`): cada serie son todos sus pasos seguidos, con `reps` como
   * notación ("1+2+1"). `movementId` es el primer paso (para que el resto de la app lo trate como un bloque de oly más), pero las
   * series se registran con la clave `complex:<id>` y no cuentan para el 1RM estimado. Solo bloque oly.
   */
  complex?: { id: string; name: string; steps: { movementId: string; reps: number }[] };
  /**
   * Cómo era el bloque ANTES de cambiar su movimiento a mano en el mazo de anotar: permite "Deshacer" aunque se recargue la app.
   * Solo guarda lo que el cambio toca (movimiento, reps, carga, plan serie a serie y el escalado previo).
   */
  swapOrigin?: { movementId: string; reps?: string; loadKg?: number; setPlan?: { reps: number; kg: number }[]; scaledFrom?: string };
  /** Marca series rectas de oly encadenadas sin soltar la barra (touch-and-go) — pastilla "T&G" junto a series/reps. Ausente = reset entre reps (default). Solo bloque oly. */
  repStyle?: 'touch-and-go';
  /** Rol que cubre esta entrada dentro del superset de accesorio (ver `AccessoryRole` en generateSession.ts) — permite bloquear el movimiento de ese rol al planificar la semana. Solo bloque accessory, ausente en el fallback de pool agotado. */
  accessoryRole?: 'unilateralLeg' | 'plyo' | 'posterior' | 'hPush' | 'vPush' | 'hPull' | 'vPull';
  /** Tipo de formato del WOD generado (`WodFormatKind` del motor, string para no acoplar la capa de datos) — lo lee `toHistoryEntry` para la memoria de formato. Solo bloque wod generado (no benchmark). */
  wodKind?: string;
  /** Parte del día de doble WOD a la que pertenece esta entrada (1 = pieza corta del generador, 2 = WOD real de la biblioteca). Ausente en un día de un solo WOD. */
  wodPart?: 1 | 2;
  /** Id del WOD real de la biblioteca (`src/data/library`) que sirve este bloque — permite no repetirlo en el historial. Solo WOD de tipo "library". */
  wodLibraryId?: string;
  /** Id de catálogo (`bm:…`) del WOD de una programación real (Mayhem, CompTrain, Invictus…) servido como WOD del día — permite no repetirlo. Ver `engine/wodCatalog.ts`. */
  wodCatalogId?: string;
  /**
   * Carga (kg) que el coach propone para cada movimiento con peso de un WOD de programación servido como tarjeta
   * (`wodCatalogId`), a partir de tus PRs, tu peso corporal y cómo llegas hoy. Las Rx del texto son las de la fuente.
   */
  benchmarkLoads?: Record<string, number>;
  /**
   * Objetivo orientativo del WOD estimado por el motor (`src/engine/wodTargets.ts`) — banda de
   * tiempo / rondas / reps. Solo bloque 'wod' generado (no benchmark). `low === 0 && high === 0`
   * significa objetivo cualitativo (solo la frase ya va en `notes`). Se usa para juzgar el
   * resultado al completar la sesion. Union inline para no acoplar la capa de datos con el motor.
   */
  wodTarget?: {
    scoreType: 'time' | 'reps' | 'load' | 'rounds+reps';
    unit: 'seconds' | 'rounds' | 'reps';
    low: number;
    high: number;
    display: string;
    /** Factor con el que el motor reescalo su estimacion base segun los WODs anteriores del atleta (ausente = sin ajuste). El historial lo usa para recuperar la estimacion base. */
    calibration?: number;
  };
}

/**
 * Version del generador de sesiones periodizadas. Se sube a mano cuando la logica de
 * `generateDailySession`/`generateStrengthProgramSession` cambia de forma que el mismo dia
 * deberia programarse distinto. Cada sesion cacheada se sella con este numero al guardarla
 * (`saveCachedSession`); al abrir la app, una sesion periodizada cacheada AUN NO COMPLETADA
 * con un sello anterior se descarta y se regenera —determinista— en vez de seguir mostrando
 * un entreno de una version vieja del motor. Asi el "mismo dia, mismo entreno en todos los
 * dispositivos" se auto-cura tras cada deploy sin tocar nada a mano. Las sesiones propias
 * (`source: 'custom'`), las elegidas a mano (`swapLabel`) y las ya registradas no se tocan.
 */
export const SESSION_GEN_VERSION = 97;

/** Los bloqueos semanales planificados con una versión anterior a esta (o sin sello) se replanifican en los días que quedan: venían de un motor con fallos. */
export const WEEK_LOCKS_MIN_GEN = 87;

/** Un día en que el atleta subió la dureza: lo que se sabía en ese momento, para compararlo después con lo que pasó. */
export interface HardnessLogEntry {
  /** Día de la sesión (ISO). */
  date: string;
  level: 1 | 2;
  /** Más volumen o más intensidad (ver `engine/hardness.ts`). */
  mode: 'volume' | 'intensity';
  /** En qué situación se subió: normal, ámbar, pico, taper o descarga. */
  situation: 'normal' | 'ambar' | 'pico' | 'taper' | 'descarga';
  /** Esfuerzo que se previó con ese nivel, ya sin la corrección aprendida de la dureza (null si no se pudo estimar). */
  predicted: number | null;
  /** Objetivo de esfuerzo del día en ese momento. */
  targetLow: number | null;
  targetHigh: number | null;
  /** Preparación con la que se calculó el objetivo (0-100), si se sabía. */
  readiness: number | null;
}

/** Color del día según cómo llegas (ver `engine/dayLight.ts`): verde = a por todas, ámbar = mantener sin acumular, rojo = recuperar. */
export type DayLightColor = 'verde' | 'ambar' | 'rojo';

export interface DayLightInfo {
  /** Con qué color se monta la sesión: el del semáforo o, si has elegido otra cosa, el de tu elección. */
  color: DayLightColor;
  /** Por qué sale ese color, en frases cortas ("Preparación 58 %", "HRV por debajo de tu rango"…). */
  reasons: string[];
  /** Has elegido algo distinto de lo propuesto (ver `AthleteProfile.dayChoice`): 1 = apretar más, -1 = ir más suave. */
  choice?: -1 | 1;
  /** Con elección: el color del semáforo, el que dice cómo llegas. */
  proposed?: DayLightColor;
}

export interface WodHeartRecord {
  date: string;
  /** Cuándo arrancó el cronómetro (ms): con la fecha, identifica el registro. */
  startedAt: number;
  updatedAt: number;
  /** Segundos con el cronómetro en marcha (sin pausas) y, de ellos, cuántos con lectura. */
  durationSec: number;
  coveredSec: number;
  avg: number;
  max: number;
  /** El pulso más alto mantenido unos segundos: con él se revisa el máximo de referencia. */
  sustainedMax: number;
  /** Segundos en cada zona, de la 1 a la 5. */
  zones: number[];
  /** El máximo y el reposo con los que se repartieron las zonas. */
  maxRef: number;
  rest: number;
  /**
   * El pulso mientras corría el cronómetro: una cifra por cada 5 s de reloj en marcha (la media de lo leído; sin pausas), con 0 donde no
   * llegó nada. Es la materia prima para ver en qué momento del WOD aflojas. Ausente en los registros anteriores.
   */
  during?: number[];
  /** Pulsaciones que bajó en el minuto siguiente a parar; ausente si no se pudo medir. */
  recovery?: number;
  /**
   * La curva de bajada de los 5 minutos siguientes a parar: 61 lecturas (una cada 5 s, la primera es el pulso al parar), con 0 donde no hubo
   * lectura. Ausente si no se pudo medir entera (ver `isFullCurve`): sin ella no se dibuja curva.
   */
  after?: number[];
  /** De qué entreno es («Fran», «Row · Wall Ball», «Tabata»…); ausente en los grabados antes de existir. */
  label?: string;
  /** El nombre con el que lo puso el cronómetro, por si lo cambias y quieres volver a él. */
  origin?: string;
  /** Borrado por el atleta: se queda la marca para que el borrado llegue a los demás dispositivos. */
  deleted?: boolean;
}

export interface SkippedSession {
  /** La sesión pasó a mañana (y las siguientes se corrieron un día); si no, se queda sin hacer. */
  moved: boolean;
  /** Las sesiones de antes de saltarla: la de hoy y, si pasó a mañana, las que se movieron. */
  restore: DailySession[];
  /** Descansos elegidos que se pusieron y se quitaron al moverla. */
  restAdded: string[];
  restRemoved: string[];
}

export interface DailySession {
  date: string;
  mesocycleWeek: number;
  isRestDay: boolean;
  blocks: SessionBlockResult[];
  /** No se rehace aunque cambie el plan, se anote un entreno o se haga el check-in: la puso así el atleta («No voy a hacerla»). */
  pinned?: boolean;
  /** «No voy a hacerla»: el día queda sin sesión y aquí está lo que había, para poder recuperarla (ver `engine/skipSession.ts`). */
  skipped?: SkippedSession;
  /** El semáforo de hoy (solo si hiciste el check-in y hay nota de preparación): cambia la estructura de la sesión, no solo la carga. */
  dayLight?: DayLightInfo;
  /**
   * El atleta subió la dureza de hoy (`AthleteProfile.hardness`): 1 = «+1», 2 = «+2». `hardnessMode` dice qué significó: más volumen
   * (series, rondas) o, con una competición cerca o en descarga, más intensidad (carga) con el mismo volumen. Ver `engine/hardness.ts`.
   */
  hardness?: 1 | 2;
  hardnessMode?: 'volume' | 'intensity';
  /** Agujetas fuertes en la zona del patrón de fuerza de hoy: la fuerza lleva una serie menos (y el WOD evita esos movimientos). */
  soreStrengthCut?: boolean;
  /** Sello de `SESSION_GEN_VERSION` con el que se genero — lo pone `saveCachedSession`. Ausente en sesiones cacheadas antes de introducir el sello (se tratan como version 0). */
  genVersion?: number;
  /** Hoy toca un test de «Tu nivel»: sustituye al WOD, va antes de la fuerza y esta va ligera. */
  levelTest?: { key: LevelTestKey };
  /** Semana y bloque de la temporada escrita de antemano («Semana 2 · Base»). */
  planLabel?: string;
  /** Hoy tocaba un test pero se ha aplazado (y por qué). */
  levelTestPostponed?: { key: LevelTestKey; reason: LevelTestPostpone };
  /** Si la semana de hoy fue sustituida por una descarga (fatiga acumulada o taper pre-competicion), no por calendario. */
  deloadReason?: 'fatiga' | 'taper' | 'rpe-alto' | 'preparacion';
  deloadNote?: string;
  /**
   * Resumen "por que tu sesion es asi hoy" — mismos fragmentos ya visibles dentro de cada bloque
   * (autorregulacion, rampa de vuelta, balance semanal/punto debil, sustitucion por dolor),
   * recogidos aparte y deduplicados para poder verlos de un vistazo sin leer bloque a bloque. Ver
   * `collectReasons` en generateSession.ts — nunca es una segunda fuente de verdad, siempre los
   * mismos textos que ya se concatenan en `SessionBlockResult.notes`.
   */
  coachReasons?: string[];
  /**
   * Lo que el diagnóstico del atleta ha inclinado en esta sesión (ver `engine/programmingEmphasis.ts`): una frase para la cabecera, la
   * fecha de la próxima revisión y una etiqueta con su porqué en los bloques que lo llevan. Ausente si no hay nada que decir.
   */
  profileEmphasis?: {
    summary: string;
    reviewOn?: string;
    blocks: Partial<Record<'strength' | 'oly' | 'wod' | 'accessory', { label: string; why: string }>>;
  };
  /**
   * Huella del historial (`historyStamp`) con el que se genero esta sesion — la pone `saveCachedSession`
   * la primera vez que se cachea y no se toca despues. Si el historial cambia (se registra una sesion) y
   * el dia aun no se ha entrenado, la cacheada esta vieja (`isCachedSessionStale`) y se regenera con lo
   * que el coach sabe ahora. Ausente en cacheadas anteriores a esta huella (no se consideran viejas por esto).
   */
  genHistoryStamp?: string;
  /** Huella de los avisos de molestia vigentes para la fecha de la sesión cuando se generó (`painStamp`): si cambia (se marca, quita o caduca un aviso) la sesión cacheada se regenera. Ausente en cacheadas anteriores. */
  genPainStamp?: string;
  /** Variante del WOD con la que se generó (`AthleteProfile.regenVariants` de ese día); si el perfil ya va por otra, la sesión cacheada está vieja. Ausente = 0. */
  regenVariant?: number;
  /**
   * El día cae dentro de la cuenta atrás de una competición (`preparar-competicion`): fase, qué toca en ella y
   * cuántos días faltan. Ver `engine/competition.ts`. En los días de la competición la sesión va vacía.
   */
  competition?: {
    phase: 'construccion' | 'pico-1' | 'pico' | 'taper' | 'activacion' | 'vispera' | 'evento' | 'post';
    /** Titular corto de la fase ("Taper", "Simulacro de competición"…). */
    label: string;
    /** Qué toca en esta fase, en una frase. */
    guidance: string;
    /** Días que faltan para el primer día de la competición (0 el primer día, negativo durante y después). */
    daysToEvent: number;
    /** Hoy es el simulacro de competición. */
    simulacro?: boolean;
    /** Hoy es día de competición (no hay sesión que programar). */
    eventDay?: boolean;
    /** En el taper: reforzado (llegas con fatiga), estándar o afinado (llegas con margen), y por qué. Ver `engine/taperPlan.ts`. */
    taperKind?: 'reforzado' | 'estandar' | 'afinado';
    taperReasons?: string[];
  };
  /** 'custom' cuando el atleta escribio su propia sesion en vez de usar la generada — `blocks` va vacio y el contenido vive en customTitle/customNote. */
  source?: 'generated' | 'custom';
  customTitle?: string;
  customNote?: string;
  /** Etiqueta a mostrar en vez de "Mantenimiento" cuando el atleta cambio deliberadamente el tipo de sesion de hoy (propia/recuperacion/aleatoria) en vez de usar lo programado. */
  swapLabel?: string;
  /**
   * Enfasis del dia cuando el macrociclo lo desvia de "fuerza + WOD": 'fuerza' = solo barra, sin
   * WOD; 'metcon' = solo condicion fisica, sin fuerza pesada ni oly. Ausente = dia mixto normal.
   * Ver `resolveDayEmphasis` en periodization.ts.
   */
  dayEmphasis?: 'fuerza' | 'metcon';
  /** Día de doble WOD (solo acondicionamiento, sin fuerza ni oly): dos piezas con 5-10 min de descanso; las entradas de WOD llevan `wodPart` 1 y 2. Ver `doubleWodSlot`. */
  doubleWod?: boolean;
  /** El bloqueo semanal planificó doble WOD para este día pero hoy no se pudo (descarga, ACWR alto, poca disponibilidad, test, taper…): es un día normal a propósito, no un desacuerdo con el bloqueo. */
  doubleWodSkipped?: boolean;
  /** El WOD de referencia bloqueado para hoy choca con un aviso de molestia activo y se sirvió otro: la sesión no contradice al bloqueo a propósito. */
  wodLockSkipped?: boolean;
  /** Sistema energetico del WOD de hoy (rotacion de dominios del microciclo) — solo con macrociclo activo y en dias no-benchmark. Ver `EnergySystem` en wodDomains.ts. */
  energySystem?: 'base-aerobica' | 'umbral' | 'potencia' | 'recuperacion';
  /** Intensidad relativa de hoy dentro de la onda dura/media/suave de la semana — ausente cuando es 'media' (el caso neutro). Ver `DayIntensity` en weekPlan.ts. */
  dayIntensity?: 'alta' | 'baja';
  /** En que semana de la fase actual del macrociclo cae hoy (1-indexado) — solo con macrociclo activo. */
  phaseWeekInPhase?: number;
  /** Duracion total en semanas de la fase actual — junto a `phaseWeekInPhase` da "semana 3 de 6". */
  phaseLengthWeeks?: number;
  /** Presente cuando hoy cae dentro de un StrengthProgram activo — etiqueta tipo "5/3/1 · Semana 3" a mostrar en vez de la fase del macrociclo. */
  strengthProgramLabel?: string;
  /** Etiqueta junto al bloque wod cuando se añadio opcionalmente sobre un dia de programa de fuerza (ej. "de tu macrociclo"). */
  wodTag?: string;
  /**
   * El atleta corrigio a mano un movimiento/WOD de esta sesion generada (modo edicion, fila a fila —
   * no el reemplazo completo de `source: 'custom'`). Cuenta como sesion "elegida" para todo lo demas:
   * no se regenera aunque el sello de motor quede viejo (`isCachedSessionStale`), no se descarta por
   * huerfana (`isCachedSessionOrphaned`), y gana los empates de sincronizacion entre dispositivos
   * (`mergeSessionCache`) — lo que el atleta puso a mano prevalece sobre lo generado.
   */
  editedByAthlete?: boolean;
  /** Corrección puntual ya aplicada a esta sesión (ver `engine/oneOffCorrections.ts`): evita aplicarla dos veces. */
  manualFix?: string;
}

export type RxOrScaled = 'rx' | 'scaled';

export type WodScoreType = 'time' | 'reps' | 'load' | 'rounds+reps';

export interface WodResult {
  scoreType: WodScoreType;
  /** Valor formateado para mostrar, ej. "6:42", "8+12", "185 reps", "70 kg", "CAP · 3+7" */
  value: string;
  /** Un WOD por tiempo que NO se terminó: se paró en el time cap. `value` lleva lo que se hizo ("CAP · 3+7"), no un tiempo. */
  capped?: boolean;
  /** Segundos del time cap en el que se paró (solo con `capped`); sirve como cota de tiempo en las estadísticas. */
  capSeconds?: number;
}

/** Qué se escaló de un movimiento del WOD: el peso (usaste menos carga) o el movimiento (lo cambiaste por otro). */
export interface WodScalingEntry {
  movementId: string;
  kind: 'peso' | 'movimiento';
  /** Parte del WOD (1 o 2 en un doble WOD); ausente = la 1. */
  part?: 1 | 2;
  /** Escalado de peso: los kilos que usaste y, si se conocen, los del Rx. */
  loadKg?: number;
  rxKg?: number;
  /** Escalado de movimiento: el movimiento por el que lo cambiaste, si lo dijiste. */
  substituteId?: string;
}

export type LevelTestKey = 'row2k' | 'row5k' | 'fran';

/** Por qué un test programado no sale el día que tocaba (ver `engine/levelTestPlan.ts`). */
export type LevelTestPostpone = 'tu' | 'competicion' | 'rampa' | 'descarga' | 'preparacion' | 'maximo' | 'molestia';

/** Un test de tiempo apuntado a mano para «Tu nivel» (`AthleteProfile.levelTests`). */
export interface LevelTest {
  date: string;
  key: LevelTestKey;
  seconds: number;
}

/**
 * Un resultado de WOD que cuenta para «Tu nivel» (`AthleteProfile.levelLog`): la categoría a la que contó, de qué WOD era, lo que hiciste (en segundos, rondas, repeticiones o
 * kilos según cómo se puntúa) y, si lo había, lo que el motor estimaba (la banda base). Registro largo: el historial solo guarda las últimas 30 sesiones. Solo cuentan los hechos en Rx.
 * Ver `engine/levelCategories.ts`.
 */
export interface LevelResult {
  date: string;
  part: 1 | 2;
  category: 'velocidad' | 'resistencia' | 'peso-corporal' | 'pesado' | 'ligero' | 'largo';
  /** Qué WOD es (la misma clave del modo fantasma): con ella se comparan las veces que lo repites. */
  key: string;
  scoreType: 'time' | 'reps' | 'load' | 'rounds+reps';
  value: number;
  /** Lo que el motor estimaba para ese WOD (misma unidad que `value`), si lo sabía. */
  ref?: number;
  /** Solo en un resultado escalado: cuánto vale frente al Rx (0-1). Sin él, es Rx. */
  factor?: number;
}

/**
 * La ficha de un WOD hecho (una por fecha y parte) para el informe del Escáner: de qué tipo era y cómo fue. Se calcula con `engine/wodFacts.ts`
 * y se archiva en `AthleteProfile.wodArchive`, porque el historial solo guarda las últimas 30 sesiones.
 */
export interface WodFact {
  date: string;
  part: 1 | 2;
  movementIds: string[];
  /** Qué WOD es (la clave del modo fantasma): con ella se comparan las veces que lo repites. */
  key?: string;
  /** Un benchmark clásico. */
  reference?: boolean;
  /** Letras de sus modalidades: M (cardio), G (gimnasia) y W (peso). */
  modality?: string;
  scheme?: '1' | '2' | '3' | 'chipper' | 'varios';
  minutes?: number;
  /** Repeticiones totales (sin metros, calorías ni segundos). */
  reps?: number;
  load?: 'sin' | 'ligero' | 'pesado';
  scoreType?: WodScoreType;
  value?: string;
  /** El resultado como número comparable (segundos, rondas, repeticiones o kilos). */
  num?: number;
  capped?: boolean;
  /** Frente a lo que el motor preveía (>1 = mejor); solo en Rx. */
  vsTarget?: number;
  scaled?: boolean;
  /** Lo que dijiste que escalaste en esta parte (peso o movimiento); vacío si está escalado sin decir qué. */
  scales?: Omit<WodScalingEntry, 'part'>[];
  feel?: WodFeel;
  /** Las dos últimas rondas entre las dos primeras (>1 = acabas más lento). */
  fade?: number;
  /** Velocidad en cada cuarto del WOD (1 = el más rápido). */
  quarters?: number[];
  /** El movimiento que más cede al final (nombre). */
  weak?: string;
}

/** Una línea del registro del WOD (`AthleteProfile.wodLog`). */
export interface WodLogEntry {
  date: string;
  movementIds: string[];
  /** Qué se escaló; un array vacío es todo Rx. */
  scaling: WodScalingEntry[];
  capped?: boolean;
  feel?: WodFeel;
}

/**
 * Los parciales de un WOD por tiempo cronometrado con el reloj de entreno («modo fantasma», ver `engine/wodGhost.ts`): lo que tardó cada
 * tramo, por rondas o por movimientos. Sirven de fantasma la próxima vez que se haga el mismo WOD.
 */
export interface WodSplitsRecord {
  date: string;
  /** Parte del WOD (1 o 2 en un doble WOD). */
  part: 1 | 2;
  /** Qué WOD es: el id del benchmark, del catálogo o de la biblioteca, o una huella de formato y movimientos si lo generó el coach. */
  key: string;
  /** Tramos por ronda o por movimiento (en cada ronda, los movimientos en orden). */
  mode: 'ronda' | 'movimiento';
  /** Nombres de los tramos de una vuelta (los movimientos); vacío por rondas. */
  labels: string[];
  /** Lo que tardó cada tramo, en segundos y en orden. Un WOD parado en el cap lleva solo los hechos. */
  segments: number[];
  totalSeconds: number;
  /** Se hizo como estaba escrito (true) o escalado. */
  rx: boolean;
  capped?: boolean;
  /** Un AMRAP («tantas rondas en N minutos»): cada tramo es una ronda completada y no hay un total fijo de tramos. */
  amrap?: boolean;
  /**
   * La familia del WOD (formato y duración, sin los movimientos: «amrap|45|rec», «time|5r»). Sirve de fantasma aproximado cuando el WOD exacto no
   * se ha repetido nunca, que es lo normal en uno generado por el coach.
   */
  family?: string;
  /** Qué había que hacer en cada tramo (ver `WodPlan`): sin ello un tiempo por tramo no dice cuántas repeticiones eran. Ausente en los anteriores. */
  plan?: WodPlan;
  /** Lo que tardó cada movimiento, cronometrado con las tarjetas (un toque por movimiento), sin contar los descansos (ver `engine/wodClockPlan.ts`). */
  moves?: { movementId?: string; name: string; amount?: string; loadKg?: number; group: number; seconds: number }[];
  /** Un WOD con descansos o tramos por tiempo: sus parciales no son rondas seguidas. */
  intervals?: boolean;
  /**
   * Con qué registro de pulso casa: su `startedAt` y cuántos segundos llevaba ya su reloj cuando este cronómetro iba por el cero (casi siempre 0).
   * El pulso del segundo `t` de este WOD está en `during[(t + offsetSec) / 5]`.
   */
  heart?: { startedAt: number; offsetSec: number };
}

/** La foto de lo prescrito en un WOD cronometrado por tramos, guardada con sus parciales. */
export interface WodPlan {
  /** El formato tal como estaba escrito («21-15-9», «5 rondas»…); en un benchmark lleva las repeticiones de cada movimiento. */
  format?: string;
  /** Los movimientos de una vuelta, en el orden de los tramos, con las repeticiones y los kilos propuestos cuando se conocen por separado. */
  moves: { movementId: string; reps?: string; loadKg?: number; swappedTo?: string }[];
  /** Las repeticiones de cada ronda de una escalera. */
  repsByRound?: number[];
}

/** Cómo de duro fue el WOD: fácil, justo o duro. */
export type WodFeel = 'facil' | 'justo' | 'duro';

export interface SessionHistoryEntry {
  date: string;
  /**
   * Qué movimientos del WOD se escalaron y cómo (peso o movimiento). Ausente = no se anotó (entradas anteriores o días sin WOD); un array vacío
   * es «lo hice todo Rx». Alimenta «Tu WOD por zonas» (`engine/wodMovements.ts`).
   */
  wodScaling?: WodScalingEntry[];
  /** Cómo de duro fue el WOD (fácil, justo, duro). */
  wodFeel?: WodFeel;
  /** Los parciales por tramo del WOD cronometrados con el reloj (una entrada por parte). Ausente = no se cronometró por tramos. */
  wodSplits?: WodSplitsRecord[];
  /**
   * Minutos del programa de fuerza que convive con el macro que ya están sumados a `durationMin` y a `rpe` de esta entrada (ver `engine/companionLoad.ts`).
   * Solo existe en el historial derivado que se usa para calcular carga y esfuerzo; nunca se guarda. Su presencia evita sumar dos veces lo mismo.
   */
  companionLoadMin?: number;
  mesocycleWeek: number;
  movementIds: string[];
  rxOrScaled: RxOrScaled;
  /** Percepcion de esfuerzo, escala 1-10 */
  rpe: number;
  /** Duracion real de la sesion en minutos, usada para calcular sRPE (RPE x duracion) */
  durationMin: number;
  /** Resultado real del WOD de esa sesion, si se registro */
  wodResult?: WodResult;
  /** `wodResult` es de un WOD que el atleta escribió a su manera (otra cosa o sesión propia): no cuenta para Tu nivel ni lleva Rx. */
  freeWod?: boolean;
  /** Resultado de la parte 2 de un día de doble WOD (`wodResult` guarda el de la parte 1). Ausente en un día de un solo WOD. */
  wodResult2?: WodResult;
  /** Hora a la que se cerró la sesión («19:40»), solo en las cerradas el mismo día: sitúa el entreno en «Tu energía». */
  closedAt?: string;
  /** Carga real levantada en un dia de test 1RM (fuerza u oly), si la sesion incluia uno */
  testLoadKg?: number;
  /** El peso de cada máximo del día (hay días con dos). `testLoadKg` repite el primero; ver `testMarksOf`. */
  tests?: { movementId: string; kg: number }[];
  /**
   * movementIds solo del bloque WOD de esa sesion (no toda la sesion) — para el analisis de
   * dominios de acondicionamiento sin tener que re-inferir que movimientos eran del metcon.
   * Ausente en entradas anteriores a esta feature.
   */
  wodMovementIds?: string[];
  /** Repeticiones hechas en la pieza corta de GHD o muscle-up de la temporada (ver `engine/seasonGymDose`). */
  gymDone?: Record<string, number>;
  /**
   * Patron del levantamiento de fuerza principal de esa sesion (bloque 'strength'). Lo escribe
   * `toHistoryEntry`. Es la fuente fiable para "no repetir patron dos dias seguidos": `movementIds`
   * se contamina con movimientos de barra del calentamiento y del WOD. Ausente en entradas
   * anteriores a esta feature (se cae al escaneo de `movementIds`).
   */
  strengthPattern?: MovementPattern;
  /**
   * Familia del levantamiento olimpico principal de esa sesion (bloque 'oly'): 'snatch' o 'clean'
   * (agrupa clean & jerk). Lo escribe `toHistoryEntry`. Misma razon que `strengthPattern`: sin esto,
   * detectar la familia escaneando `movementIds` se contamina con un power-clean o clean-and-jerk
   * que el WOD haya programado ese dia, y el motor "ve" la familia equivocada al decidir si repite.
   * Union inline en vez de importar `OlyFamily` del motor para no acoplar la capa de datos con el
   * motor (mismo motivo que `energySystem`). Ausente en entradas anteriores a esta feature.
   */
  olyFamily?: 'snatch' | 'clean';
  /**
   * Sistema energetico que el planificador asigno al WOD de ese dia — estructuralmente igual a
   * `EnergySystem` de `src/engine/wodDomains.ts` (union inline aqui para no acoplar la capa de
   * datos con el motor). Ausente en entradas anteriores a esta feature y en dias de benchmark.
   */
  energySystem?: 'base-aerobica' | 'umbral' | 'potencia' | 'recuperacion';
  /**
   * Tipo de formato del WOD generado ese dia (`WodFormatKind` del motor, como string para no acoplar
   * la capa de datos) — memoria para no repetir formato dos dias seguidos. Ausente en benchmarks y
   * en entradas anteriores a esta feature.
   */
  wodFormatKind?: string;
  /** Id del WOD real de la biblioteca hecho ese día (ver `SessionBlockResult.wodLibraryId`), para no repetirlo pronto. */
  wodLibraryId?: string;
  /** Id de catálogo (`bm:…`) del WOD de programación real hecho ese día (ver `SessionBlockResult.wodCatalogId`). */
  wodCatalogId?: string;
  /** Un día de doble WOD: los ids de catálogo (`lib:…` / `bm:…`) de sus dos partes, para no repetir ninguna. */
  wodCatalogIds?: string[];
  /**
   * Los bloques del WOD que se hizo ese día (sin las notas largas): permiten repetirlo después, también si lo generó el coach, que no tiene
   * id de catálogo. Ausente en las entradas anteriores a esta función.
   */
  wodBlocks?: SessionBlockResult[];
  /**
   * La categoría de «Tu nivel» a la que contó cada parte del WOD de ese día (ver `engine/wodCategory.ts`); una parte sin categoría clara no aparece. Se guarda al
   * cerrar la sesión con tus marcas de entonces, para no tener que volver a clasificar con marcas que ya cambiaron. Ausente en entradas anteriores.
   */
  wodCategories?: Partial<Record<1 | 2, 'velocidad' | 'resistencia' | 'peso-corporal' | 'pesado' | 'ligero' | 'largo'>>;
  /** Los resultados de este día que cuentan para «Tu nivel» (van también al registro largo `levelLog` del perfil al guardar la entrada). */
  levelResults?: LevelResult[];
  /** Los resultados escalados de este día con su `factor` (ver `AthleteProfile.levelScaledLog`). */
  levelScaled?: LevelResult[];
  /**
   * Punto medio de la banda BASE (sin calibrar) del objetivo del WOD de ese dia, con su formato y
   * unidad — junto a `wodResult` permite medir cuanto rinde el atleta respecto a la estimacion del
   * motor y calibrarla (ver `getWodPerformance`). Ausente en benchmarks, objetivos cualitativos y
   * entradas anteriores a esta feature.
   */
  wodTargetBase?: { kind: string; unit: 'seconds' | 'rounds' | 'reps'; mid: number };
  /**
   * Partes de la sesión que el atleta marcó como NO hechas al cerrarla (ver `engine/sessionParts.ts`). El resto de campos de la entrada
   * ya no incluye esos bloques (movimientos, formato y resultado del WOD…). Ausente = se hizo todo, y en las entradas anteriores a esta función.
   */
  skipped?: SkippedPart[];
  /** Cómo salió el skill del día, si se hizo y se marcó al cerrar (mueve el paso de su escalera; ver `engine/skillFocus.ts`). */
  skillOutcome?: 'limpio' | 'justo' | 'no';
}

/** Por qué no se hizo una parte de la sesión (opcional al marcarla). */
export type SkipReason = 'molestia' | 'cansancio' | 'competicion' | 'tiempo' | 'otro';

/** Una parte de la sesión que no se hizo: el bloque y, en un día de doble WOD, cuál de las dos partes del WOD. */
export interface SkippedPart {
  block: 'strength' | 'oly' | 'wod' | 'accessory' | 'skill';
  part?: 1 | 2;
  reason?: SkipReason;
}

export const DEFAULT_PROFILE: AthleteProfile = {
  prs: {
    backSquat: 100,
    frontSquat: 80,
    benchPress: 80,
    deadlift: 120,
    strictPress: 50,
    clean: 70,
    snatch: 55,
    cleanAndJerk: 75,
  },
  trainingDaysPerWeek: 4,
  macrocycles: [],
  goals: [],
  strengthPrograms: [],
  painFlags: [],
};

export type GoalType =
  | 'subir-pr'
  | 'elevar-fuerza'
  | 'mejorar-gimnasticos'
  | 'mejorar-potencia'
  | 'preparar-competicion'
  | 'elevar-resistencia';

export type GoalEmphasis = 'moderado' | 'intensivo';

export interface Goal {
  id: string;
  type: GoalType;
  /** Requerido para subir-pr, elevar-fuerza, mejorar-potencia, mejorar-gimnasticos */
  movementId?: string;
  /** Fecha ISO objetivo (yyyy-mm-dd) */
  targetDate: string;
  /**
   * Solo `preparar-competicion` de varios días: último día de la competición (inclusive). `targetDate` es el PRIMER día.
   * Ausente = competición de un solo día. Ver `engine/competition.ts`.
   */
  eventEndDate?: string;
  emphasis: GoalEmphasis;
  createdAt: string;
  /**
   * Solo `mejorar-gimnasticos` con arbol de progresion: punto de partida declarado por el atleta,
   * 0-1 (0 = desde el principio, 1 = ya en el movimiento objetivo). El motor nunca programa un
   * escalon por debajo de esto — la fecha objetivo sigue tirando hacia arriba desde ahi. Ausente =
   * comportamiento anterior (empieza siempre por el escalon mas facil).
   */
  skillLevel?: number;
  /** Solo `preparar-competicion`: la fecha es una estimación (aún no hay fecha oficial) y se cambia cuando se sepa. */
  provisional?: boolean;
  /**
   * Solo objetivos de fuerza y halterofilia (`subir-pr`, `elevar-fuerza`, `mejorar-potencia`) con un levantamiento que tiene PR: el peso que
   * quieres alcanzar para la fecha objetivo. Con él el coach mide el avance en kilos (`engine/goalTarget.ts`). Ausente = solo cuenta el tiempo.
   */
  targetKg?: number;
  /** El PR de ese levantamiento cuando se puso la meta: el punto de partida de la línea de avance. */
  startKg?: number;
  /** Solo `preparar-competicion` ya pasada: cómo la viviste (1 muy mal … 5 muy bien) y cuándo se cerró con Rex. */
  result?: { feeling: 1 | 2 | 3 | 4 | 5; closedAt: string };
}

/** Para qué es una rutina de movilidad: estirar tras entrenar, una sesión de movilidad o calentar antes. */
export type MobilityPurpose = 'recuperar' | 'movilidad' | 'calentar';

/** Una rutina de movilidad hecha (o a medias, si pasó de la mitad). */
export interface MobilityLogEntry {
  id: string;
  /** Fecha ISO del día en que se hizo. */
  date: string;
  /** Hora de inicio aproximada («22:00»), para ordenar lo del día; las antiguas no la tienen. */
  time?: string;
  purpose: MobilityPurpose;
  zones: MobilityZone[];
  /** Minutos que duró de verdad (redondeados). */
  minutes: number;
  /** Ejercicios hechos. */
  exercises: number;
}

/** Cómo nota el atleta una zona, de 1 a 5. */
export interface MobilityRating {
  date: string;
  zone: MobilityZone;
  value: 1 | 2 | 3 | 4 | 5;
}