import { useState } from 'react';
import { ChevronDown, HeartPulse } from 'lucide-react';
import type { WodHeartRecord } from '../../data/athlete/types';
import { recoveryBand, type RecoveryBand } from '../../engine/heartRecovery';
import { RECOVERY_NOW_LABEL, type RecoveryNow } from '../../engine/recoveryNow';
import { barsAverage, pulseDrawing, recoveryBars, recoveryHeadline, type RecoveryBar } from '../../engine/recoveryVisual';
import { recordKey } from '../../engine/wodHeart';
import { ZONE_META } from '../shell/HeartZones';
import { PartGuard } from '../shell/PartGuard';
import { MiniCard } from './MiniCard';

const CHIP = { buena: 'bg-good/15 text-good', normal: 'bg-white/10 text-white', baja: 'bg-warn/15 text-warn' } as const;
/** El color de cada bajada, el mismo en las barras y en la cifra grande. */
const FILL: Record<RecoveryBand, string> = { poca: 'bg-warn', normal: 'bg-neutral-500', buena: 'bg-good', 'muy-buena': 'bg-good' };
const INK: Record<RecoveryBand, string> = { poca: 'text-warn', normal: 'text-white', buena: 'text-good', 'muy-buena': 'text-good' };

const W = 300;
const H = 104;
/** Alto de la barra de la mayor bajada que cabe, y de cuántas pulsaciones es. */
const BAR_PX = 48;
const BAR_TOP = 40;

const fill = (drop: number | null) => (drop === null ? 'bg-white/10' : FILL[recoveryBand(drop)]);
const barHeight = (drop: number | null, px: number) => (drop === null ? 3 : Math.max(3, Math.round((Math.min(BAR_TOP, Math.max(0, drop)) / BAR_TOP) * px)));
const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '');
const minus = (drop: number) => (drop >= 0 ? `−${drop}` : `+${-drop}`);

/** La línea de pulso de un WOD: mientras corría, por zonas; después de parar, la bajada en discontinua. */
function PulseLine({ record }: { record: WodHeartRecord }) {
  const d = pulseDrawing(record, W, H);
  if (!d) return <p className="py-3 text-center text-xs text-neutral-500">De este WOD no quedó la línea de pulso.</p>;
  const points = (list: { x: number; y: number }[]) => list.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label={d.during.length ? 'Tu pulso durante el WOD y después' : 'Tu pulso después de parar'} data-testid="recovery-line">
        {d.split !== null && <line x1={d.split} x2={d.split} y1={4} y2={H - 4} stroke="#a3a3a3" strokeOpacity={0.35} />}
        {d.during.map((l, i) => (
          <line key={i} x1={l.from.x} y1={l.from.y} x2={l.to.x} y2={l.to.y} stroke={ZONE_META[l.zone].color} strokeWidth="3" strokeLinecap="round" />
        ))}
        {d.after.map((segment, i) => (
          <polyline key={i} points={points(segment)} fill="none" stroke="#a3a3a3" strokeWidth="2" strokeDasharray="4 3" />
        ))}
        {d.minute && <circle cx={d.minute.x} cy={d.minute.y} r="4" className="fill-good" />}
      </svg>
      <div className="flex text-[11px] text-neutral-500">
        {d.during.length > 0 && <span style={{ width: d.split === null ? '100%' : `${(d.split / W) * 100}%` }}>WOD</span>}
        {d.after.length > 0 && <span className={d.split === null ? '' : 'pl-1'}>después de parar</span>}
      </div>
    </div>
  );
}

function Tile({ value, label, warn = false }: { value: string; label: string; warn?: boolean }) {
  return (
    <div className="rounded-lg bg-white/5 px-1 py-2 text-center">
      <b className={`num block text-lg font-bold leading-tight ${warn ? 'text-warn' : value === '—' ? 'text-neutral-500' : 'text-white'}`}>{value}</b>
      <span className="block text-[11px] leading-snug text-neutral-500">{label}</span>
    </div>
  );
}

function Bars({ bars, selected, onSelect }: { bars: RecoveryBar[]; selected: string; onSelect: (key: string) => void }) {
  const average = barsAverage(bars);
  return (
    <div>
      <p className="mb-1 text-[11px] text-neutral-500">Tus últimos WOD{average !== null ? ` · línea: tu media (−${average})` : ''}</p>
      <div className="relative flex items-end gap-1">
        {bars.map(({ record, drop }) => {
          const key = recordKey(record);
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelect(key)}
              aria-pressed={key === selected}
              aria-label={`${record.label ?? 'WOD'}, ${day(record.date)}: ${drop === null ? 'bajada sin medir' : `baja ${drop}`}`}
              className={`flex min-w-0 flex-1 flex-col items-center justify-end gap-1 rounded-lg pt-1 transition-colors ${key === selected ? 'bg-white/10' : 'hover:bg-white/5'}`}
              data-testid="recovery-bar"
            >
              <span className="num text-[11px] leading-none text-neutral-300">{drop === null ? '—' : drop}</span>
              {/* Las cifras van por encima del alto máximo: la línea de la media no las pisa. */}
              <span className="flex h-12 w-full items-end justify-center">
                <span className={`w-3/5 max-w-7 rounded-[3px] ${fill(drop)}`} style={{ height: barHeight(drop, BAR_PX) }} />
              </span>
              <span className="h-4 whitespace-nowrap text-[11px] leading-4 text-neutral-500">{Number(record.date.slice(8))}</span>
            </button>
          );
        })}
        {average !== null && <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 border-t border-dashed border-white/30" style={{ bottom: barHeight(average, BAR_PX) + 20 }} />}
      </div>
    </div>
  );
}

/**
 * Cómo vas de recuperación hoy, en una minitarjeta. Cerrada: lo más importante del día en una frase, la nota (Buena / Normal / Baja) y una
 * barrita por cada uno de tus últimos WODs.
 * Abierta: el pulso del WOD elegido dibujado, tu reposo, HRV y máximo, y las barras para ver otro. Solo informa: no cambia la sesión.
 */
export function RecoveryMini({ recovery, log, todayIso, onOpenScanner }: { recovery: RecoveryNow; log: WodHeartRecord[] | undefined; todayIso: string; onOpenScanner: () => void }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const bars = recoveryBars(log, todayIso);
  const shown = bars.find((b) => recordKey(b.record) === picked) ?? bars[bars.length - 1];
  // Lo que no tiene su propio cuadro y va en contra: las bajadas flojas y las piernas de ayer.
  const warnings = recovery.rows.filter((r) => r.tone === 'warn' && (r.label === 'Piernas' || r.label === 'Últimas bajadas'));
  const delta = recovery.hr?.delta;
  const headline = recoveryHeadline(recovery, bars, todayIso);
  return (
    <PartGuard name="la recuperación" fallback={null}>
      <MiniCard
        icon={HeartPulse}
        tone="coach"
        title="Recuperación"
        subtitle={headline ? <span className={headline.warn ? 'text-warn' : ''} data-testid="recovery-headline">{headline.text}</span> : undefined}
        testId="recovery-card"
        onOpen={() => setOpen((v) => !v)}
        expanded={open}
        chip={
          <>
            {bars.length > 0 && (
              <span className="flex h-6 items-end gap-0.5" aria-hidden="true" data-testid="recovery-mini-bars">
                {bars.map(({ record, drop }) => (
                  <span key={recordKey(record)} className={`w-1 rounded-sm ${fill(drop)}`} style={{ height: barHeight(drop, 24) }} />
                ))}
              </span>
            )}
            <span className={`inline-flex h-7 items-center rounded-md px-2 text-xs font-semibold ${CHIP[recovery.band]}`} data-testid="recovery-band">
              {RECOVERY_NOW_LABEL[recovery.band]}
            </span>
          </>
        }
        trailing={<ChevronDown size={15} strokeWidth={2.25} className={`text-neutral-500 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />}
      >
        {open ? (
          <div className="flex flex-col gap-3">
            {shown && (
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-sm font-semibold leading-snug text-white">{shown.record.label ?? 'WOD'}</p>
                    <p className="text-[11px] text-neutral-500">
                      {day(shown.record.date)} · {Math.round(shown.record.durationSec / 60)} min
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <b className={`num block text-3xl font-bold leading-none ${shown.drop === null ? 'text-neutral-500' : INK[recoveryBand(shown.drop)]}`}>{shown.drop === null ? '—' : minus(shown.drop)}</b>
                    <span className="text-[11px] text-neutral-500">{shown.drop === null ? 'bajada sin medir' : 'ppm en 1 min'}</span>
                  </div>
                </div>
                <div className="mt-2">
                  <PulseLine record={shown.record} />
                </div>
              </div>
            )}
            <div className="grid grid-cols-3 gap-1.5">
              <Tile value={recovery.hr ? String(recovery.hr.bpm) : '—'} label={recovery.hr && delta ? `Reposo ${delta > 0 ? '+' : '−'}${Math.abs(delta)}` : 'Reposo'} warn={recovery.hr?.warn} />
              <Tile value={recovery.hrv ? String(recovery.hrv.ms) : '—'} label={recovery.hrv?.warn ? 'HRV bajo' : 'HRV'} warn={recovery.hrv?.warn} />
              <Tile value={shown ? String(shown.record.max) : '—'} label="Máximo WOD" />
            </div>
            {warnings.length > 0 && (
              <ul className="flex flex-col gap-0.5 text-[12px] leading-snug text-warn">
                {warnings.map((w) => (
                  <li key={w.label}>
                    {w.label}: {w.value}
                  </li>
                ))}
              </ul>
            )}
            {bars.length > 0 && <Bars bars={bars} selected={recordKey(shown.record)} onSelect={setPicked} />}
            <button type="button" onClick={onOpenScanner} className="min-h-9 text-center text-[13px] font-medium text-neutral-300 transition-colors hover:text-white" data-testid="recovery-scanner">
              Abrir el Escáner · Recuperación
            </button>
          </div>
        ) : undefined}
      </MiniCard>
    </PartGuard>
  );
}
