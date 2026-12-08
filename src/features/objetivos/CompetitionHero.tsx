import { Trophy } from 'lucide-react';
import type { CompetitionRunup } from '../../engine/competitionRunup';

const LONG = new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long' });
const SHORT = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long' });

const dateOf = (iso: string) => new Date(`${iso}T12:00:00`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * La tarjeta grande de Objetivos: tu próxima competición, los días que faltan, el camino en tramos (preparación, construcción, pico y taper) con
 * una marca donde estás hoy, y qué toca ahora. Tocar la fecha abre la edición del objetivo (para cambiarla cuando se sepa la oficial).
 */
export function CompetitionHero({ runup, onEdit }: { runup: CompetitionRunup; onEdit: () => void }) {
  const multi = runup.eventEnd > runup.eventStart;
  const when = multi ? `Del ${SHORT.format(dateOf(runup.eventStart))} al ${SHORT.format(dateOf(runup.eventEnd))}` : cap(LONG.format(dateOf(runup.eventStart)).replace(',', ''));
  return (
    <section
      className="rounded-[18px] border border-brand-gold/25 p-4"
      style={{ background: 'linear-gradient(160deg, rgb(var(--c-brand-gold) / 0.14) 0%, rgb(var(--c-white) / 0.03) 60%)' }}
      aria-label="Tu competición"
      data-testid="competition-hero"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-brand-gold">
            <Trophy size={13} strokeWidth={2.5} aria-hidden="true" />
            Tu competición
          </p>
          <button type="button" onClick={onEdit} className="mt-1.5 block text-left">
            <span className="block text-[17px] font-bold leading-tight text-white">{when}</span>
            <span className="mt-0.5 block text-xs text-neutral-400 underline decoration-dotted underline-offset-2">
              {runup.provisional ? 'Fecha provisional · toca para cambiarla' : 'Toca para cambiarla'}
            </span>
          </button>
        </div>
        <div className="shrink-0 text-right">
          <p className="num text-[44px] font-extrabold leading-none tracking-tight text-brand-gold">{runup.daysTo}</p>
          <p className="mt-0.5 text-xs text-neutral-400">{runup.daysTo === 1 ? 'día' : 'días'}</p>
        </div>
      </div>

      <div className="relative mt-4" aria-hidden="true">
        <div className="flex gap-[3px]">
          {runup.segments.map((s) => {
            const past = !s.current && runup.segments.findIndex((x) => x.current) > runup.segments.indexOf(s);
            return (
              <div
                key={s.key}
                className="h-2 rounded-full"
                style={{
                  width: `${s.widthPct}%`,
                  background: s.current ? 'rgb(var(--c-brand-gold))' : past ? 'rgb(var(--c-brand-gold) / 0.45)' : 'rgb(var(--c-white) / 0.12)',
                }}
              />
            );
          })}
        </div>
        <span className="absolute -top-1.5 h-5 w-[3px] -translate-x-1/2 rounded-full" style={{ left: `${runup.todayPct}%`, background: 'rgb(var(--c-white))', boxShadow: '0 0 0 2px rgb(var(--c-brand-bg))' }} />
      </div>
      <div className="mt-1.5 flex gap-[3px] text-[10.5px]">
        {runup.segments.map((s) => (
          // El tramo de hoy lleva su nombre entero (puede salirse un poco de su ancho); los demás, el corto si no cabe el largo.
          <span key={s.key} className={`whitespace-nowrap ${s.current ? 'font-bold text-brand-gold' : 'truncate text-neutral-500'}`} style={{ width: `${s.widthPct}%` }}>
            {s.current || s.widthPct >= 24 ? s.label : s.short}
          </span>
        ))}
      </div>
      <p className="mt-3 text-[13px] leading-snug text-neutral-300" data-testid="competition-line">
        {runup.line}
      </p>
    </section>
  );
}
