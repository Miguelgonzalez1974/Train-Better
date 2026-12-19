import type { ScanPeriod, RxMove, RxReport, RxWeight } from '../../engine/wodScan';
import { Fold } from '../shell/Fold';
import { Square } from './shared';

const BEFORE: Record<ScanPeriod, string> = { '4s': 'las 4 semanas anteriores', '3m': 'los 3 meses anteriores', '1a': 'el año anterior' };

/** Colores propios, fuera del verde-ámbar-rojo: aquí no se juzga, se dice cómo lo hiciste. */
const PART = { rx: 'bg-white', weight: 'bg-info', movement: 'bg-purple-400', both: 'bg-indigo-500', unknown: 'bg-neutral-600' } as const;


const kg = (n: number) => n.toLocaleString('es', { maximumFractionDigits: 1 });

function Delta({ delta, period }: { delta: number; period: ScanPeriod }) {
  if (delta === 0) return <p className="mt-1 text-[11px] text-neutral-400">Igual que en {BEFORE[period]}.</p>;
  return (
    <p className="mt-1 text-[11px] text-neutral-400">
      <b className={delta > 0 ? 'text-good' : 'text-warn'}>
        {delta > 0 ? '▲' : '▼'} {Math.abs(delta)} {Math.abs(delta) === 1 ? 'punto' : 'puntos'}
      </b>{' '}
      frente a {BEFORE[period]}
    </p>
  );
}

function Weight({ w }: { w: RxWeight }) {
  // Si la última vez que salió no lo escalaste, ya no se dice que te faltan kilos: eso era antes.
  const gap = !w.lastAsWritten && w.usedKg !== null && w.rxKg !== null ? Math.max(0, w.rxKg - w.usedKg) : null;
  return (
    <li className="py-2" data-testid={`rx-weight-${w.id}`}>
      <p className="flex items-baseline justify-between gap-2">
        <span className="min-w-0 truncate text-[13px] font-semibold text-white">{w.name}</span>
        <span className="shrink-0 text-[11px] text-neutral-500">
          escalado {w.times} {w.times === 1 ? 'vez' : 'veces'}
        </span>
      </p>
      {gap !== null && (
        <div className="mt-1.5 h-[7px] overflow-hidden rounded-full bg-white/10" aria-hidden="true">
          <span className={`block h-full ${PART.weight}`} style={{ width: `${Math.min(100, (100 * w.usedKg!) / w.rxKg!)}%` }} />
        </div>
      )}
      <p className="mt-1 flex items-baseline justify-between gap-2 text-[11px] text-neutral-400">
        <span>
          {gap !== null ? (
            <>
              Usas {kg(w.usedKg!)} de {kg(w.rxKg!)} kg · <b className="text-white">te faltan {kg(gap)} kg</b>
            </>
          ) : w.usedKg !== null ? (
            `${w.lastAsWritten ? 'Escalado con' : 'La última vez, con'} ${kg(w.usedKg)}${w.lastAsWritten && w.rxKg !== null ? ` de ${kg(w.rxKg)}` : ''} kg`
          ) : (
            'Sin kilos anotados'
          )}
        </span>
        {w.lastAsWritten ? (
          <b className="shrink-0 text-good">la última, sin escalar</b>
        ) : gap !== null && w.gapBefore !== null ? (
          <b className={`shrink-0 ${w.gapBefore > gap ? 'text-good' : 'text-warn'}`}>{w.gapBefore === gap ? 'igual' : `antes ${kg(w.gapBefore)}`}</b>
        ) : null}
      </p>
    </li>
  );
}

function Move({ m }: { m: RxMove }) {
  return (
    <li className="py-2" data-testid={`rx-move-${m.id}`}>
      <p className="flex items-baseline justify-between gap-2">
        <span className="min-w-0 truncate text-[13px] font-semibold text-white">{m.name}</span>
        <span className="shrink-0 text-[11px] text-neutral-500">
          Rx {m.asWritten} de {m.appearances === 1 ? '1 vez' : `las ${m.appearances} veces`}
        </span>
      </p>
      <div className="mt-1.5 flex gap-1" role="img" aria-label={`Las últimas veces: ${m.recent.map((ok) => (ok ? 'en Rx' : 'cambiado')).join(', ')}`}>
        {m.recent.map((ok, i) => (
          <span key={i} className={`h-[9px] w-5 rounded-[3px] ${ok ? PART.rx : PART.movement}`} />
        ))}
      </div>
      {m.substitute && <p className="mt-1 text-[11px] text-neutral-400">Sueles cambiarlo por {m.substitute}</p>}
    </li>
  );
}

/** Cuántos WODs haces en Rx y, cuando no, cómo lo cambias. Con `onMore`, una sola línea con el paso al detalle. */
export function RxSummary({ rx, period, onMore }: { rx: RxReport; period: ScanPeriod; onMore?: () => void }) {
  if (onMore) {
    return (
      <button type="button" onClick={onMore} className="flex w-full items-center gap-2.5 rounded-2xl bg-white/[0.04] px-3.5 py-3 text-left" data-testid="scan-rx">
        <span className="num text-[26px] font-extrabold leading-none text-white">{rx.pct} %</span>
        <span className="text-[13px] font-semibold text-white">en Rx</span>
        {rx.delta !== null && rx.delta !== 0 && (
          <b className={`text-[11px] ${rx.delta > 0 ? 'text-good' : 'text-warn'}`}>
            {rx.delta > 0 ? '▲' : '▼'} {Math.abs(rx.delta)} {Math.abs(rx.delta) === 1 ? 'punto' : 'puntos'}
          </b>
        )}
        <span className="flex-1 text-right text-[11px] text-neutral-400">Ver detalle ›</span>
      </button>
    );
  }
  const parts = [
    { id: 'rx', label: 'Rx', n: rx.rx },
    { id: 'weight', label: 'Peso', n: rx.split.weight },
    { id: 'movement', label: 'Gimnasia', n: rx.split.movement },
    { id: 'both', label: 'Las dos', n: rx.split.both },
    { id: 'unknown', label: 'Sin detalle', n: rx.split.unknown },
  ].filter((p) => p.n > 0) as { id: keyof typeof PART; label: string; n: number }[];
  const unknown = rx.split.unknown;
  return (
    <section className="rounded-2xl bg-white/[0.04] p-3" aria-label="Rx" data-testid="scan-rx">
      <p className="flex items-baseline justify-between gap-2">
        <span className="flex items-baseline gap-2">
          <span className="num text-[34px] font-extrabold leading-none text-white">{rx.pct} %</span>
          <span className="text-[13px] font-semibold text-white">en Rx</span>
        </span>
        <span className="text-[11px] text-neutral-500">
          {rx.rx} de {rx.total} WOD
        </span>
      </p>
      {rx.delta !== null && <Delta delta={rx.delta} period={period} />}
      <div className="mt-2.5 flex h-[22px] gap-0.5 overflow-hidden rounded-[7px]" aria-hidden="true">
        {parts.map((p) => (
          <span key={p.id} className={`min-w-[3px] ${PART[p.id]}`} style={{ flexGrow: p.n, flexBasis: 0 }} />
        ))}
      </div>
      {rx.rx === rx.total ? (
        <p className="mt-2 text-[11px] text-neutral-400">No has escalado nada en este periodo.</p>
      ) : (
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
          {parts.map((p) => (
            <span key={p.id} className="inline-flex items-center gap-1.5 whitespace-nowrap text-[11px] text-neutral-300">
              <Square className={PART[p.id]} />
              {p.label}
              <b className="num font-bold text-white">{Math.round((100 * p.n) / rx.total)} %</b>
            </span>
          ))}
        </div>
      )}
      {unknown > 0 && (
        <p className="mt-2.5 text-[11px] leading-snug text-neutral-400" data-testid="scan-rx-unknown">
          {unknown === 1 ? '1 WOD escalado' : `${unknown} WOD escalados`} sin decir qué: marca «El peso» o «Un movimiento» al anotar y {unknown === 1 ? 'saldrá' : 'saldrán'} aquí.
        </p>
      )}
      {rx.unfinished.n > 0 && (
        <p className="mt-3 flex items-baseline justify-between gap-2 border-t border-white/10 pt-2.5">
          <span className="text-[13px] font-semibold text-white">Sin terminar</span>
          <span className="text-[11px] text-neutral-400">
            {rx.unfinished.n} de {rx.unfinished.of} WOD por tiempo
          </span>
        </p>
      )}
    </section>
  );
}

/** Lo que cambias cuando no haces Rx: los kilos que te faltan y los movimientos que sustituyes, cada uno plegado. */
export function RxDetails({ rx }: { rx: RxReport }) {
  if (rx.weights.length === 0 && rx.moves.length === 0) return null;
  return (
    <div className="flex flex-col gap-3" data-testid="scan-rx-details">
      {rx.weights.length > 0 && (
        <Fold title="Peso que te falta para Rx">
          <ul className="divide-y divide-white/[0.06]">
            {rx.weights.map((w) => (
              <Weight key={w.id} w={w} />
            ))}
          </ul>
        </Fold>
      )}
      {rx.moves.length > 0 && (
        <Fold title="Gimnasia que cambias">
          <ul className="divide-y divide-white/[0.06]">
            {rx.moves.map((m) => (
              <Move key={m.id} m={m} />
            ))}
          </ul>
        </Fold>
      )}
    </div>
  );
}
