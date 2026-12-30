import type { TabId } from './navItems';

/**
 * Lo que Rex enseña de la app: cada parada es una parte que se toca y no se ve a simple vista. Sueltas salen como descubrimientos (una como mucho
 * al día, cada una una sola vez); todas seguidas son el recorrido de «Enséñame la app».
 */
export type TourStopId = 'aros' | 'fechas' | 'adaptar' | 'comido' | 'rex';

export interface TourStop {
  id: TourStopId;
  tab: TabId;
  /** Lo que se ilumina. */
  selector: string;
  text: string;
}

export const TOUR_STOPS: readonly TourStop[] = [
  { id: 'aros', tab: 'dashboard', selector: '[data-tour="aros"]', text: 'Toca un aro y te cuento de dónde sale cada número.' },
  { id: 'fechas', tab: 'dashboard', selector: '[data-testid="open-year"]', text: 'Toca las fechas y ves el año entero, con tus entrenos y tus marcas.' },
  { id: 'adaptar', tab: 'planificacion', selector: '[data-testid="adapt-session"]', text: '¿Hoy no te encaja? En «Adaptar» la acorto, la endurezco o te doy otro WOD.' },
  { id: 'comido', tab: 'nutricion', selector: 'input[aria-label="Qué has comido"]', text: 'Escribe lo que has comido, como lo dirías, y lo apunto yo.' },
  { id: 'rex', tab: 'dashboard', selector: '[aria-label="Hablar con Rex (RexLab)"]', text: 'Y aquí me tienes: tócame y dime lo que quieres, hablando o escribiendo.' },
];

export interface TourMemory {
  seen: TourStopId[];
  /** El último día que salió un descubrimiento. */
  day: string | null;
}

const KEY = 'tb-rex-tour';

export function loadTour(storage: Pick<Storage, 'getItem'> | null): TourMemory {
  try {
    const saved = JSON.parse(storage?.getItem(KEY) ?? 'null') as TourMemory | null;
    return saved && Array.isArray(saved.seen) ? { seen: saved.seen, day: saved.day ?? null } : { seen: [], day: null };
  } catch {
    return { seen: [], day: null };
  }
}

export function saveTour(storage: Pick<Storage, 'setItem'> | null, memory: TourMemory): void {
  try {
    storage?.setItem(KEY, JSON.stringify(memory));
  } catch {
    /* sin almacenamiento: volverá a salir al recargar */
  }
}

/** El descubrimiento que toca en esta pestaña; null si hoy ya salió uno o no queda ninguno a la vista. */
export function nextDiscovery(memory: TourMemory, tab: TabId, day: string, exists: (selector: string) => boolean): TourStop | null {
  if (memory.day === day) return null;
  return TOUR_STOPS.find((stop) => stop.tab === tab && !memory.seen.includes(stop.id) && exists(stop.selector)) ?? null;
}
