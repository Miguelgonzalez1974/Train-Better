import { useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, CircleCheck, Dumbbell, Info, Pencil, Scale, Timer, Trophy } from 'lucide-react';
import type { AthleteProfile, BodyweightEntry, SessionHistoryEntry } from '../../data/athlete/types';
import { computeAthleteDiagnosis } from '../../engine/athleteDiagnosis';
import type { ImbalanceGroup } from '../../engine/imbalances';
import { rpeTrend } from '../../engine/analysisStats';
import { computeLevel, type LevelSnapshot } from '../../engine/levelCategories';
import { testPlanEnabled } from '../../engine/levelTestPlan';
import { computeMonthPlan } from '../../engine/monthPlan';
import { CategoryRadar } from '../dashboard/CategoryRadar';
import { ReferenceSection, ReferenceSources, TestPlanCard } from '../dashboard/LevelReferenceView';
import type { LevelCardModel } from '../dashboard/myLevelModel';
import type { SaveScaling } from '../dashboard/ScaleFix';
import type { MonthlyStats } from '../dashboard/stats';
import { CoachReading, LevelCategories, PriorityList } from '../objetivos/PerfilAtleta';
import { Fold } from '../shell/Fold';
import { PartGuard } from '../shell/PartGuard';
import { Term } from '../shell/Term';
import { LevelNote } from './LevelNote';

export interface ScanLevelProps {
  profile: AthleteProfile;
  history: SessionHistoryEntry[];
  todayIso: string;
  /** Lo calculado para arriba (tu número, lo que toca mejorar, el siguiente salto y el próximo test); null si no se pudo. */
  card: { model: LevelCardModel; level: LevelSnapshot } | null;
  stats: MonthlyStats;
  bodyweightLog: BodyweightEntry[];
  imbalanceGroups: ImbalanceGroup[];
  /** Total de los tres grandes en veces tu peso (null sin peso). */
  strengthRatio: number | null;
  onSaveProfile: (patch: Partial<AthleteProfile>) => void;
  /** Encender o apagar los tests programados (rehace las sesiones afectadas). */
  onToggleTests: (enabled: boolean) => void;
  /** Guardar qué se escaló en un WOD ya cerrado. */
  onSaveScaling: SaveScaling;
  /** Rex crea un objetivo «Subir PR» con lo que ha visto. */
  onCreateGoal: (movementId: string) => void;
  onOpenObjetivos: () => void;
  onOpenProgramming: () => void;
  onOpenMarks: () => void;
  onOpenBody: () => void;
}

const comma = (n: number | string) => String(n).replace('.', ',');

const fallback = (what: string) => <p className="rounded-2xl bg-white/[0.04] p-4 text-sm text-neutral-400">{what} no se ha podido mostrar.</p>;

/** Una fila de salto: icono, lo que pide y lo que te frena. */
function StepRow({ step, testId }: { step: NonNullable<LevelCardModel['step']>; testId?: string }) {
  const Icon = step.tone === 'done' ? CircleCheck : step.timed ? Timer : Dumbbell;
  return (
    <div className="flex items-center gap-2.5" data-testid={testId} data-tone={step.tone}>
      <Icon size={20} strokeWidth={2.25} className={`shrink-0 ${step.tone === 'hold' ? 'text-neutral-500' : 'text-brand-orange'}`} aria-hidden="true" />
      <p className="min-w-0 flex-1">
        <span className={`num block text-[13px] font-semibold leading-snug ${step.tone === 'today' ? 'text-brand-orange' : 'text-white'}`}>{step.title}</span>
        <span className="mt-px block text-[11px] leading-snug text-neutral-400">{step.text}</span>
      </p>
    </div>
  );
}

/** El siguiente salto, en una franja: lo que tienes más cerca de subir de escalón. Con más saltos detrás, al tocarla se despliegan todos, del más cercano al más lejano. */
function Step({ step, more }: { step: NonNullable<LevelCardModel['step']>; more: LevelCardModel['more'] }) {
  const [open, setOpen] = useState(false);
  if (more.length === 0) {
    return (
      <div className="mt-2.5 rounded-xl bg-white/[0.05] px-2.5 py-2">
        <StepRow step={step} testId="scan-level-step" />
      </div>
    );
  }
  return (
    <div className="mt-2.5 rounded-xl bg-white/[0.05]">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center gap-2 px-2.5 py-2 text-left" data-testid="scan-level-step-toggle">
        <span className="min-w-0 flex-1">
          <StepRow step={step} testId="scan-level-step" />
        </span>
        <ChevronDown size={15} strokeWidth={2.25} className={`shrink-0 text-neutral-500 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div className="flex flex-col gap-2.5 border-t border-white/[0.08] px-2.5 py-2.5" data-testid="scan-level-more">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-neutral-500">Los siguientes</p>
          {more.map((m) => (
            <StepRow key={m.title} step={m} testId="scan-level-more-step" />
          ))}
        </div>
      )}
    </div>
  );
}

/** Arriba: tu número contra ti, la forma del radar, lo que toca mejorar y el siguiente salto; desplegado, las ocho categorías. */
function Summary(props: ScanLevelProps) {
  const { profile, history, card } = props;
  const [open, setOpen] = useState(false);
  const own = useMemo(() => card?.level ?? computeLevel({ profile, history }), [card, profile, history]);
  const model = card?.model;
  const LineIcon = model?.line.icon === 'trophy' ? Trophy : Info;
  return (
    <>
      <section className="rounded-2xl bg-white/[0.06] p-3" aria-label="Tu nivel" data-testid="scan-level-top">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="num text-[44px] font-extrabold leading-none text-white" data-testid="scan-level-number">
              {own.overall ?? '—'}
            </p>
            {own.overall === null ? (
              <p className="mt-1 text-[11px] leading-snug text-neutral-400">
                {own.filled} de {own.categories.length} categorías con datos. Hacen falta al menos 3 para dar un número.
              </p>
            ) : (
              own.delta !== null && (
                <p className="mt-1 text-[11px] text-neutral-400">
                  <b className={own.delta > 0 ? 'text-good' : own.delta < 0 ? 'text-warn' : 'text-neutral-300'}>
                    {own.delta > 0 ? '+' : own.delta < 0 ? '−' : ''}
                    {Math.abs(own.delta)}
                  </b>{' '}
                  en 3 meses
                </p>
              )
            )}
            {model && (
              <>
                <p className="mt-2.5 text-[11px] text-neutral-400">{model.improve.label}</p>
                <p className="text-[14px] font-semibold text-white">{model.improve.value}</p>
              </>
            )}
          </div>
          <div className="w-[132px] shrink-0">
            <CategoryRadar categories={own.categories} labels={false} />
          </div>
        </div>
        {model?.step && <Step step={model.step} more={model.more ?? []} />}
        {model && (
          <p className="mt-2 flex items-center gap-[7px] text-[11px] text-neutral-400" data-testid="scan-level-line">
            <LineIcon size={13} strokeWidth={2.25} className="shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{model.line.text}</span>
          </p>
        )}
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="mt-1 flex min-h-9 w-full items-center justify-between gap-2 border-t border-white/[0.08] pt-1.5 text-left text-xs font-semibold text-neutral-200" data-testid="scan-level-categories">
          {open ? 'Cerrar mis 8 categorías' : 'Ver mis 8 categorías y sus últimos entrenos'}
          <ChevronDown size={15} className={`shrink-0 text-neutral-500 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
      </section>
      {open && (
        <div className="flex animate-section-in flex-col gap-3 motion-reduce:animate-none">
          <LevelNote {...props} />
          <LevelCategories profile={profile} history={history} onSaveScaling={props.onSaveScaling} />
        </div>
      )}
    </>
  );
}

function Tile({ value, label, note, tone = 'neutral' }: { value: string; label: ReactNode; note?: string; tone?: 'good' | 'warn' | 'neutral' }) {
  return (
    <div className="min-w-0 rounded-2xl bg-white/[0.04] px-2 py-3 text-center">
      <p className="num text-base font-bold leading-tight text-white">{value}</p>
      {note && <p className={`mt-0.5 text-[11px] font-semibold ${tone === 'good' ? 'text-good' : tone === 'warn' ? 'text-warn' : 'text-neutral-400'}`}>{note}</p>}
      <p className="mt-0.5 text-[11px] leading-tight text-neutral-500">{label}</p>
    </div>
  );
}

/** Las cifras del mes y la constancia. */
function MonthFold({ profile, history, stats, consistencyPct }: Pick<ScanLevelProps, 'profile' | 'history' | 'stats'> & { consistencyPct: number | null }) {
  const month = useMemo(() => computeMonthPlan(profile, history, new Date()), [profile, history]);
  const trend = rpeTrend(stats.rpeMedioSemana, stats.rpeMedio);
  const rpe = stats.rpeMedioSemana === null ? null : comma(stats.rpeMedioSemana.toFixed(1));
  const summary = [month.pct === null ? null : `${month.done}/${month.planned} sesiones`, rpe ? `RPE ${rpe}` : null].filter(Boolean).join(' · ');
  return (
    <Fold title="Este mes" summary={summary || undefined}>
      <div className="grid grid-cols-3 gap-2">
        <Tile value={month.pct === null ? '—' : `${month.done}/${month.planned}`} note={month.pct === null ? undefined : `${month.pct} %`} tone={month.pct !== null && month.pct >= 80 ? 'good' : month.pct !== null && month.pct < 60 ? 'warn' : 'neutral'} label="sesiones del plan" />
        <Tile value={stats.diasEntrenados === 0 ? '—' : `${stats.diasRx}/${stats.diasEntrenados}`} label={<>WODs <Term k="rx">Rx</Term> este mes</>} />
        <Tile value={rpe ?? '—'} note={trend === 'duro' ? 'más duro' : trend === 'suave' ? 'más suave' : trend === 'igual' ? 'igual' : undefined} tone={trend === 'duro' ? 'warn' : trend === 'suave' ? 'good' : 'neutral'} label={<><Term k="rpe">RPE</Term> semana</>} />
      </div>
      {consistencyPct !== null && <p className="mt-3 text-xs leading-relaxed text-neutral-400">Constancia: has entrenado el {consistencyPct} % de tus días de las últimas 8 semanas. Es un hábito, no cuenta en tu nivel.</p>}
    </Fold>
  );
}

/** Lo que va plegado: el próximo test, lo que priorizaría el coach, cómo lo lee y las cifras del mes. */
function Folds(props: ScanLevelProps) {
  const { profile, history, todayIso, card } = props;
  const diagnosis = useMemo(() => computeAthleteDiagnosis({ profile, history }), [profile, history]);
  const consistencyPct = useMemo(() => card?.level.consistencyPct ?? computeLevel({ profile, history }).consistencyPct, [card, profile, history]);
  const enabled = testPlanEnabled(profile);
  const test = enabled ? card?.model.test : null;
  // «Próximo test: Fran · lunes 7» se parte en título y resumen para que no se corte; el cuándo va dentro.
  const [head, what] = test ? test.text.split(': ') : ['Tests programados'];
  return (
    <>
      <Fold title={head} summary={test ? (what ?? (test.when || undefined)) : enabled ? undefined : 'apagados'}>
        {test?.when && <p className="mb-2 text-xs text-neutral-300">{what ? `${what} · ${test.when}` : test.when}</p>}
        <TestPlanCard profile={profile} history={history} todayIso={todayIso} onToggle={props.onToggleTests} />
        <ReferenceSources />
      </Fold>
      <Fold title="Qué priorizaría el coach" summary={diagnosis.focus.length > 0 ? String(diagnosis.focus.length) : undefined}>
        <PriorityList diagnosis={diagnosis} />
      </Fold>
      <Fold title="Cómo lo lee el coach" summary="¿cuadra?">
        <CoachReading profile={profile} diagnosis={diagnosis} onChange={props.onSaveProfile} onOpenProgramming={props.onOpenProgramming} />
      </Fold>
      <MonthFold profile={profile} history={history} stats={props.stats} consistencyPct={consistencyPct} />
    </>
  );
}

/**
 * El chip «Nivel» del Escáner: tu número, el siguiente salto, tu escalón frente a gente como tú y, plegado, lo demás. Las marcas y el peso tienen
 * cada uno su ventana. Cada parte va protegida: si una se rompe, las otras y los botones siguen.
 */
export function ScanLevelPanel(props: ScanLevelProps) {
  const latest = [...props.bodyweightLog].sort((a, b) => a.date.localeCompare(b.date)).pop()?.kg;
  const button = 'flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/20 px-3 text-[13px] font-bold text-white transition-colors hover:bg-white/5';
  return (
    <div className="flex flex-col gap-3" data-testid="scan-level">
      <PartGuard name="el resumen de tu nivel" fallback={fallback('Tu resumen')}>
        <Summary {...props} />
      </PartGuard>
      <PartGuard name="la comparación por categorías" fallback={fallback('La comparación')}>
        <ReferenceSection profile={props.profile} history={props.history} todayIso={props.todayIso} onSaveProfile={props.onSaveProfile} onOpenMarks={props.onOpenMarks} onOpenBody={props.onOpenBody} />
      </PartGuard>
      <PartGuard name="los plegados de tu nivel" fallback={fallback('Esta parte')}>
        <Folds {...props} />
      </PartGuard>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={props.onOpenMarks} className={button} data-testid="scan-level-marks">
          <Pencil size={14} aria-hidden="true" />
          Mis marcas
        </button>
        <button type="button" onClick={props.onOpenBody} className={button} data-testid="scan-level-weight">
          <Scale size={14} aria-hidden="true" />
          <span className="whitespace-nowrap">Mi peso{latest ? ` · ${comma(latest)} kg` : ''}</span>
        </button>
      </div>
    </div>
  );
}
