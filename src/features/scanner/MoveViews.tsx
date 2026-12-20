import { Activity, Bike, ChevronRight, Dumbbell, type LucideIcon } from 'lucide-react';
import type { MoveBar, MoveVerdict } from '../../engine/moveScan';
import type { WodDomain } from '../../engine/wodDomains';

export const VERDICT: Record<MoveVerdict, { text: string; fill: string; ink: string; pill: string; border: string }> = {
  frena: { text: 'Te frena', fill: 'bg-bad', ink: 'text-bad', pill: 'bg-bad/15 text-bad', border: 'border-bad' },
  vigilar: { text: 'A vigilar', fill: 'bg-warn', ink: 'text-warn', pill: 'bg-warn/15 text-warn', border: 'border-warn' },
  bien: { text: 'Va bien', fill: 'bg-good', ink: 'text-good', pill: 'bg-good/15 text-good', border: 'border-good' },
  faltan: { text: 'Faltan datos', fill: 'bg-neutral-600', ink: 'text-neutral-400', pill: 'border border-dashed border-white/25 text-neutral-400', border: 'border-neutral-600' },
};

export function Pill({ verdict }: { verdict: MoveVerdict }) {
  return (
    <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ${VERDICT[verdict].pill}`} data-testid="move-verdict" data-verdict={verdict}>
      {VERDICT[verdict].text}
    </span>
  );
}

const kg = (n: number) => n.toLocaleString('es', { maximumFractionDigits: 1 });

/** Las últimas veces de un movimiento: verde si salió como estaba escrito, ámbar si lo escalaste o lo cambiaste. */
function Marks({ marks }: { marks: boolean[] }) {
  if (marks.length === 0) return null;
  return (
    <span className="flex gap-[3px]" role="img" aria-label={`Las últimas veces: ${marks.map((ok) => (ok ? 'como escrito' : 'escalado')).join(', ')}`}>
      {marks.map((ok, i) => (
        <span key={i} className={`h-2 w-[15px] rounded-[2px] ${ok ? 'bg-good' : 'bg-warn'}`} />
      ))}
    </span>
  );
}

export const DOMAIN_VIEW: Record<WodDomain, { tab: string; Icon: LucideIcon }> = {
  gymnastics: { tab: 'Gimnasia', Icon: Activity },
  weighted: { tab: 'Con peso', Icon: Dumbbell },
  monostructural: { tab: 'Cardio', Icon: Bike },
};

const OTHERS = (bar: MoveBar) =>
  bar.others && (
    <p className="flex items-baseline justify-between text-xs text-neutral-500" data-testid="scan-move-others">
      <span>Otros {bar.others.count} {bar.others.count === 1 ? 'movimiento' : 'movimientos'}</span>
      <b className="num font-bold text-neutral-300">{bar.others.share} %</b>
    </p>
  );

/** Resumen: cada grupo de movimientos en una barra (el ancho es cuánto sale y el color si te frena); al tocarla, su pestaña. */
export function Overview({ bars, total, onGo }: { bars: MoveBar[]; total: number; onGo: (domain: WodDomain) => void }) {
  return (
    <section className="rounded-2xl bg-white/[0.04] px-3 py-3" aria-label="Tus movimientos de un vistazo" data-testid="scan-move-overview">
      <p className="text-[13px] font-bold text-white">
        Tus movimientos de un vistazo <span className="text-[11px] font-normal text-neutral-500">· {total} {total === 1 ? 'movimiento' : 'movimientos'}</span>
      </p>
      <div className="mt-2.5 flex flex-col gap-3">
        {bars.map((bar) => {
          const { Icon } = DOMAIN_VIEW[bar.domain];
          const count = bar.items.length + (bar.others?.count ?? 0);
          return (
            <button key={bar.domain} type="button" onClick={() => onGo(bar.domain)} className="block w-full text-left" data-testid={`scan-move-bar-${bar.domain}`}>
              <span className="mb-1.5 flex items-center gap-2">
                <Icon size={16} className="shrink-0 text-neutral-400" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-[13px] text-white">{bar.label}</span>
                <span className="shrink-0 text-[11px] text-neutral-400">
                  {count} mov.
                </span>
                <ChevronRight size={14} className="shrink-0 text-neutral-500" aria-hidden="true" />
              </span>
              <span className="flex h-3 gap-px overflow-hidden rounded-md bg-white/[0.06]" aria-hidden="true">
                {bar.items.map((r) => (
                  <span key={r.id} className={`min-w-[3px] ${VERDICT[r.verdict].fill}`} style={{ flexGrow: r.times, flexBasis: 0 }} />
                ))}
                {bar.others && <span className="min-w-[3px] bg-white/10" style={{ flexGrow: bar.others.times, flexBasis: 0 }} />}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** Gimnasia: una ficha por movimiento, con sus últimas veces y por qué. */
function Tiles({ bar, onOpen }: { bar: MoveBar; onOpen: (id: string) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {bar.items.map((r) => (
        <button key={r.id} type="button" onClick={() => onOpen(r.id)} className={`flex min-w-0 flex-col items-start gap-1 rounded-xl border-t-[3px] bg-white/[0.05] p-2.5 text-left active:scale-[0.98] ${VERDICT[r.verdict].border}`} data-testid={`scan-move-item-${r.id}`} data-verdict={r.verdict}>
          <span className="flex w-full items-start justify-between gap-1.5">
            <span className="min-w-0 text-[13px] font-semibold leading-tight text-white">{r.name}</span>
          </span>
          <span className="text-[11px] text-neutral-400">
            {r.times} {r.times === 1 ? 'vez' : 'veces'} · <b className="num font-bold text-neutral-200">{r.share} %</b>
          </span>
          <Marks marks={r.marks} />
          <span className={`text-[11px] leading-snug ${r.verdict === 'faltan' ? 'text-neutral-500' : VERDICT[r.verdict].ink}`}>{VERDICT[r.verdict].text}: {r.reason}</span>
        </button>
      ))}
    </div>
  );
}

/** Con peso y cardio: una fila por movimiento con su barra; en el peso, también los kilos que usas frente a los del Rx. */
function Lines({ bar, onOpen }: { bar: MoveBar; onOpen: (id: string) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      {bar.items.map((r) => (
        <button key={r.id} type="button" onClick={() => onOpen(r.id)} className="block w-full rounded-xl bg-white/[0.05] p-2.5 text-left active:scale-[0.99]" data-testid={`scan-move-item-${r.id}`} data-verdict={r.verdict}>
          <span className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-white">{r.name}</span>
            <Pill verdict={r.verdict} />
          </span>
          <span className="mt-1.5 flex items-center gap-2" aria-hidden="true">
            <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
              <span className={`block h-full rounded-full ${VERDICT[r.verdict].fill}`} style={{ width: `${Math.max(r.share, 3)}%` }} />
            </span>
            <span className="num w-[5.5rem] shrink-0 text-right text-[11px] text-neutral-400">
              {r.share} % · {r.times} {r.times === 1 ? 'vez' : 'veces'}
            </span>
          </span>
          {r.load && r.load.rxKg && (
            <span className="mt-1.5 flex items-center gap-2">
              <span className="h-[7px] min-w-0 flex-1 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                <span className="block h-full rounded-full bg-warn" style={{ width: `${Math.min(100, (100 * r.load.usedKg) / r.load.rxKg)}%` }} />
              </span>
              <span className="num shrink-0 text-[11px] text-neutral-300">
                {kg(r.load.usedKg)} de {kg(r.load.rxKg)} kg
              </span>
            </span>
          )}
          <span className="mt-1.5 flex items-center gap-2">
            <Marks marks={r.marks} />
            <span className="min-w-0 flex-1 truncate text-right text-[11px] text-neutral-400">{r.reason}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

/** Una pestaña de grupo: gimnasia en fichas, con peso y cardio en filas. */
export function DomainView({ bar, onOpen }: { bar: MoveBar | undefined; onOpen: (id: string) => void }) {
  if (!bar) {
    return (
      <p className="rounded-2xl bg-white/[0.04] p-4 text-[13px] leading-relaxed text-neutral-400" data-testid="scan-move-domain-empty">
        No ha salido ningún movimiento de este grupo en el periodo.
      </p>
    );
  }
  return (
    <section className="flex flex-col gap-2" aria-label={bar.label} data-testid={`scan-move-domain-${bar.domain}`}>
      {bar.domain === 'gymnastics' ? <Tiles bar={bar} onOpen={onOpen} /> : <Lines bar={bar} onOpen={onOpen} />}
      <div className="px-1">{OTHERS(bar)}</div>
      <p className="flex flex-wrap gap-x-3 gap-y-1 px-1 text-[11px] text-neutral-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-[15px] rounded-[2px] bg-good" aria-hidden="true" />
          Como escrito
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-[15px] rounded-[2px] bg-warn" aria-hidden="true" />
          Escalado o cambiado
        </span>
      </p>
    </section>
  );
}

