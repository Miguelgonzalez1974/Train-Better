import { useMemo } from 'react';
import { BedDouble, ChevronRight, Dumbbell } from 'lucide-react';
import type { AthleteProfile, Goal, SessionHistoryEntry } from '../../data/athlete/types';
import { toLocalIsoDate } from '../../engine/periodization';
import { buildWeekDays, sessionForDate } from '../planificacion/weekDays';
import { sessionNameOf } from './sessionCardModel';

/** Mañana a las 12:00 (sin saltos de hora). */
function tomorrowOf(todayIso: string): Date {
  const d = new Date(`${todayIso}T12:00:00`);
  d.setDate(d.getDate() + 1);
  return d;
}

/**
 * «Mañana», al cerrar la sesión de hoy: qué toca y con cuánto esfuerzo previsto, en una fila quieta. Tocarla abre la ventana de ese día (la misma de la tira
 * de la semana). Si mañana es descanso lo dice sin más.
 */
export function TomorrowRow({
  profile,
  history,
  goals,
  todayIso,
  onOpen,
}: {
  profile: AthleteProfile;
  history: SessionHistoryEntry[];
  goals: Goal[];
  todayIso: string;
  onOpen: (date: Date) => void;
}) {
  const date = useMemo(() => tomorrowOf(todayIso), [todayIso]);
  const info = useMemo(() => {
    const day = buildWeekDays(profile, history, goals, todayIso, [date])[0];
    if (day.kind !== 'planned') return { rest: true as const, title: 'Descanso', strain: 0 };
    const session = sessionForDate(profile, history, goals, date);
    return { rest: false as const, title: session ? sessionNameOf(session) : 'Sesión prevista', strain: day.strain };
  }, [profile, history, goals, todayIso, date]);
  const Icon = info.rest ? BedDouble : Dumbbell;
  return (
    <button
      type="button"
      onClick={() => onOpen(date)}
      data-testid="tomorrow-row"
      data-day={toLocalIsoDate(date)}
      className="flex min-h-12 w-full items-center gap-3 rounded-[10px] bg-white/[0.03] px-3 py-2 text-left transition-colors hover:bg-white/[0.06]"
    >
      <Icon size={16} className="shrink-0 text-neutral-500" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-neutral-500">Mañana</span>
        <span className="block truncate text-sm font-semibold text-neutral-200">{info.title}</span>
      </span>
      {!info.rest && info.strain > 0 && <span className="num shrink-0 text-[13px] text-neutral-400">~{info.strain}</span>}
      <ChevronRight size={16} className="shrink-0 text-neutral-600" aria-hidden="true" />
    </button>
  );
}
