import { Fragment, type ReactNode } from 'react';
import { Activity, BedDouble, Bike, Dumbbell, Footprints, Pencil, PersonStanding, Users, type LucideIcon } from 'lucide-react';
import type { ActivityKind, EnergyItem } from './dayEnergy';
import { EnergyPill } from './EnergyPill';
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
  /** Rex guía, debajo de esta fila; `pointed` le pone el aro. */
  guide?: ReactNode;
  pointed?: boolean;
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
  // Con pulso grabado, la fila va plegada: el pulso y el paso a lo que hiciste se ven al tocarla.
  const folded = Boolean(pulse);
  return (
    <MiniCard
      icon={ICON[item.activity]}
      tone={TONE[item.activity]}
      title={item.name}
      subtitle={subtitleOf(item)}
      muted={!item.done}
      testId="activity-row"
      kind={item.kind}
      onOpen={folded ? undefined : onOpen}
      fold={folded}
      chip={<EnergyPill cost={item.cost} gain={item.gain} planned={!item.done} soft small />}
      trailing={
        onRemove ? (
          <button type="button" onClick={onRemove} className="-mr-1 min-h-9 px-1 text-[13px] font-semibold text-neutral-300 underline underline-offset-4 hover:text-white" data-testid="activity-remove">
            Quitar
          </button>
        ) : undefined
      }
    >
      {pulse && (
        <div className="flex flex-col gap-2">
          {pulse}
          {onOpen && (
            <button type="button" onClick={onOpen} className="min-h-9 text-center text-[13px] font-medium text-neutral-300 transition-colors hover:text-white" data-testid="activity-open">
              Ver lo que hiciste
            </button>
          )}
        </div>
      )}
    </MiniCard>
  );
}

/**
 * El día en filas iguales y, al final, «Editar el día» como texto gris: abre la hoja del día (añadir, corregir, borrar, descansar). En un día de
 * descanso, entre las filas y el enlace va la movilidad propuesta (`suggestion`).
 */
export function ActivityList({ rows, onEdit, suggestion, pulse, after }: { rows: ActivityEntry[]; onEdit: () => void; suggestion?: ReactNode; pulse?: ReactNode; /** Otras minitarjetas que cuelgan de la lista (recuperación, nutrición). */ after?: ReactNode }) {
  const boxed = rows.length > 0 || Boolean(suggestion) || Boolean(pulse) || Boolean(after);
  // Lo secundario va como texto gris, sin caja ni color: el único botón de color del día es «Empezar».
  const links = (
    <div className="flex items-center justify-center">
      <button type="button" onClick={onEdit} className="flex min-h-10 items-center justify-center gap-1.5 px-2 text-[13px] font-medium text-neutral-400 transition-colors hover:text-white" data-testid="edit-day">
        <Pencil size={14} strokeWidth={2.25} aria-hidden="true" />
        Editar el día
      </button>
    </div>
  );
  if (!boxed) return <div data-testid="activity-list">{links}</div>;
  return (
    <div className="flex flex-col gap-1" data-testid="activity-list">
      <div className="flex flex-col gap-2">
        {rows.map(({ guide, pointed, ...row }) => (
          <Fragment key={row.item.id}>
            <div className={pointed ? 'rounded-2xl ring-2 ring-brand-orange' : undefined}>
              <ActivityRow {...row} />
            </div>
            {guide}
          </Fragment>
        ))}
        {pulse}
        {suggestion}
        {after}
      </div>
      {links}
    </div>
  );
}
