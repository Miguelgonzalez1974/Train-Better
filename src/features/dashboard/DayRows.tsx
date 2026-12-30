import type { ReactNode } from 'react';
import { HeartPulse, Trophy } from 'lucide-react';
import type { DailySession, WodHeartRecord } from '../../data/athlete/types';
import { competitionHeadline } from '../shell/competitionMeta';
import { PartGuard } from '../shell/PartGuard';
import { SectionLabel } from '../shell/SectionLabel';
import { ActivityList, type ActivityEntry } from './ActivityList';
import { isTraining, type EnergyItem } from './dayEnergy';
import { assignPulse } from './heartDay';
import { HeartLines } from './HeartLines';
import { MiniCard } from './MiniCard';
import type { GuideId } from './rexGuide';
import { SessionCard } from './SessionCard';
import type { SessionCardModel } from './sessionCardModel';

/**
 * Las filas de «Tu día»: la noche cuando toca, la tarjeta de la sesión mientras está por hacer, una fila por cada cosa del día (entrenos,
 * descanso y movilidad), «Editar el día», de dónde sales y el Escáner.
 */
export function DayRows({
  isToday,
  session,
  card,
  sessionEnergy,
  others,
  resting,
  onRemoveRest,
  suggestion,
  onEditMobility,
  top,
  checkin,
  morning,
  tomorrow,
  onOpenDone,
  onNavigateToPlanificacion,
  onEditDay,
  onEditWorkout,
  extra,
  pulse,
  sleep,
  nutrition,
  recovery,
  tests,
  onSkipSession,
  onRecoverSession,
  plannedInRing,
  guide,
  sessionSkipped = false,
}: {
  isToday: boolean;
  /** La sesión de hoy (solo para el rótulo de la competición cercana). */
  session: DailySession | null;
  /** Lo que enseña la tarjeta de la sesión (ver `buildSessionCard`). */
  card: SessionCardModel;
  /** Lo que la sesión resta de energía, hecha o prevista. */
  sessionEnergy: EnergyItem | undefined;
  /** El resto del día: descanso, programa de fuerza, entrenos añadidos y movilidad. */
  others: EnergyItem[];
  /** Hoy está marcado como descanso y no has entrenado: la sesión se aparta. */
  resting: boolean;
  /** Quitar la marca de descanso de hoy. */
  onRemoveRest?: () => void;
  /** La movilidad propuesta para un día de descanso. */
  suggestion?: ReactNode;
  onEditMobility: (id: string) => void;
  /** Lo que va antes de la sesión: la pregunta de la noche. */
  top?: ReactNode;
  /** El check-in de hoy, si falta: pasa a ser el bloque grande y la sesión espera pequeña debajo. */
  checkin?: ReactNode;
  /** De dónde sales, antes de entrenar. */
  morning?: ReactNode;
  /** La fila «Mañana»: solo se enseña cuando hoy ya hay un entreno hecho. */
  tomorrow?: ReactNode;
  /** Abre la pantalla del entreno hecho: la sesión del macro y la del programa de ese día. */
  onOpenDone: () => void;
  onNavigateToPlanificacion: () => void;
  /** Abre la hoja del día (añadir, corregir, borrar, descansar). */
  onEditDay: () => void;
  onEditWorkout: (id: string) => void;
  /** Lo que cierra «Tu día»: el resultado de un test de nivel y la tarjeta «Escáner» (solo hoy). */
  extra?: ReactNode;
  /** El pulso grabado en los entrenos de ese día: cada uno cuelga de su minitarjeta y los que no son de ninguno van debajo. */
  pulse?: { dayIso: string; records: WodHeartRecord[]; labels: string[]; results: Record<string, string> };
  /** La noche de ayer como minitarjeta, la primera cosa de «Tu día». */
  sleep?: ReactNode;
  /** La minitarjeta de nutrición, tras lo entrenado. */
  nutrition?: ReactNode;
  /** La minitarjeta de recuperación (cómo vas hoy), antes de la nutrición. */
  recovery?: ReactNode;
  /** La minitarjeta «Próximos tests», tras la nutrición. */
  tests?: ReactNode;
  /** «Hoy no la hago» de la sesión de recuperación activa. */
  onSkipSession?: () => void;
  /** «Hacerla» en la tarjeta de una sesión apartada. */
  onRecoverSession?: () => void;
  plannedInRing?: boolean;
  /** Rex fuera de su esquina: qué señala, si ya ha llegado y lo que se dibuja debajo de esa tarjeta. */
  guide?: { id: GuideId; pointing: boolean; node: ReactNode };
  /** La sesión de recuperación de hoy está dejada de lado: su minitarjeta no sale. */
  sessionSkipped?: boolean;
}) {
  const sessionRow = sessionEnergy?.done ? sessionEnergy : undefined;
  // El descanso encabeza; luego lo hecho en su orden (la movilidad detrás de los entrenos) y, al final, lo que falta.
  const rank = (i: EnergyItem) => (!i.done ? 3 : i.kind === 'descanso' ? 0 : i.kind === 'movilidad' ? 2 : 1);
  const items = [...(sessionRow ? [sessionRow] : []), ...others].sort((a, b) => rank(a) - rank(b) || (a.start ?? 24) - (b.start ?? 24));
  // A qué entreno pertenece cada pulso grabado: cuelga de su minitarjeta; los que no se pueden emparejar van sueltos debajo.
  const owner = pulse ? assignPulse(pulse.records, items, pulse.labels) : new Map<number, string>();
  const heartOf = (id: string) => {
    const mine = pulse ? pulse.records.filter((r) => owner.get(r.startedAt) === id).map((r) => r.startedAt) : [];
    return pulse && mine.length > 0 ? (
      <PartGuard name="el pulso del entreno" fallback={null}>
        <HeartLines key={pulse.dayIso} dayIso={pulse.dayIso} labels={pulse.labels} results={pulse.results} only={mine} flat />
      </PartGuard>
    ) : undefined;
  };
  const rows: ActivityEntry[] = items.map((item) => {
    if (item.kind === 'descanso') return { item, onRemove: onRemoveRest };
    if (item.mobilityId) return { item, onOpen: () => onEditMobility(item.mobilityId!) };
    return { item, pulse: heartOf(item.id), onOpen: item.workoutId ? () => onEditWorkout(item.workoutId!) : item.done ? onOpenDone : onNavigateToPlanificacion };
  });
  const loose = pulse && pulse.records.some((r) => !owner.has(r.startedAt)) ? (
    <PartGuard name="el pulso del WOD" fallback={null}>
      <MiniCard icon={HeartPulse} tone="coach" title="Pulso del día" testId="loose-pulse" fold>
        <HeartLines key={pulse.dayIso} dayIso={pulse.dayIso} labels={pulse.labels} results={pulse.results} skip={new Set(owner.keys())} flat />
      </MiniCard>
    </PartGuard>
  ) : undefined;
  // La tarjeta sobra cuando su sesión ya es una fila, en un día de descanso, y en un día sin sesión en el que sí hiciste otra cosa.
  const trained = items.some((i) => i.done && isTraining(i));
  // La sesión apartada se enseña siempre, aunque el día haya quedado como descanso por pasarla a mañana.
  const hideCard = card.kind !== 'skipped' && (resting || sessionSkipped || (card.kind === 'done' && sessionRow !== undefined) || ((card.kind === 'missing' || card.kind === 'program') && (trained || rows.length > 0)));

  const at = (id: GuideId) => (guide?.id === id ? guide.node : null);
  const ring = (id: GuideId) => (guide?.id === id && guide.pointing ? 'rounded-2xl ring-2 ring-brand-orange' : undefined);
  // Hecha la sesión, su tarjeta suele dar paso a la fila: Rex va debajo de la que se vea.
  if (guide?.id === 'hecha' && hideCard && sessionRow) {
    const row = rows.find((r) => r.item === sessionRow);
    if (row) Object.assign(row, { guide: guide.node, pointed: guide.pointing });
  }

  return (
    <section className="mt-1 flex flex-col gap-3">
      {top}
      <SectionLabel className="px-1">Tu día</SectionLabel>
      {isToday && session?.competition && !session.competition.eventDay && (
        <p className="flex items-center gap-1.5 px-1 text-xs font-semibold text-brand-gold">
          <Trophy size={13} strokeWidth={2.5} aria-hidden="true" />
          {competitionHeadline(session.competition)}
        </p>
      )}
      {sleep}
      {checkin && <div className={ring('checkin')}>{checkin}</div>}
      {at('checkin')}
      {!hideCard && (
        <div className={ring('entrenar') ?? ring('hecha')}>
          <SessionCard model={card} energy={sessionEnergy} onOpenPlan={onNavigateToPlanificacion} onOpenDone={onOpenDone} quiet={Boolean(checkin)} onSkip={onSkipSession} onRecover={onRecoverSession} plannedInRing={plannedInRing} />
        </div>
      )}
      {!hideCard && (at('entrenar') ?? at('hecha'))}
      <ActivityList rows={rows} onEdit={onEditDay} suggestion={suggestion} pulse={loose} after={
          recovery || nutrition || tests ? (
            <>
              {recovery}
              {nutrition}
              {tests}
            </>
          ) : undefined
        }
      />
      {/* Con la sesión de hoy hecha, lo que viene mañana. */}
      {trained && tomorrow}
      {morning}
      {extra}
    </section>
  );
}
