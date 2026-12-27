import { useMemo, useState } from 'react';
import { Check, Info, TriangleAlert } from 'lucide-react';
import {
  CHART_WEEKS,
  carbsOk,
  dayMark,
  decimal,
  evolutionFrom,
  evolutionVerdict,
  liftEvolution,
  planBand,
  proteinOk,
  shiftIso,
  waistSummary,
  weekStart,
  weeklyWeights,
  type DayMark,
  type Verdict,
  type WeekWeight,
} from '../../engine/nutritionEvolution';
import { TEMPORADA_END, TEMPORADA_START, temporadaDay } from '../../engine/temporada2027';
import { ScreenRex } from '../dashboard/ScreenRex';
import { routeAsk } from '../dashboard/rexAskRouter';
import { rexBus } from '../../lib/rexBus';
import { dayTarget, eatenFor, parseIso } from './nutritionData';
import type { NutritionShared } from './shared';

const MONTH = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const dayMonth = (iso: string) => `${parseIso(iso).getDate()} ${MONTH[parseIso(iso).getMonth()]}`;
const signed = (n: number) => `${n > 0.05 ? '+' : n < -0.05 ? '−' : ''}${decimal(Math.abs(n))}`;

/** «S4» dentro de la temporada; fuera, la fecha del lunes. */
function weekLabel(monday: string): string {
  const week = temporadaDay(monday)?.week.n;
  return week ? `S${week}` : dayMonth(monday);
}

const TONE: Record<Verdict['tone'], { box: string; text: string; Icon: typeof Check }> = {
  good: { box: 'border-good/30 bg-good/10', text: 'text-good', Icon: Check },
  warn: { box: 'border-warn/30 bg-warn/10', text: 'text-warn', Icon: TriangleAlert },
  info: { box: 'border-info/30 bg-info/10', text: 'text-info', Icon: Info },
};

const MARK: Record<DayMark | 'hoy' | 'futuro', { box: string; label: string }> = {
  plan: { box: 'bg-good', label: 'en plan' },
  corto: { box: 'bg-warn', label: 'corto' },
  pasado: { box: 'bg-bad', label: 'pasado de hidratos' },
  'sin-datos': { box: 'bg-white/10', label: 'sin datos' },
  hoy: { box: 'border border-white/50', label: 'hoy' },
  futuro: { box: 'border border-white/10', label: 'sin llegar' },
};

const card = 'card p-4';
const heading = 'flex items-baseline justify-between gap-3 text-xs text-neutral-400';
const button = 'min-h-9 shrink-0 rounded-lg border border-white/15 px-3 text-xs font-semibold text-white';

/** La media de cada semana sobre la franja del plan (solo dentro de la temporada). */
function WeightChart({ weeks, first }: { weeks: WeekWeight[]; first: WeekWeight | null }) {
  const bands = first ? weeks.map((w) => planBand(first, w.monday)) : [];
  const values = [...weeks.map((w) => w.kg), ...bands.flatMap((b) => [b.high, b.low])];
  const min = Math.min(...values) - 0.3;
  const max = Math.max(...values) + 0.3;
  const x = (i: number) => 16 + (i / (weeks.length - 1)) * 288;
  const y = (kg: number) => 6 + ((max - kg) / (max - min)) * 84;
  const band = [...bands.map((b, i) => `${x(i)},${y(b.high)}`), ...bands.map((b, i) => `${x(i)},${y(b.low)}`).reverse()].join(' ');
  return (
    <svg viewBox="0 0 320 110" className="mt-2 w-full" role="img" aria-label={`Peso medio por semana: de ${decimal(weeks[0].kg)} a ${decimal(weeks[weeks.length - 1].kg)} kilos`}>
      {first && <polygon points={band} className="fill-good/15" />}
      <polyline points={weeks.map((w, i) => `${x(i)},${y(w.kg)}`).join(' ')} fill="none" strokeWidth={2} strokeLinejoin="round" className="stroke-white" />
      {weeks.map((w, i) => (
        <g key={w.monday}>
          <circle cx={x(i)} cy={y(w.kg)} r={i === weeks.length - 1 ? 4 : 2.8} className="fill-white" />
          <text x={x(i)} y={106} textAnchor="middle" fontSize={10} className="fill-neutral-500">
            {weekLabel(w.monday)}
          </text>
        </g>
      ))}
    </svg>
  );
}

/**
 * «Evolución»: lo que se mira una vez por semana. Arriba, si vas bien; debajo, el peso, la cintura, las comidas de las últimas cuatro semanas
 * y los levantamientos (ver `engine/nutritionEvolution`).
 */
export function EvolutionView({ shared, onSaveWaist }: { shared: NutritionShared; onSaveWaist: (cm: number) => void }) {
  const { profile, bodyweightLog, openWeight, prefs, weightKg, todayIso, getWeek } = shared;
  const [waistDraft, setWaistDraft] = useState<string | null>(null);

  const live = useMemo(() => ({ ...profile, bodyweightLog, nutritionPrefs: prefs }), [profile, bodyweightLog, prefs]);
  const verdict = evolutionVerdict(live, todayIso);
  const from = evolutionFrom(todayIso);
  const inSeason = todayIso >= TEMPORADA_START && todayIso <= TEMPORADA_END;

  const allWeeks = weeklyWeights(bodyweightLog, from, todayIso);
  const weeks = allWeeks.slice(-CHART_WEEKS);
  const latest = allWeeks[allWeeks.length - 1];
  const change = allWeeks.length > 1 ? latest.kg - allWeeks[0].kg : null;
  const waist = waistSummary(profile.waistLog, from);

  const chartFrom = shiftIso(weekStart(todayIso), -7 * (CHART_WEEKS - 1));
  const lifts = liftEvolution(profile.progressionLog, chartFrom > from ? chartFrom : from, todayIso);

  const rows = [-21, -14, -7, 0].map((offset) => {
    const monday = shiftIso(weekStart(todayIso), offset);
    const days = getWeek(monday).map((d) => {
      const eaten = eatenFor(prefs, d.iso);
      const target = dayTarget(d.type, weightKg, d.iso);
      const mark: DayMark | 'hoy' | 'futuro' = d.iso > todayIso ? 'futuro' : d.iso === todayIso && dayMark(eaten, target) !== 'plan' ? 'hoy' : dayMark(eaten, target);
      return { iso: d.iso, mark, eaten, target };
    });
    return { monday, days };
  });
  // Los días que ya tienen color: hoy entra cuando ya está cumplido.
  const logged = rows[3].days.filter((d) => d.mark !== 'futuro' && d.mark !== 'hoy' && d.mark !== 'sin-datos');
  const proteinDays = logged.filter((d) => proteinOk(d.eaten.protein, d.target.protein)).length;
  const carbDays = logged.filter((d) => carbsOk(d.eaten.carbs, d.target.carbs)).length;
  const shown: (DayMark | 'hoy')[] = ['plan', 'corto', ...(rows.some((r) => r.days.some((d) => d.mark === 'pasado')) ? (['pasado'] as const) : []), 'sin-datos'];

  const waistValue = Number((waistDraft ?? '').replace(',', '.'));
  const waistValid = waistValue >= 50 && waistValue <= 160;
  const { box, text, Icon } = TONE[verdict.tone];

  return (
    <div className="flex flex-col gap-3 pb-44" data-testid="nutri-evolucion">
      <ScreenRex
        id="nutricion-evolucion"
        screen="nutricion"
        lead={`${verdict.title}.`}
        text={verdict.text}
        tone={verdict.tone === 'warn' ? 'mid' : verdict.tone}
        mood={verdict.tone === 'good' ? 'happy' : 'idle'}
        ask={(input) => routeAsk(input, 'nutricion', { todayIso, onWeightLogged: () => rexBus.emit('nutri-weight', 'refresh') })}
      />

      <section className={`rounded-2xl border p-4 ${box}`} data-testid="evo-verdict">
        <p className={`flex items-center gap-2 text-base font-bold ${text}`}>
          <Icon size={18} aria-hidden="true" /> {verdict.title}
        </p>
        <p className="mt-1 text-sm leading-snug text-neutral-200">{verdict.text}</p>
      </section>

      <section className={card} data-testid="evo-peso">
        <p className={heading}>
          <span>Peso · media semanal</span>
          {change !== null && <span>desde el {dayMonth(allWeeks[0].monday)}</span>}
        </p>
        <div className="mt-1 flex items-center justify-between gap-3">
          <p className="num text-2xl font-bold text-white">
            {latest ? `${decimal(latest.kg)} kg` : 'Sin pesajes'}
            {change !== null && <span className={`ml-2 text-sm ${change < -0.05 ? 'text-good' : 'text-neutral-400'}`}>{signed(change)} kg</span>}
          </p>
          <button type="button" onClick={openWeight} className={button}>
            Apuntar
          </button>
        </div>
        {weeks.length > 1 ? (
          <WeightChart weeks={weeks} first={inSeason ? allWeeks[0] : null} />
        ) : (
          <p className="mt-2 text-xs text-neutral-500">Con pesajes en dos semanas distintas aparece la línea.</p>
        )}
        {inSeason && weeks.length > 1 && <p className="mt-1 text-[11px] text-neutral-500">La franja verde es el ritmo del plan: de 0,2 a 0,4 kg menos por semana.</p>}
      </section>

      <section className={card} data-testid="evo-cintura">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-neutral-400">Cintura{waist ? ` · ${dayMonth(waist.last.date)}` : ''}</p>
            <p className="num text-2xl font-bold text-white">
              {waist ? `${decimal(waist.last.cm)} cm` : 'Sin medir'}
              {waist?.change != null && <span className={`ml-2 text-sm ${waist.change < -0.05 ? 'text-good' : 'text-neutral-400'}`}>{signed(waist.change)} cm</span>}
            </p>
          </div>
          {waistDraft === null && (
            <button type="button" onClick={() => setWaistDraft('')} className={button}>
              Apuntar
            </button>
          )}
        </div>
        {waistDraft === null ? (
          <p className="mt-1 text-[11px] text-neutral-500">Cada dos semanas, en ayunas, a la altura del ombligo y sin meter tripa.</p>
        ) : (
          <form
            className="mt-3 flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!waistValid) return;
              onSaveWaist(waistValue);
              setWaistDraft(null);
            }}
          >
            <input
              autoFocus
              inputMode="decimal"
              value={waistDraft}
              onChange={(e) => setWaistDraft(e.target.value)}
              placeholder="Cintura de hoy (cm)"
              aria-label="Cintura de hoy en centímetros"
              className="min-h-9 w-full rounded-lg border border-brand-border bg-brand-bg px-3 text-sm text-white focus:border-brand-gold focus:outline-none"
            />
            <button type="submit" disabled={!waistValid} className="min-h-9 shrink-0 rounded-lg bg-brand-orange px-3 text-xs font-semibold text-black disabled:opacity-50">
              Guardar
            </button>
            <button type="button" onClick={() => setWaistDraft(null)} className="shrink-0 px-1 text-xs font-medium text-neutral-500">
              Cancelar
            </button>
          </form>
        )}
      </section>

      <section className={card} data-testid="evo-comidas">
        <p className={heading}>
          <span>Cumplimiento</span>
          <span className="grid grid-cols-7 gap-1.5 text-center" aria-hidden="true">
            {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => (
              <span key={d} className="w-4">
                {d}
              </span>
            ))}
          </span>
        </p>
        <ul className="mt-2 flex flex-col gap-1.5">
          {rows.map((row) => (
            <li key={row.monday} className="flex items-center justify-between gap-3 text-xs text-neutral-400">
              <span>{weekLabel(row.monday)}</span>
              <span className="grid grid-cols-7 gap-1.5">
                {row.days.map((d) => (
                  <span key={d.iso} role="img" aria-label={`${dayMonth(d.iso)}: ${MARK[d.mark].label}`} data-mark={d.mark} className={`h-4 w-4 rounded ${MARK[d.mark].box}`} />
                ))}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-neutral-300">
          {logged.length > 0
            ? `Esta semana, de ${logged.length} ${logged.length === 1 ? 'día apuntado' : 'días apuntados'}: proteína en ${proteinDays}, hidratos en ${carbDays}.`
            : 'Esta semana aún no hay días apuntados.'}
        </p>
        <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
          {shown.map((m) => (
            <li key={m} className="flex items-center gap-1.5 text-[11px] text-neutral-500">
              <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-sm ${MARK[m].box}`} />
              {MARK[m].label}
            </li>
          ))}
        </ul>
      </section>

      <section className={card} data-testid="evo-kilos">
        <p className={heading}>
          <span>Rendimiento en las mismas semanas</span>
        </p>
        {lifts.total === 0 ? (
          <p className="mt-2 text-xs text-neutral-500">Aparece cuando cierres sesiones de fuerza y oly anotando cómo salieron.</p>
        ) : (
          <>
            <ul className="mt-2 flex flex-col gap-1.5">
              {lifts.rows.map((r) => (
                <li key={r.key} className="flex justify-between gap-3 text-sm text-neutral-200">
                  <span>{r.label}</span>
                  <span className="num">
                    {decimal(r.first)} → {decimal(r.last)} kg
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-neutral-300">
              {lifts.ok} de {lifts.total} {lifts.total === 1 ? 'levantamiento salió' : 'levantamientos salieron'} como {lifts.total === 1 ? 'estaba escrito' : 'estaban escritos'}.
            </p>
            {inSeason && <p className="mt-1 text-[11px] text-neutral-500">Los kilos suben porque el plan sube el porcentaje: lo que avisa es que dejen de salir.</p>}
          </>
        )}
      </section>
    </div>
  );
}
