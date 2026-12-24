import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight, Minus } from 'lucide-react';
import type { AthleteProfile, Goal, SessionHistoryEntry } from '../../data/athlete/types';
import { toLocalIsoDate } from '../../engine/periodization';
import { buildWeekDays, DAY_LABELS, startOfWeek, weekDatesOf, type WeekDay } from '../planificacion/weekDays';

const SHORT = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' });

/** Cuántas semanas hay de la semana de hoy a la de `iso` (negativo si es anterior). */
function weeksFromToday(iso: string, todayIso: string): number {
  const a = startOfWeek(new Date(`${todayIso}T12:00:00`)).getTime();
  const b = startOfWeek(new Date(`${iso}T12:00:00`)).getTime();
  return Math.round((b - a) / (7 * 86_400_000));
}

/** Lo que dice el día en palabras (para lectores de pantalla y el título). */
function describe(day: WeekDay): string {
  if (day.skipped) return day.skipped === 'movida' ? 'Sesión pasada al día siguiente' : 'Sesión no hecha';
  if (day.kind === 'done') return `Hecho, esfuerzo ${day.strain}`;
  if (day.kind === 'missed') return 'Sin registrar';
  if (day.kind === 'planned') return `Por hacer, esfuerzo previsto ${day.strain}`;
  return day.chosen ? 'Descanso elegido' : 'Descanso';
}

/**
 * La semana a la vista, arriba del Dashboard: siete círculos (hoy en blanco, lo hecho con ✓ y su esfuerzo debajo, lo que viene punteado con «~» y el
 * descanso apagado). Tocar un día lo pone como el día que se mira; los días sobre los que se actúa (los que faltan y los pasados sin apuntar) abren su
 * ventana (`onOpenDay`). Sustituye al selector ‹ Hoy ›.
 */
export function WeekRibbon({
  profile,
  history,
  goals,
  todayIso,
  dayIso,
  onSelectDay,
  onOpenDay,
  onOpenYear,
  left,
}: {
  profile: AthleteProfile;
  history: SessionHistoryEntry[];
  goals: Goal[];
  todayIso: string;
  /** El día que se está mirando. */
  dayIso: string;
  onSelectDay: (iso: string) => void;
  onOpenDay: (date: Date) => void;
  /** Tocar las fechas de la semana abre el año entero. */
  onOpenYear: () => void;
  /** Un botón pequeño a la izquierda de la cabecera de la semana (el del tema), solo en pantallas sin menú lateral. */
  left?: ReactNode;
}) {
  const [weekOffset, setWeekOffset] = useState(() => weeksFromToday(dayIso, todayIso));
  // Si el día que se mira cae en otra semana (se vuelve a hoy, se desliza sobre los aros…), la tira lo sigue.
  useEffect(() => {
    setWeekOffset(weeksFromToday(dayIso, todayIso));
  }, [dayIso, todayIso]);
  const weekDates = useMemo(() => weekDatesOf(new Date(`${todayIso}T12:00:00`), weekOffset), [todayIso, weekOffset]);
  const days = useMemo(() => buildWeekDays(profile, history, goals, todayIso, weekDates), [profile, history, goals, todayIso, weekDates]);
  const away = weekOffset !== 0 || dayIso !== todayIso;
  const nav = 'flex h-8 w-8 items-center justify-center rounded-full text-neutral-400 transition-colors hover:bg-white/10 hover:text-white';

  return (
    <div className="flex flex-col gap-1.5" data-testid="week-ribbon">
      <div className="relative flex items-center justify-center gap-1">
        {left && <div className="absolute -left-1 top-1/2 -translate-y-1/2 md:hidden">{left}</div>}
        <button type="button" onClick={() => setWeekOffset((w) => w - 1)} aria-label="Semana anterior" className={nav}>
          <ChevronLeft size={16} />
        </button>
        <button type="button" onClick={onOpenYear} className="flex h-8 min-w-[8.5rem] items-center justify-center gap-1.5 rounded-full px-2 text-xs text-neutral-400 transition-colors hover:bg-white/10 hover:text-white" aria-label="Ver el calendario del año" data-testid="open-year">
          {SHORT.format(weekDates[0]).replace('.', '')} – {SHORT.format(weekDates[6]).replace('.', '')}
          <CalendarDays size={13} aria-hidden="true" />
        </button>
        <button type="button" onClick={() => setWeekOffset((w) => w + 1)} aria-label="Semana siguiente" className={nav}>
          <ChevronRight size={16} />
        </button>
        {away && (
          <button
            type="button"
            onClick={() => {
              setWeekOffset(0);
              onSelectDay(todayIso);
            }}
            className="absolute right-0 top-1/2 -translate-y-1/2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] font-semibold text-neutral-200 transition-colors hover:bg-white/10"
            data-testid="ribbon-today"
          >
            Hoy
          </button>
        )}
      </div>
      <div className="grid grid-cols-7 gap-0.5 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-1 pb-2 pt-2">
        {days.map((day, index) => {
          const date = weekDates[index];
          const iso = toLocalIsoDate(date);
          const isToday = iso === todayIso;
          const selected = iso === dayIso;
          const done = day.kind === 'done';
          const circle = isToday
            ? { background: 'rgb(var(--c-white))', color: 'rgb(var(--c-brand-bg))', borderColor: 'rgb(var(--c-white))', borderStyle: 'solid' as const }
            : done
              ? { color: 'rgb(var(--c-state-good))', borderColor: 'rgb(var(--c-state-good) / 0.55)', borderStyle: 'solid' as const }
              : day.kind === 'missed'
                ? { color: 'rgb(var(--c-n-300))', borderColor: 'rgb(var(--c-state-low) / 0.6)', borderStyle: 'solid' as const }
                : day.kind === 'planned'
                  ? { color: 'rgb(var(--c-n-300))', borderColor: 'rgb(var(--c-white) / 0.35)', borderStyle: 'dashed' as const }
                  : { color: 'rgb(var(--c-white) / 0.3)', borderColor: 'rgb(var(--c-white) / 0.12)', borderStyle: 'solid' as const };
          const effort = done ? String(day.strain) : day.kind === 'planned' ? `~${day.strain}` : '–';
          const text = `${DAY_LABELS[index]} ${date.getDate()}: ${describe(day)}`;
          return (
            <button
              key={iso}
              type="button"
              onClick={() => {
                // Los días sobre los que se actúa abren su ventana; el resto se mira aquí mismo, con sus aros y sus tarjetas.
                if (iso > todayIso || day.kind === 'missed') onOpenDay(date);
                else onSelectDay(iso);
              }}
              aria-label={text}
              aria-pressed={selected}
              title={text}
              className="flex min-h-14 flex-col items-center gap-1 rounded-xl py-0.5 transition-colors hover:bg-white/[0.05]"
              data-testid="ribbon-day"
              data-day={iso}
              data-kind={day.kind}
            >
              <span className={`text-[10.5px] font-semibold ${selected ? 'text-white' : 'text-neutral-500'}`}>{DAY_LABELS[index]}</span>
              <span
                className="num flex h-8 w-8 items-center justify-center rounded-full border-[1.5px] text-[13px] font-bold"
                style={{ ...circle, boxShadow: selected && !isToday ? '0 0 0 2px rgb(var(--c-brand-bg)), 0 0 0 3.5px rgb(var(--c-white) / 0.85)' : undefined }}
              >
                {done && !isToday ? '✓' : date.getDate()}
              </span>
              {day.skipped ? (
                <span className="flex h-3.5 items-center text-warn" data-testid="ribbon-skipped" aria-hidden="true">
                  {day.skipped === 'movida' ? <ArrowRight size={12} strokeWidth={3} /> : <Minus size={14} strokeWidth={3.5} />}
                </span>
              ) : (
                <span className={`num h-3.5 text-[10.5px] leading-none ${done ? 'text-neutral-200' : 'text-neutral-500'}`}>{effort}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
