import { useMemo, useState } from 'react';
import { appNav } from '../../lib/appNav';
import { handoff } from '../../lib/handoff';
import { Check, ChevronLeft, ChevronRight, Dumbbell, Moon, Zap, Flag } from 'lucide-react';
import { addDaysIso, toLocalIsoDate } from '../../engine/periodization';
import type { AthleteProfile, Goal, SessionHistoryEntry } from '../../data/athlete/types';
import { testName } from '../../engine/levelTestPlan';
import { strainFit } from '../../engine/plannedStrain';
import { buildWeekDays, DAY_LABELS, startOfWeek, weekDatesOf } from './weekDays';
import { WeekDayModal } from './WeekDayModal';

function formatShort(date: Date): string {
  return new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' }).format(date);
}

interface WeekStripProps {
  profile: AthleteProfile;
  history: SessionHistoryEntry[];
  goals: Goal[];
  today?: Date;
  /** Se registró un día pasado que se había quedado sin apuntar: el padre vuelve a leer el historial. */
  onLoggedDay?: () => void;
  /** Se avisa de que las tarjetas de anotar un día pasado están abiertas (el padre esconde a Rex mientras tanto). */
  onLoggingChange?: (open: boolean) => void;
  /** Se marcó o se quitó un descanso elegido: el padre vuelve a leer el perfil. */
  onRestChange?: () => void;
  /** Un día de esta semana que se abre al llegar (desde «Mi semana» del Dashboard). */
  initialDate?: string | null;
}

export function WeekStrip({ profile, history, goals, today = new Date(), onLoggedDay, onLoggingChange, onRestChange, initialDate }: WeekStripProps) {
  const [weekOffset, setWeekOffset] = useState(0);
  const [expanded, setExpanded] = useState<number | null>(() => {
    if (!initialDate || initialDate <= toLocalIsoDate(today)) return null;
    const first = startOfWeek(today);
    const index = Array.from({ length: 7 }, (_, i) => addDaysIso(toLocalIsoDate(first), i)).indexOf(initialDate);
    return index >= 0 ? index : null;
  });
  const todayIso = toLocalIsoDate(today);
  const weekDates = weekDatesOf(today, weekOffset);

  /**
   * Lo que se pinta en cada día de un vistazo: qué fue (hecho, no registrado, previsto, descanso), cuánto esfuerzo (real si
   * ya se hizo, previsto si no: la misma estimación de la sesión de hoy) y de qué va (fuerza o metcon).
   */
  const days = useMemo(() => buildWeekDays(profile, history, goals, todayIso, weekDates), [weekOffset, profile, history, goals]); // eslint-disable-line react-hooks/exhaustive-deps

  // Eje vertical común a toda la semana: de unos 12 puntos bajo lo más bajo a unos 10 sobre lo más alto (franjas incluidas),
  // para que las barras y las franjas de distintos días se comparen y no queden aplastadas.
  const axis = useMemo(() => {
    const values = days.flatMap((d) => [d.band?.low, d.band?.high, d.kind === 'done' || d.kind === 'planned' ? d.strain : undefined]).filter((v): v is number => v !== undefined);
    if (values.length === 0) return { lo: 0, hi: 100 };
    return { lo: Math.max(0, Math.floor((Math.min(...values) - 12) / 5) * 5), hi: Math.min(100, Math.ceil((Math.max(...values) + 10) / 5) * 5) };
  }, [days]);

  return (
    <div className="py-1">
      <div className="mb-2 flex items-center justify-between">
        <button
          onClick={() => setWeekOffset((prev) => prev - 1)}
          title="Semana anterior"
          className="flex h-7 w-7 items-center justify-center rounded-md text-neutral-500 transition-colors duration-200 hover:bg-white/5 hover:text-white"
        >
          <ChevronLeft size={15} />
        </button>
        <div className="flex items-center gap-2 text-xs text-neutral-400">
          <span>
            {formatShort(weekDates[0])} – {formatShort(weekDates[6])}
          </span>
          {weekOffset !== 0 && (
            <button
              onClick={() => setWeekOffset(0)}
              className="rounded-md bg-white/5 px-2 py-0.5 font-semibold text-neutral-300 transition-colors duration-200 hover:bg-white/10"
            >
              Hoy
            </button>
          )}
        </div>
        <button
          onClick={() => setWeekOffset((prev) => prev + 1)}
          title="Semana siguiente"
          className="flex h-7 w-7 items-center justify-center rounded-md text-neutral-500 transition-colors duration-200 hover:bg-white/5 hover:text-white"
        >
          <ChevronRight size={15} />
        </button>
      </div>

      <div className="flex items-stretch gap-1.5">
      <div className="flex min-w-0 flex-1 justify-between gap-1">
        {DAY_LABELS.map((label, index) => {
          const day = days[index];
          const date = weekDates[index];
          const dateIso = toLocalIsoDate(date);
          const isToday = dateIso === todayIso;
          const isSelected = expanded === index;
          // Cada día cuenta: la barra de esfuerzo (real si ya se hizo, previsto si no) sobre una franja que es el objetivo del día,
          // el número exacto y abajo qué fue: hecho (tic), no registrado (anillo rojo), previsto (fuerza o metcon) o descanso (luna).
          // El color dice dónde cae respecto al objetivo: dentro (verde si está hecho, gris si es previsto), te pasas (ámbar)
          // o por debajo (azul), con los mismos márgenes que la sesión de hoy.
          const hasBar = day.kind === 'done' || day.kind === 'planned';
          // Solo se juzga contra un objetivo REAL (fijado por la mañana). La franja estimada de los días que faltan es una
          // referencia: no sabe, por ejemplo, que es semana de descarga, así que no pinta de "por debajo" lo que toca suave.
          const fit = hasBar && day.band && !day.band.estimated ? strainFit(day.strain, day.band).fit : 'dentro';
          const barColor =
            fit === 'se-pasa'
              ? 'rgb(var(--c-state-mid))'
              : fit === 'se-queda-corta'
                ? 'rgb(var(--c-state-cool))'
                : day.kind === 'done'
                  ? 'rgb(var(--c-brand-neon))'
                  : isToday
                    ? 'rgb(var(--c-brand-orange))'
                    : 'rgb(var(--c-n-300) / 0.7)';
          const y = (v: number) => (Math.min(axis.hi, Math.max(axis.lo, v)) - axis.lo) / Math.max(1, axis.hi - axis.lo);
          const BAR_H = 56;
          const bandWord = day.band ? `objetivo ${day.band.low}–${day.band.high}${day.band.estimated ? ' (estimado)' : ''}` : '';
          const fitWord = fit === 'se-pasa' ? ' · te pasas' : fit === 'se-queda-corta' ? ' · por debajo' : '';
          const baseText =
            day.kind === 'done'
              ? `Completado · esfuerzo ${day.strain}${bandWord ? ` · ${bandWord}` : ''}${fitWord}`
              : day.kind === 'missed'
                ? `No registrado${bandWord ? ` · ${bandWord}` : ''}`
                : day.kind === 'planned'
                  ? `Esfuerzo previsto ~${day.strain}${bandWord ? ` · ${bandWord}` : ''}${fitWord}${day.emphasis === 'metcon' ? ' · foco metcon' : day.emphasis === 'fuerza' ? ' · día de fuerza' : ' · día mixto'}`
                  : day.chosen
                    ? 'Descanso elegido'
                    : 'Descanso';
          const text = `${baseText}${day.test ? ` · test de ${testName(day.test)}` : ''}`;
          return (
            <button
              key={label}
              onClick={() => {
                // Un día ya hecho se mira en el Dashboard (el mismo día, con sus aros y su resumen); aquí solo se abren los días sobre los que se actúa.
                if (day.kind === 'done') {
                  handoff.put('dash-act', `dia:${dateIso}`);
                  appNav.goTo('dashboard');
                  return;
                }
                setExpanded((prev) => (prev === index ? null : index));
              }}
              title={text}
              aria-label={`${label} ${date.getDate()}: ${text}`}
              className={`flex flex-1 flex-col items-center gap-1 rounded-xl py-2 text-xs transition-all duration-200 ${
                isSelected
                  ? 'bg-brand-gold/15 ring-1 ring-brand-gold'
                  : isToday
                    ? 'bg-brand-orange/15 ring-1 ring-brand-orange'
                    : 'bg-white/[0.03] hover:bg-white/[0.06]'
              }`}
            >
              <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-neutral-400">
                {label}
              </span>
              <span className="relative my-0.5 flex w-full justify-center" style={{ height: BAR_H }} aria-hidden="true">
                {day.band && (
                  <span
                    className={`absolute inset-x-1 rounded ${day.band.estimated ? 'bg-white/[0.05] ring-1 ring-white/10' : 'bg-white/[0.10]'}`}
                    style={{ bottom: y(day.band.low) * BAR_H, height: Math.max(3, (y(day.band.high) - y(day.band.low)) * BAR_H) }}
                  />
                )}
                <span className="relative flex w-2.5 items-end overflow-hidden rounded-full bg-white/[0.08]" style={{ height: BAR_H }}>
                  {hasBar && <span className="w-full rounded-full" style={{ height: `${Math.max(8, y(day.strain) * 100)}%`, background: barColor }} />}
                </span>
              </span>
              <span className={`num text-xs font-bold leading-none ${hasBar ? '' : 'text-neutral-500'}`} style={hasBar ? { color: barColor } : undefined} aria-hidden="true">
                {hasBar ? `${day.kind === 'planned' ? '~' : ''}${day.strain}` : '–'}
              </span>
              <span className="flex h-4 items-center justify-center" aria-hidden="true">
                {day.kind === 'done' ? (
                  <Check size={14} strokeWidth={3} className="text-brand-neon" />
                ) : day.kind === 'missed' ? (
                  <span className="h-2.5 w-2.5 rounded-full border-2 border-bad/60" />
                ) : day.test ? (
                  <Flag size={13} strokeWidth={2.5} className="text-brand-orange" data-testid="week-test" />
                ) : day.kind === 'planned' ? (
                  // Pesa = fuerza, rayo = metcon, y los días mixtos (fuerza y WOD en equilibrio) llevan los dos juntos.
                  day.emphasis === 'metcon' ? (
                    <Zap size={13} strokeWidth={2.5} className="text-brand-orange" />
                  ) : day.emphasis === 'fuerza' ? (
                    <Dumbbell size={13} strokeWidth={2.5} className="text-brand-gold" />
                  ) : (
                    <span className="flex items-center gap-px">
                      <Dumbbell size={10} strokeWidth={2.5} className="text-brand-gold" />
                      <Zap size={10} strokeWidth={2.5} className="text-brand-orange" />
                    </span>
                  )
                ) : (
                  <Moon size={12} strokeWidth={2.5} className="text-neutral-500" />
                )}
              </span>
            </button>
          );
        })}
      </div>
      </div>
      {expanded !== null && (
        <WeekDayModal
          profile={profile}
          history={history}
          goals={goals}
          date={weekDates[expanded]}
          todayIso={todayIso}
          onClose={() => setExpanded(null)}
          onLoggedDay={onLoggedDay}
          onLoggingChange={onLoggingChange}
          onRestChange={onRestChange}
        />
      )}
    </div>
  );
}
