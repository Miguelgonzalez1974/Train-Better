import type { ReactNode } from 'react';
import { Activity, BedDouble, Bike, Dumbbell, Footprints, PersonStanding, Plus, Users, type LucideIcon } from 'lucide-react';
import type { ActivityKind, EnergyItem } from './dayEnergy';
import { EnergyPill } from './EnergyPill';
import { SectionLabel } from '../shell/SectionLabel';
import { MiniCard, type MiniTone } from './MiniCard';

const ICON: Record<ActivityKind, LucideIcon> = {
  sesion: Dumbbell,
  programa: Dumbbell,
  clase: Dumbbell,
  running: Footprints,
  bici: Bike,
  fuerza: Dumbbell,
  equipo: Users,
  otro: Activity,
  descanso: BedDouble,
  movilidad: PersonStanding,
};

export interface ActivityEntry {
  item: EnergyItem;
  /** Lo que pasa al tocarla; sin él la fila no se toca. */
  onOpen?: () => void;
  /** Quitar la fila (el descanso de hoy): sale a la derecha. */
  onRemove?: () => void;
  /** El pulso grabado en ese entreno: cuelga dentro de su minitarjeta. */
  pulse?: ReactNode;
}

const TONE: Record<ActivityKind, MiniTone> = {
  sesion: 'fuerza',
  programa: 'fuerza',
  clase: 'fuerza',
  fuerza: 'fuerza',
  running: 'cardio',
  bici: 'cardio',
  equipo: 'cardio',
  otro: 'cardio',
  movilidad: 'movilidad',
  descanso: 'descanso',
};

/** La línea pequeña de una minitarjeta: los minutos, el RPE y de qué iba («62 min · RPE 7 · DL + WOD»). */
function subtitleOf(item: EnergyItem): string | undefined {
  // La movilidad ya empieza su detalle por los minutos.
  const hasMinutes = item.detail?.startsWith(`${item.minutes} min`) === true;
  const parts = [item.minutes > 0 && !hasMinutes ? `${item.done ? '' : '~'}${item.minutes} min` : null, item.rpe > 0 ? `RPE ${item.done ? '' : '~'}${String(item.rpe).replace('.', ',')}` : null, item.detail ?? null].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : undefined;
}

/** Una minitarjeta por actividad: el icono de su tipo, el nombre (y debajo minutos, RPE y de qué iba) y lo que resta o suma. Al tocarla se abre lo que hiciste (o se corrige, si lo añadiste a mano). El pulso de ese entreno cuelga dentro. */
function ActivityRow({ item, onOpen, onRemove, pulse }: ActivityEntry) {
  return (
    <MiniCard
      icon={ICON[item.activity]}
      tone={TONE[item.activity]}
      title={item.name}
      subtitle={subtitleOf(item)}
      muted={!item.done}
      testId="activity-row"
      kind={item.kind}
      onOpen={onOpen}
      chip={<EnergyPill cost={item.cost} gain={item.gain} planned={!item.done} soft small />}
      trailing={
        onRemove ? (
          <button type="button" onClick={onRemove} className="-mr-1 min-h-9 px-1 text-[13px] font-semibold text-neutral-300 underline underline-offset-4 hover:text-white" data-testid="activity-remove">
            Quitar
          </button>
        ) : undefined
      }
    >
      {pulse}
    </MiniCard>
  );
}

/**
 * El día en filas iguales y, al final, «Añadir entreno» como texto gris. Antes de entrenar, a su lado está «Hoy no entreno»; en un día de
 * descanso, entre las filas y el botón va la movilidad propuesta (`suggestion`).
 */
export function ActivityList({ rows, onAdd, onRest, suggestion, pulse, heading }: { rows: ActivityEntry[]; onAdd: () => void; onRest?: () => void; suggestion?: ReactNode; pulse?: ReactNode; heading?: string }) {
  const boxed = rows.length > 0 || Boolean(suggestion) || Boolean(pulse);
  // Lo secundario va como texto gris, sin caja ni color: el único botón de color del día es «Empezar».
  const link = 'flex min-h-10 items-center justify-center gap-1.5 px-2 text-[13px] font-medium text-neutral-400 transition-colors hover:text-white';
  const links = (
    <div className="flex items-center justify-center gap-5">
      <button type="button" onClick={onAdd} className={link} data-testid="add-workout">
        <Plus size={14} strokeWidth={2.5} aria-hidden="true" />
        Añadir entreno
      </button>
      {onRest && (
        <button type="button" onClick={onRest} className={link} data-testid="rest-today">
          <BedDouble size={14} strokeWidth={2.25} aria-hidden="true" />
          Hoy no entreno
        </button>
      )}
    </div>
  );
  if (!boxed) return <div data-testid="activity-list">{links}</div>;
  return (
    <div className="flex flex-col gap-1" data-testid="activity-list">
      {heading && rows.length > 0 && <SectionLabel className="px-1">{heading}</SectionLabel>}
      <div className="flex flex-col gap-2">
        {rows.map((row) => (
          <ActivityRow key={row.item.id} {...row} />
        ))}
        {pulse}
        {suggestion}
      </div>
      {links}
    </div>
  );
}
