import type { Block } from '../../data/movements/types';
import type { DailySession } from '../../data/athlete/types';
import { BLOCK_META } from '../shell/blockMeta';
import { blockOrderOf } from './DaySessionBlocks';

/**
 * «Tu sesión»: la tira de bloques del día, cada uno con el ancho de sus minutos (lo hecho con color pleno, lo pendiente apagado), y el
 * esfuerzo previsto sobre una barra con la franja de tu objetivo de hoy. Solo informa: lo que hace cada bloque está en su tarjeta.
 */
const SHORT: Partial<Record<Block, string>> = { warmup: 'Calent.', cooldown: 'Calma', accessory: 'Acces.' };
const SCALE_MAX = 100;

export function SessionSummaryCard({
  session,
  minutes,
  done,
  planned,
  target,
}: {
  session: DailySession;
  minutes: Partial<Record<Block, number>>;
  done: Partial<Record<Block, boolean>>;
  planned: number | null;
  target: { low: number; high: number } | null;
}) {
  const blocks = blockOrderOf(session).filter((b) => minutes[b]);
  if (blocks.length === 0) return null;
  const total = blocks.reduce((sum, b) => sum + (minutes[b] ?? 0), 0);
  const doneCount = blocks.filter((b) => done[b]).length;
  const pct = (v: number) => `${Math.min(100, Math.max(0, (v / SCALE_MAX) * 100))}%`;
  const inside = planned !== null && target ? planned >= target.low && planned <= target.high : null;

  return (
    <section data-testid="session-summary" className="rounded-2xl bg-white/[0.045] px-4 pb-4 pt-3.5">
      <div className="flex items-baseline justify-between">
        <span className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-neutral-500">Tu sesión</span>
        <span className="text-[11px] text-neutral-400">
          {doneCount} de {blocks.length} {blocks.length === 1 ? 'hecho' : 'hechos'}
        </span>
      </div>
      <div className="mt-3 flex h-3 gap-[3px]">
        {blocks.map((b) => (
          <span
            key={b}
            className="h-full rounded-[4px]"
            style={{ width: `${((minutes[b] ?? 0) / total) * 100}%`, backgroundColor: BLOCK_META[b].color, opacity: done[b] ? 1 : 0.4 }}
          />
        ))}
      </div>
      <div className="mt-1.5 flex gap-[3px] text-[9.5px] leading-tight text-neutral-400">
        {blocks.map((b) => {
          const w = ((minutes[b] ?? 0) / total) * 100;
          const name = SHORT[b] ?? BLOCK_META[b].label;
          return (
            <span key={b} className="min-w-0 truncate" style={{ width: `${w}%` }}>
              {w >= 16 ? `${name} ${minutes[b]}'` : w >= 9 ? name : ''}
            </span>
          );
        })}
      </div>

      {planned !== null && (
        <>
          <div className="relative mt-6 h-2 rounded-full bg-white/[0.07]" data-testid="session-effort">
            {target && <span className="absolute top-0 h-2 rounded-full bg-good/30" style={{ left: pct(target.low), width: `calc(${pct(target.high)} - ${pct(target.low)})` }} />}
            <span className="absolute -top-[19px] -translate-x-1/2 text-[11px] font-extrabold text-white" style={{ left: pct(planned) }}>
              ~{Math.round(planned)}
            </span>
            <span className="absolute -top-1 h-4 w-4 -translate-x-1/2 rounded-full border-[3px] border-brand-bg bg-white" style={{ left: pct(planned) }} />
          </div>
          <div className="mt-1.5 flex justify-between text-[10px]">
            <span className="text-neutral-500">
              Esfuerzo previsto
              {target && planned > target.high && <span className="font-semibold text-warn"> · se pasa {Math.round(planned - target.high)}</span>}
            </span>
            {target && (
              <span className={inside ? 'text-good' : 'text-neutral-400'}>
                tu objetivo {Math.round(target.low)}–{Math.round(target.high)}
              </span>
            )}
          </div>
        </>
      )}
    </section>
  );
}
