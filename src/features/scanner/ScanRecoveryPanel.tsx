import { useMemo, useState, type ReactNode } from 'react';
import { Bed, Dumbbell, Flame, Frown, Moon, Trophy, Zap, type LucideIcon } from 'lucide-react';
import type { AthleteProfile, SessionHistoryEntry } from '../../data/athlete/types';
import { CURVE_SEC, RECOVERY_LABEL, type RecoveryBand } from '../../engine/heartRecovery';
import { recoveryTrendLine } from '../../engine/recoveryTrend';
import { HRV_PROVISIONAL_MIN, VS_WORD } from '../../engine/hrv';
import { addDaysIso } from '../../engine/periodization';
import { readinessAt } from '../../engine/readinessAt';
import {
  buildRecoveryScan,
  REC_MIN_DAYS,
  recoveryBody,
  recoveryDays,
  recoveryLearningOf,
  recoveryRest,
  type RecBucket,
  type RecoveryBody,
  type RecoveryLearned,
  type RecoveryRest,
  type RecoveryScan,
  type RecZone,
} from '../../engine/recoveryScan';
import { SCAN_PERIODS, type ScanPeriod } from '../../engine/wodScan';
import { ChipTabs } from '../shell/ChipTabs';
import { recoveryHeader } from '../../engine/scanHeaders';
import { ScanHeaderCard } from './ScanHeader';
import { Choice, Counter, shortDate, Square } from './shared';

const STROKE: Record<RecZone, string> = { alta: 'stroke-good', media: 'stroke-warn', baja: 'stroke-bad' };
const RING_R = 36;
const RING_C = 2 * Math.PI * RING_R;

const ZONE: Record<RecZone, { text: string; fill: string; ink: string; pill: string }> = {
  alta: { text: 'Alta', fill: 'bg-good', ink: 'text-good', pill: 'bg-good/15 text-good' },
  media: { text: 'Normal', fill: 'bg-warn', ink: 'text-warn', pill: 'bg-warn/15 text-warn' },
  baja: { text: 'Baja', fill: 'bg-bad', ink: 'text-bad', pill: 'bg-bad/15 text-bad' },
};

const BAND: Record<RecoveryBand, { fill: string; ink: string }> = {
  poca: { fill: 'bg-bad', ink: 'text-bad' },
  normal: { fill: 'bg-warn', ink: 'text-warn' },
  buena: { fill: 'bg-good', ink: 'text-good' },
  'muy-buena': { fill: 'bg-good', ink: 'text-good' },
};

const es = (n: number) => n.toLocaleString('es', { maximumFractionDigits: 1 });

/** Tu preparación a lo largo del periodo: una columna por día, semana o mes; al tocarla dice cuánto fue. */
function Chart({ buckets }: { buckets: RecBucket[] }) {
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = buckets.find((b) => b.key === picked && b.value !== null);
  return (
    <div className="mt-3">
      <div className="flex h-20 items-end gap-[2px]" data-testid="scan-rec-chart">
        {buckets.map((b) =>
          b.value === null ? (
            <span key={b.key} className="h-[3px] min-w-0 flex-1 rounded-full bg-white/10" aria-hidden="true" />
          ) : (
            <button key={b.key} type="button" onClick={() => setPicked(b.key)} aria-label={`${b.label}: ${b.value}`} className="flex h-full min-w-0 flex-1 items-end">
              <span className={`w-full rounded-t-[3px] ${ZONE[b.zone!].fill} ${chosen && chosen.key !== b.key ? 'opacity-40' : ''}`} style={{ height: `${Math.max(6, b.value)}%` }} />
            </button>
          ),
        )}
      </div>
      <div className="num mt-1 flex justify-between gap-2 text-[11px] text-neutral-500">
        <span>{buckets[0].label.replace('semana del ', '')}</span>
        <span className="min-w-0 truncate text-center text-white" aria-live="polite">
          {chosen ? `${chosen.label}: ${chosen.value}` : ''}
        </span>
        <span>{buckets.length === 12 ? buckets[11].label : 'hoy'}</span>
      </div>
    </div>
  );
}

function IndexCard({ scan, periodLabel }: { scan: RecoveryScan; periodLabel: string }) {
  const index = scan.index;
  const zones = [
    { id: 'alta' as const, n: scan.high },
    { id: 'media' as const, n: scan.mid },
    { id: 'baja' as const, n: scan.low },
  ];
  return (
    <section className="rounded-2xl bg-white/[0.04] p-3.5" aria-label="Índice de recuperación" data-testid="scan-rec-index">
      <div className="flex items-center gap-3.5">
        <svg width="86" height="86" viewBox="0 0 86 86" className="shrink-0" role="img" aria-label={index ? `Índice de recuperación: ${index.value}` : 'Índice de recuperación: sin datos todavía'}>
          <circle cx="43" cy="43" r={RING_R} fill="none" strokeWidth="9" className="stroke-white/10" />
          {index && <circle cx="43" cy="43" r={RING_R} fill="none" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${(RING_C * index.value) / 100} ${RING_C}`} transform="rotate(-90 43 43)" className={STROKE[index.zone]} />}
          <text x="43" y="51" textAnchor="middle" fontSize="24" fontWeight="700" className={`num ${index ? 'fill-white' : 'fill-neutral-500'}`} data-testid="scan-rec-value">
            {index ? index.value : '—'}
          </text>
        </svg>
        <div className="min-w-0 flex-1">
          <p className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-white">Índice de recuperación</span>
            {index && <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${ZONE[index.zone].pill}`}>{ZONE[index.zone].text}</span>}
          </p>
          <p className="mt-1 text-[11px] leading-snug text-neutral-400">
            {!index
              ? `Todavía te estoy leyendo: necesito ${REC_MIN_DAYS} mañanas con check-in en ${periodLabel}.`
              : index.delta === null
                ? `Media de ${index.n} mañanas con check-in. Aún no hay periodo anterior con el que comparar.`
                : index.delta === 0
                  ? `Media de ${index.n} mañanas. Igual que el periodo anterior (${index.previous}).`
                  : `Media de ${index.n} mañanas. ${Math.abs(index.delta)} ${index.delta > 0 ? 'más' : 'menos'} que el periodo anterior (${index.previous}).`}
          </p>
        </div>
      </div>
      <Chart key={scan.buckets[0].key} buckets={scan.buckets} />
      {index && (
        <>
          <div className="mt-3 flex h-[14px] gap-0.5 overflow-hidden rounded-[5px]" aria-hidden="true">
            {zones.filter((z) => z.n > 0).map((z) => (
              <span key={z.id} className={ZONE[z.id].fill} style={{ flexGrow: z.n, flexBasis: 0 }} />
            ))}
          </div>
          <p className="mt-1.5 flex flex-wrap gap-x-3 text-[11px] text-neutral-300" data-testid="scan-rec-zones">
            {zones.map((z) => (
              <span key={z.id} className="inline-flex items-center gap-1.5">
                <Square className={ZONE[z.id].fill} />
                {ZONE[z.id].text}
                <b className="num text-white">{Math.round((100 * z.n) / Math.max(1, scan.high + scan.mid + scan.low))} %</b>
              </span>
            ))}
          </p>
        </>
      )}
    </section>
  );
}

function Findings({ scan }: { scan: RecoveryScan }) {
  const [first, ...rest] = scan.findings;
  if (!first) {
    return (
      <p className="rounded-2xl bg-white/[0.04] p-3.5 text-[13px] leading-snug text-neutral-300" data-testid="scan-rec-reading">
        {scan.checkins < REC_MIN_DAYS ? 'Contesta el check-in por las mañanas y aquí te diré qué es lo que más te resta.' : 'Nada te está restando de forma repetida.'}
      </p>
    );
  }
  const tone = first.tone === 'bad' ? { box: 'bg-bad/10', ink: 'text-bad' } : { box: 'bg-warn/10', ink: 'text-warn' };
  return (
    <section className={`rounded-2xl p-3.5 ${tone.box}`} aria-label="Lo que más te resta" data-testid="scan-rec-finding">
      <p className={`text-[11px] font-semibold ${tone.ink}`}>Lo que más te resta</p>
      <p className="text-sm font-semibold leading-snug text-white">{first.text}.</p>
      <p className="mt-2 text-[13px] leading-relaxed text-neutral-200">{first.advice}</p>
      <p className="mt-1 text-[11px] text-neutral-400">Es solo un consejo: tu programación no cambia.</p>
      {rest.length > 0 && (
        <ul className="mt-2.5 border-t border-white/10 pt-2">
          {rest.map((f) => (
            <li key={f.key} className="flex items-start gap-2 py-1 text-[12px] leading-snug text-neutral-200">
              <span className="mt-1">
                <Square className={f.tone === 'bad' ? 'bg-bad' : 'bg-warn'} />
              </span>
              {f.text}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const FACTOR_ICON: Record<string, LucideIcon> = { sleep: Moon, soreness: Flame, stress: Frown, motivation: Zap };

function Factors({ scan }: { scan: RecoveryScan }) {
  return (
    <section className="rounded-2xl bg-white/[0.04] px-3 py-3" aria-label="Cómo llegas" data-testid="scan-rec-factors">
      <p className="text-[13px] font-bold text-white">Cómo llegas</p>
      <ul className="mt-1">
        {scan.factors.map((f) => {
          const Icon = FACTOR_ICON[f.key];
          return (
            <li key={f.key} className="grid grid-cols-[1rem_4.5rem_minmax(0,1fr)_3.5rem] items-center gap-2 py-1.5" data-testid={`scan-rec-factor-${f.key}`}>
              {Icon ? <Icon size={16} className="text-neutral-400" aria-hidden="true" /> : <span />}
              <span className="text-[12px] text-neutral-200">{f.label}</span>
              <span className="flex h-[14px] gap-0.5 overflow-hidden rounded-[5px]" role="img" aria-label={`a favor ${f.good}, normal ${f.mid}, en contra ${f.bad} de ${f.of} días`}>
                {f.good > 0 && <span className="bg-good" style={{ flexGrow: f.good, flexBasis: 0 }} />}
                {f.mid > 0 && <span className="bg-white/20" style={{ flexGrow: f.mid, flexBasis: 0 }} />}
                {f.bad > 0 && <span className="bg-bad" style={{ flexGrow: f.bad, flexBasis: 0 }} />}
              </span>
              <span className={`num text-right text-[11px] ${f.bad > 0 ? 'text-white' : 'text-neutral-500'}`}>
                <b>{Math.round((100 * f.bad) / f.of)} %</b> mal
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-neutral-400">
        <span className="inline-flex items-center gap-1.5">
          <Square className="bg-good" />A favor
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Square className="bg-white/20" />
          Normal
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Square className="bg-bad" />
          En contra
        </span>
      </p>
    </section>
  );
}

/** Tus noches: las horas de media y un punto por cada noche con horas apuntadas (en rojo, las cortas). */
function Sleep({ sleep }: { sleep: RecoveryScan['sleep'] }) {
  if (sleep.avgHours === null) return null;
  return (
    <section className="rounded-2xl bg-white/[0.04] px-3 py-3" aria-label="Tus noches" data-testid="scan-rec-sleep">
      <p className="num flex items-baseline gap-2">
        <b className="text-2xl font-bold text-white">{es(sleep.avgHours)} h</b>
        <span className="text-[12px] text-neutral-300">
          de media · {sleep.short} de {sleep.known} noches cortas
        </span>
      </p>
      <div className="mt-2 flex flex-wrap gap-1" role="img" aria-label={`${sleep.short} de ${sleep.known} noches cortas`}>
        {sleep.nights.map((short, i) => (
          <span key={i} className={`h-3.5 w-3.5 rounded-full ${short ? 'bg-bad' : 'bg-good'}`} />
        ))}
      </div>
      <p className="mt-1.5 text-[11px] text-neutral-400">Cada punto es una noche, de la más antigua a la última; en rojo, las cortas.</p>
    </section>
  );
}

function SoreZones({ sore }: { sore: RecoveryScan['sore'] }) {
  if (sore.length === 0) return null;
  return (
    <section className="rounded-2xl bg-white/[0.04] px-3 py-3" aria-label="Agujetas que se repiten" data-testid="scan-rec-sore">
      <p className="text-[11px] text-neutral-400">Dónde se te repiten las agujetas</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {sore.map((z) => (
          <span key={z.id} className={`num rounded-full px-2.5 py-1 text-[11px] font-semibold ${z.strong > 0 ? 'bg-bad/15 text-bad' : 'bg-warn/15 text-warn'}`}>
            {z.label} · {z.days} {z.days === 1 ? 'día' : 'días'}
          </span>
        ))}
      </div>
    </section>
  );
}

function Pulse({ body }: { body: RecoveryBody }) {
  const { hrv, pulse } = body;
  const value = hrv.week?.avg ?? hrv.today?.rmssd ?? null;
  const vs = hrv.week?.vs ?? hrv.today?.vs ?? null;
  const low = hrv.range ? Math.min(hrv.range.low, value ?? hrv.range.low) * 0.85 : 0;
  const high = hrv.range ? Math.max(hrv.range.high, value ?? hrv.range.high) * 1.15 : 1;
  const at = (n: number) => `${(100 * (n - low)) / (high - low)}%`;
  const diff = pulse && pulse.before !== null ? pulse.week - pulse.before : null;
  return (
    <section className="rounded-2xl bg-white/[0.04] px-3 py-3" aria-label="Tu HRV y tu pulso" data-testid="scan-rec-pulse">
      <p className="text-[13px] font-bold text-white">Tu HRV y tu pulso</p>
      {hrv.state === 'listo' && hrv.range && value !== null ? (
        <>
          <p className="num mt-1 text-xl font-bold text-white">
            {value} ms <span className={`text-[12px] font-semibold ${vs === 'bajo' ? 'text-bad' : 'text-good'}`}>{vs ? VS_WORD[vs] : ''}</span>
          </p>
          <div className="relative mt-2 h-[10px] rounded-full bg-white/10" aria-hidden="true">
            <span className="absolute inset-y-0 rounded-full bg-good/40" style={{ left: at(hrv.range.low), right: `calc(100% - ${at(hrv.range.high)})` }} />
            <span className="absolute -top-[3px] h-4 w-1.5 -translate-x-1/2 rounded-full bg-white" style={{ left: at(value) }} />
          </div>
          <p className="num mt-1.5 text-[11px] text-neutral-400">
            {hrv.week ? 'Media de 7 días' : 'Hoy'} · tu rango {hrv.range.low}–{hrv.range.high} ms{hrv.provisional ? ' (provisional)' : ''}
          </p>
        </>
      ) : (
        <p className="mt-1 text-[12px] leading-snug text-neutral-400">
          {hrv.state === 'reuniendo'
            ? hrv.n >= HRV_PROVISIONAL_MIN
              ? 'Ya tienes mediciones de HRV: en cuanto llegue la siguiente verás tu rango.'
              : `Llevas ${hrv.n} de ${HRV_PROVISIONAL_MIN} mediciones de HRV para un primer rango.`
            : 'Sin mediciones de HRV todavía. Llegan con la pulsera o apuntándolas en el check-in.'}
        </p>
      )}
      <p className="num mt-2 border-t border-white/[0.06] pt-2 text-[12px] text-neutral-300" data-testid="scan-rec-resting">
        {!pulse ? (
          'Pulso en reposo: faltan lecturas esta semana.'
        ) : (
          <>
            Pulso en reposo <b className="text-white">{pulse.week} ppm</b> esta semana
            {diff === null ? '' : diff === 0 ? ', como venías' : <span className={diff >= 5 ? 'text-bad' : ''}>{`, ${Math.abs(diff)} ${diff > 0 ? 'más' : 'menos'} que antes (${pulse.before})`}</span>}
          </>
        )}
      </p>
    </section>
  );
}

function AfterWod({ body }: { body: RecoveryBody }) {
  const wod = body.wod;
  const top = wod ? Math.max(30, ...wod.drops.map((d) => d.drop)) : 30;
  return (
    <section className="rounded-2xl bg-white/[0.04] px-3 py-3" aria-label="Cómo bajas el pulso tras el WOD" data-testid="scan-rec-wod">
      <p className="text-[13px] font-bold text-white">Cómo bajas el pulso tras el WOD</p>
      {!wod ? (
        <p className="mt-1 text-[12px] leading-snug text-neutral-400">
          Aún no hay ninguna medida en este periodo. Usa el cronómetro con la pulsera conectada y déjalo {CURVE_SEC / 60} minutos al terminar.
        </p>
      ) : (
        <>
          <p className="num mt-1 text-xl font-bold text-white">
            −{wod.avg} <span className="text-[12px] font-semibold text-neutral-400">ppm en 1 min, de media ·</span> <span className={`text-[12px] font-semibold ${BAND[wod.band].ink}`}>{RECOVERY_LABEL[wod.band]}</span>
          </p>
          <div className="mt-2 flex items-end gap-1.5">
            {wod.drops.map((d) => (
              <div key={d.startedAt} className="flex min-w-0 flex-1 flex-col items-center gap-1" style={{ maxWidth: 44 }} role="img" aria-label={`${d.label ?? 'WOD'}, ${shortDate(d.date)}: bajó ${d.drop}`}>
                <span className="num text-[11px] font-bold text-white">{d.drop}</span>
                <div className="flex h-12 w-full items-end">
                  <span className={`w-full rounded-t-[4px] ${BAND[d.band].fill}`} style={{ height: `${Math.max(6, (100 * Math.max(0, d.drop)) / top)}%` }} />
                </div>
              </div>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] leading-snug text-neutral-400">
            {wod.total > wod.drops.length ? `Los últimos ${wod.drops.length} de ${wod.total}. ` : ''}
            {wod.vsUsual ? `El último: ${wod.vsUsual}.` : 'Con unos WOD más te comparo con tu media.'} Cuanto más baja, mejor recuperas.
          </p>
          {body.trend && (
            <p className={`mt-1.5 text-[12px] leading-snug ${body.trend.state === 'baja' ? 'text-warn' : 'text-neutral-300'}`} data-testid="scan-rec-trend">
              {recoveryTrendLine(body.trend)}
              {body.trend.state === 'baja' ? ' Solo es una pista: el calor, el café o dormir mal también la bajan.' : ''}
            </p>
          )}
        </>
      )}
    </section>
  );
}

function RestTile({ Icon, value, label }: { Icon: LucideIcon; value: number; label: string }) {
  return (
    <div className="flex flex-col items-center gap-0.5 rounded-xl bg-white/[0.05] px-2 py-3 text-center">
      <Icon size={18} className="text-neutral-400" aria-hidden="true" />
      <b className="num text-[22px] font-bold leading-tight text-white">{value}</b>
      <span className="text-[11px] text-neutral-400">{label}</span>
    </div>
  );
}

function Rest({ rest, loadDetail }: { rest: RecoveryRest; loadDetail: string }) {
  return (
    <section className="rounded-2xl bg-white/[0.04] p-3" aria-label="Descanso" data-testid="scan-rec-rest">
      <div className="grid grid-cols-2 gap-2">
        <RestTile Icon={Dumbbell} value={rest.trained} label="Entrenos" />
        <RestTile Icon={Bed} value={rest.chosen} label="Descansos elegidos" />
        <RestTile Icon={Trophy} value={rest.longest} label="Racha mayor" />
        <RestTile Icon={Flame} value={rest.current} label="Racha ahora" />
      </div>
      {rest.perWeek !== null && (
        <p className="mt-3 flex items-baseline justify-between text-[13px] text-neutral-200">
          <span>Entrenas</span>
          <b className="num font-bold text-white">{es(rest.perWeek)} por semana</b>
        </p>
      )}
      <p className="mt-2 text-[12px] leading-snug text-neutral-300">Tu carga hoy: {loadDetail}</p>
      <p className="mt-1.5 text-[11px] leading-snug text-neutral-500">Las rachas son días seguidos entrenando. «Descansos» cuenta los que marcaste tú como descanso.</p>
    </section>
  );
}

function Learned({ learned }: { learned: RecoveryLearned }) {
  return (
    <section className="rounded-2xl bg-white/[0.04] px-3 py-3" aria-label="Qué te sube el esfuerzo" data-testid="scan-rec-learned">
      <p className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-bold text-white">Qué te sube el esfuerzo</span>
        {!learned.ready && (
          <span className="num text-[11px] text-neutral-500">
            {learned.pairs} de {learned.needed}
          </span>
        )}
      </p>
      {!learned.ready ? (
        <p className="mt-1 text-[12px] leading-snug text-neutral-400">
          Llevas {learned.pairs} de {learned.needed} sesiones con check-in y esfuerzo del mismo día. Con esas ya te digo qué te afecta de verdad.
        </p>
      ) : learned.lines.length === 0 ? (
        <p className="mt-1 text-[12px] leading-snug text-neutral-400">En tus datos, ningún factor te sube claramente el esfuerzo.</p>
      ) : (
        <ul className="mt-1 divide-y divide-white/[0.06]">
          {learned.lines.map((l) => (
            <li key={l.key} className="py-2 first:pt-1">
              <p className="text-[13px] text-white">
                Cuando {l.condition}, tus sesiones te cuestan <b className="num text-warn">+{es(l.delta)}</b> de RPE
              </p>
              <p className="num text-[11px] text-neutral-500">
                {l.nBad} sesiones frente a {l.nOk}
              </p>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[11px] leading-snug text-neutral-500">Es una coincidencia en tus datos, no una causa: el esfuerzo también depende de lo duro que fuera el día.</p>
    </section>
  );
}

type RecTab = 'resumen' | 'llegas' | 'pulso' | 'descanso';

const TABS: { id: RecTab; label: string }[] = [
  { id: 'resumen', label: 'Resumen' },
  { id: 'llegas', label: 'Cómo llegas' },
  { id: 'pulso', label: 'Pulso' },
  { id: 'descanso', label: 'Descanso' },
];

const note = (text: ReactNode, testId: string) => (
  <p className="rounded-2xl bg-white/[0.04] p-4 text-[13px] leading-relaxed text-neutral-400" data-testid={testId}>
    {text}
  </p>
);

/**
 * El chip «Recuperación» del Escáner, en cuatro vistas con un solo periodo: «Resumen» (el índice y lo que más te resta), «Cómo llegas» (sueño, agujetas,
 * estrés, motivación y qué te sube el esfuerzo), «Pulso» (HRV, pulso en reposo y cómo bajas el pulso tras el WOD) y «Descanso» (entrenos, rachas y carga).
 */
export function ScanRecoveryPanel({ profile, history, todayIso }: { profile: AthleteProfile; history: SessionHistoryEntry[]; todayIso: string }) {
  const [period, setPeriod] = useState<ScanPeriod>('4s');
  const [tab, setTab] = useState<RecTab>('resumen');
  const days = useMemo(() => recoveryDays(profile, history, todayIso), [profile, history, todayIso]);
  const body = useMemo(() => recoveryBody(profile, todayIso, period), [profile, todayIso, period]);
  const scan = useMemo(() => buildRecoveryScan(days, body, todayIso, period), [days, body, todayIso, period]);
  const header = useMemo(() => {
    try {
      return recoveryHeader(scan);
    } catch {
      return null;
    }
  }, [scan]);
  const rest = useMemo(() => recoveryRest(profile, history, todayIso, period), [profile, history, todayIso, period]);
  const learned = useMemo(() => recoveryLearningOf(profile, history), [profile, history]);
  const load = useMemo(() => readinessAt(profile, history, new Date(`${todayIso}T12:00:00`)).load.detail, [profile, history, todayIso]);
  const chosen = SCAN_PERIODS.find((p) => p.id === period)!;
  // El periodo pide más atrás de lo que hay guardado: se dice desde cuándo hay check-ins.
  const shortData = scan.since !== null && scan.since > addDaysIso(todayIso, -chosen.days + 7);

  return (
    <div className="flex flex-col gap-3" data-testid="scan-rec">
      <Choice items={SCAN_PERIODS} active={period} onChange={setPeriod} label="Periodo" />
      {header && <ScanHeaderCard header={header} />}
      <ChipTabs items={TABS} active={tab} onChange={setTab} label="Vistas del informe de recuperación" />
      {shortData && <p className="-mb-1 text-center text-[11px] text-neutral-500">Con check-ins desde el {shortDate(scan.since!)}.</p>}
      {tab === 'resumen' && (
        <>
          <div className="grid grid-cols-2 gap-2 py-1" data-testid="scan-rec-counters">
            <Counter value={scan.high} label="Días altos" />
            <Counter value={scan.low} label="Días bajos" />
          </div>
          <IndexCard scan={scan} periodLabel={chosen.label} />
          <Findings scan={scan} />
          <p className="text-[11px] leading-snug text-neutral-500">El índice es la media de tu preparación en las mañanas con check-in; los días sin contestar no se inventan. Orienta, no es un diagnóstico.</p>
        </>
      )}
      {tab === 'llegas' && (
        <>
          {scan.checkins > 0 ? (
            <>
              <Factors scan={scan} />
              <Sleep sleep={scan.sleep} />
              <SoreZones sore={scan.sore} />
            </>
          ) : (
            note('Todavía no hay check-ins en este periodo. Contesta el de la mañana y aquí verás cómo llegas.', 'scan-rec-no-checkins')
          )}
          <Learned learned={learned} />
        </>
      )}
      {tab === 'pulso' && (
        <>
          <Pulse body={body} />
          <AfterWod body={body} />
        </>
      )}
      {tab === 'descanso' && <Rest rest={rest} loadDetail={load} />}
    </div>
  );
}
