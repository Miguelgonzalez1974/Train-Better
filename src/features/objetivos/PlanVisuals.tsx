import { Check, type LucideIcon } from 'lucide-react';
import type { Macrocycle } from '../../data/athlete/types';
import { MACRO_PHASE_LABEL, type MacroPhaseBar, type ProgramWeeks, type RampView } from '../../engine/macroPhaseBar';

/** Los dibujos de las tarjetas de Objetivos por dentro: barra por fases, casillas de semanas, escalones de la rampa y la tira de bloques. */

export const PHASE_COLOR: Record<1 | 2 | 3 | 4, string> = { 1: '#60a5fa', 2: '#a78bfa', 3: '#f59e0b', 4: '#4ade80' };
export const MACRO_COLOR = '#d4af37';
export const RAMP_COLOR = '#4ade80';

/** El icono de la tarjeta, en una tesela teñida de su color. */
export function IconTile({ Icon, color, dim }: { Icon: LucideIcon; color: string; dim?: boolean }) {
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: `${color}${dim ? '14' : '24'}`, color }}>
      <Icon size={18} strokeWidth={2.25} aria-hidden="true" />
    </span>
  );
}

/** Cuenta atrás grande de lo que está por empezar. */
export function Countdown({ days, color }: { days: number; color: string }) {
  return (
    <span className="shrink-0 text-right" data-testid="countdown">
      <span className="num block text-[30px] font-extrabold leading-none tracking-tight" style={{ color }}>
        {days}
      </span>
      <span className="block text-[11px] text-neutral-400">{days === 1 ? 'día' : 'días'}</span>
    </span>
  );
}

/** La barra del macrociclo partida en sus fases: lo hecho y lo de ahora con color pleno, lo que viene apagado, y una raya en hoy. */
export function MacroPhaseBarView({ bar }: { bar: MacroPhaseBar }) {
  const few = bar.segments.length <= 5;
  return (
    <div data-testid="macro-phases">
      <div className={`relative ${bar.todayPct !== null ? 'mt-6' : 'mt-3'}`}>
        <div className="flex h-3 gap-[3px]">
          {bar.segments.map((s, i) => (
            <span
              key={i}
              className="h-full rounded-[4px]"
              style={{ width: `${s.widthPct}%`, backgroundColor: PHASE_COLOR[s.phaseIndex], opacity: s.state === 'futuro' ? 0.32 : 1 }}
            />
          ))}
        </div>
        {bar.todayPct !== null && (
          <>
            <span className="absolute -top-[18px] -translate-x-1/2 text-[10px] font-extrabold text-white" style={{ left: `${bar.todayPct}%` }}>
              hoy
            </span>
            <span className="absolute -top-[5px] h-[22px] w-[3px] -translate-x-1/2 rounded-full bg-white shadow-[0_0_0_2px_rgb(var(--c-brand-bg))]" style={{ left: `${bar.todayPct}%` }} />
          </>
        )}
      </div>
      {few ? (
        <div className="mt-1.5 flex gap-[3px] text-[10px] leading-tight text-neutral-400">
          {bar.segments.map((s, i) => {
            const meta = MACRO_PHASE_LABEL[s.phaseIndex];
            const narrow = s.widthPct < 22;
            return (
              <span key={i} className="min-w-0" style={{ width: `${s.widthPct}%` }}>
                <span className={`block truncate ${s.state === 'actual' ? 'font-bold text-white' : ''}`}>{narrow && s.state !== 'actual' ? meta.short : meta.label}</span>
                <span className="block">{s.weeks} sem</span>
              </span>
            );
          })}
        </div>
      ) : (
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-neutral-400">
          {([1, 2, 3, 4] as const).map((p) => (
            <span key={p} className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: PHASE_COLOR[p] }} />
              {MACRO_PHASE_LABEL[p].label}
            </span>
          ))}
        </div>
      )}
      {bar.line && <p className="mt-3 text-[13px] leading-snug text-neutral-200">{bar.line}</p>}
    </div>
  );
}

/** Una casilla por semana del programa: hechas con ✓, la de hoy con aro, las que faltan en gris; debajo, lo que toca si el método lo marca. */
export function ProgramWeeksView({ weeks, color }: { weeks: ProgramWeeks; color: string }) {
  const rows = Math.ceil(weeks.total / 8);
  const cols = Math.ceil(weeks.total / rows);
  const hasTags = weeks.tags.some(Boolean);
  return (
    <div data-testid="program-weeks" className="mt-4 grid gap-x-[5px] gap-y-1.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {weeks.tags.map((tag, i) => {
        const done = i < weeks.now;
        const now = i === weeks.now;
        return (
          <div key={i} className="flex min-w-0 flex-col items-center gap-1">
            <span
              className={`num flex h-[30px] w-full items-center justify-center rounded-[7px] text-[11px] font-extrabold ${done || now ? '' : 'bg-white/[0.06] text-neutral-500'}`}
              style={done ? { backgroundColor: color, color: 'rgb(var(--c-brand-bg))' } : now ? { border: `2px solid ${color}`, color } : undefined}
            >
              {done ? <Check size={13} strokeWidth={3} aria-hidden="true" /> : i + 1}
            </span>
            {hasTags && <span className={`w-full truncate text-center text-[9.5px] ${now ? 'font-bold text-white' : 'text-neutral-500'}`}>{tag || ' '}</span>}
          </div>
        );
      })}
    </div>
  );
}

/** La rampa en escalones: una fila por parte, cada escalón una semana con la altura de su carga; el de esta semana con aro. */
export function RampStepsView({ view }: { view: RampView }) {
  return (
    <div data-testid="ramp-steps" className="mt-4 flex flex-col gap-3">
      {view.parts.map((p) => {
        const full = p.weekNow >= p.weeks;
        return (
          <div key={p.key} className="flex items-end gap-2.5">
            <span className="w-12 shrink-0 pb-px text-xs font-bold text-neutral-200">{p.label}</span>
            <div className="flex h-9 flex-1 items-end gap-[5px]">
              {Array.from({ length: p.weeks }, (_, i) => {
                const past = i < p.weekNow;
                const now = i === p.weekNow;
                return (
                  <span
                    key={i}
                    className={`flex-1 rounded-[4px] ${now ? 'outline outline-2 outline-offset-2 outline-white' : ''} ${past || now ? '' : 'bg-white/[0.08]'}`}
                    style={{ height: `${Math.round(35 + 65 * ((i + 1) / p.weeks))}%`, ...(past ? { backgroundColor: RAMP_COLOR, opacity: 0.55 } : now ? { backgroundColor: RAMP_COLOR } : {}) }}
                  />
                );
              })}
            </div>
            <span className="w-14 shrink-0 pb-px text-right text-[11px] text-neutral-400">
              {full ? (
                'completa'
              ) : (
                <>
                  <b className="text-white">{p.weekNow + 1}</b> de {p.weeks}
                </>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Tira con todos los bloques que siguen abiertos, uno tras otro, y una raya en hoy. Solo tiene sentido con dos o más. */
export function BlocksStrip({ macros, todayIso, monthText }: { macros: Macrocycle[]; todayIso: string; monthText: (iso: string) => string }) {
  const open = macros.filter((m) => m.endDate >= todayIso).sort((a, b) => a.startDate.localeCompare(b.startDate));
  if (open.length < 2) return null;
  const from = open[0].startDate < todayIso ? open[0].startDate : todayIso;
  const to = open.reduce((max, m) => (m.endDate > max ? m.endDate : max), open[0].endDate);
  const day = (iso: string) => new Date(`${iso}T00:00:00`).getTime();
  const span = Math.max(1, day(to) - day(from));
  const pct = (iso: string) => ((day(iso) - day(from)) / span) * 100;
  return (
    <div data-testid="blocks-strip" className="rounded-2xl bg-white/[0.03] px-3.5 pb-3.5 pt-3">
      <div className="mb-2 flex justify-between text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
        <span>Tus bloques</span>
        <span className="normal-case tracking-normal">
          {monthText(from)} → {monthText(to)}
        </span>
      </div>
      <div className="relative h-[26px]">
        {open.map((m) => {
          const current = m.startDate <= todayIso;
          const color = current ? MACRO_COLOR : '#38bdf8';
          return (
            <span
              key={m.id}
              className="absolute top-0 flex h-[26px] items-center overflow-hidden whitespace-nowrap rounded-lg border-l-[3px] px-2 text-[10.5px] font-bold text-white"
              style={{ left: `${pct(m.startDate)}%`, width: `calc(${pct(m.endDate) - pct(m.startDate)}% - 3px)`, backgroundColor: `${color}30`, borderColor: color }}
            >
              {m.label}
            </span>
          );
        })}
        <span className="absolute -top-1.5 h-[38px] w-[2px] bg-bad" style={{ left: `${pct(todayIso)}%` }} aria-label="hoy" />
      </div>
    </div>
  );
}
