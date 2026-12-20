import { useMemo, useState, type ReactNode } from 'react';
import { CircleCheck, Dumbbell, Info, Pencil, Scale, Timer, Trophy } from 'lucide-react';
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
import { ChipTabs } from '../shell/ChipTabs';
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

/** Los saltos que tienes más cerca de subir de escalón, todos a la vista, del más cercano al más lejano. */
function Steps({ step, more }: { step: NonNullable<LevelCardModel['step']>; more: LevelCardModel['more'] }) {
  return (
    <section className="rounded-2xl bg-white/[0.04] px-3 py-3" aria-label="Los siguientes saltos" data-testid="scan-level-steps">
      <p className="text-[13px] font-bold text-white">{more.length > 0 ? 'Los siguientes saltos' : 'El siguiente salto'}</p>
      <div className="mt-2 flex flex-col gap-2.5">
        <StepRow step={step} testId="scan-level-step" />
        {more.map((m) => (
          <div key={m.title} className="border-t border-white/[0.08] pt-2.5">
            <StepRow step={m} testId="scan-level-more-step" />
          </div>
        ))}
      </div>
    </section>
  );
}

/** Tu número contra ti, la forma del radar (hoy y hace tres meses), lo que toca mejorar, los saltos y tu último récord. */
function Overview(props: ScanLevelProps) {
  const { profile, history, card } = props;
  const own = useMemo(() => card?.level ?? computeLevel({ profile, history }), [card, profile, history]);
  const model = card?.model;
  const LineIcon = model?.line.icon === 'trophy' ? Trophy : Info;
  const hasBefore = own.categories.filter((c) => c.before !== null).length >= 3;
  return (
    <>
      <section className="rounded-2xl bg-white/[0.06] p-3" aria-label="Tu nivel" data-testid="scan-level-top">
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
          <p className="mt-2.5 flex flex-wrap items-baseline gap-x-2" data-testid="scan-level-improve">
            <span className="text-[11px] text-neutral-400">{model.improve.label}</span>
            <span className="text-[14px] font-semibold text-white">{model.improve.value}</span>
          </p>
        )}
        <div className="mx-auto mt-2 max-w-[340px]">
          <CategoryRadar categories={own.categories} />
        </div>
        <p className="text-center text-[11px] text-neutral-500">
          Relleno: hoy.{hasBefore ? ' Línea discontinua: hace tres meses.' : ''} 100 es tu mejor marca de cada categoría.
        </p>
      </section>
      {model?.step && <Steps step={model.step} more={model.more ?? []} />}
      {model && (
        <p className="flex items-center gap-[7px] px-1 text-[12px] text-neutral-400" data-testid="scan-level-line">
          <LineIcon size={14} strokeWidth={2.25} className="shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">{model.line.text}</span>
        </p>
      )}
    </>
  );
}

function Tile({ value, label, note, tone = 'neutral' }: { value: string; label: ReactNode; note?: string; tone?: 'good' | 'warn' | 'neutral' }) {
  return (
    <div className="min-w-0 rounded-xl bg-white/[0.05] px-2 py-3 text-center">
      <p className="num text-base font-bold leading-tight text-white">{value}</p>
      {note && <p className={`mt-0.5 text-[11px] font-semibold ${tone === 'good' ? 'text-good' : tone === 'warn' ? 'text-warn' : 'text-neutral-400'}`}>{note}</p>}
      <p className="mt-0.5 text-[11px] leading-tight text-neutral-500">{label}</p>
    </div>
  );
}

/** Las cifras del mes y la constancia. */
function Month({ profile, history, stats, consistencyPct }: Pick<ScanLevelProps, 'profile' | 'history' | 'stats'> & { consistencyPct: number | null }) {
  const month = useMemo(() => computeMonthPlan(profile, history, new Date()), [profile, history]);
  const trend = rpeTrend(stats.rpeMedioSemana, stats.rpeMedio);
  const rpe = stats.rpeMedioSemana === null ? null : comma(stats.rpeMedioSemana.toFixed(1));
  return (
    <section className="rounded-2xl bg-white/[0.04] p-3" aria-label="Este mes" data-testid="scan-level-month">
      <p className="mb-2 text-[13px] font-bold text-white">Este mes</p>
      <div className="grid grid-cols-3 gap-2">
        <Tile value={month.pct === null ? '—' : `${month.done}/${month.planned}`} note={month.pct === null ? undefined : `${month.pct} %`} tone={month.pct !== null && month.pct >= 80 ? 'good' : month.pct !== null && month.pct < 60 ? 'warn' : 'neutral'} label="sesiones del plan" />
        <Tile value={stats.diasEntrenados === 0 ? '—' : `${stats.diasRx}/${stats.diasEntrenados}`} label={<>WODs <Term k="rx">Rx</Term> este mes</>} />
        <Tile value={rpe ?? '—'} note={trend === 'duro' ? 'más duro' : trend === 'suave' ? 'más suave' : trend === 'igual' ? 'igual' : undefined} tone={trend === 'duro' ? 'warn' : trend === 'suave' ? 'good' : 'neutral'} label={<><Term k="rpe">RPE</Term> semana</>} />
      </div>
      {consistencyPct !== null && <p className="mt-3 text-xs leading-relaxed text-neutral-400">Constancia: has entrenado el {consistencyPct} % de tus días de las últimas 8 semanas. Es un hábito, no cuenta en tu nivel.</p>}
    </section>
  );
}

/** El próximo test y cómo se programan: va con la referencia, porque son los tests de esas categorías. */
function NextTest(props: ScanLevelProps) {
  const { profile, history, todayIso, card } = props;
  const enabled = testPlanEnabled(profile);
  const test = enabled ? card?.model.test : null;
  // «Próximo test: Fran · lunes 7» se parte en título y resumen para que no se corte; el cuándo va dentro.
  const [head, what] = test ? test.text.split(': ') : ['Tests programados'];
  return (
    <Fold title={head} summary={test ? (what ?? (test.when || undefined)) : enabled ? undefined : 'apagados'}>
      {test?.when && <p className="mb-2 text-xs text-neutral-300">{what ? `${what} · ${test.when}` : test.when}</p>}
      <TestPlanCard profile={profile} history={history} todayIso={todayIso} onToggle={props.onToggleTests} />
      <ReferenceSources />
    </Fold>
  );
}

/** Lo que priorizaría el coach y cómo lee tus cinco áreas. */
function Coach(props: ScanLevelProps) {
  const { profile, history } = props;
  const diagnosis = useMemo(() => computeAthleteDiagnosis({ profile, history }), [profile, history]);
  return (
    <>
      <section className="rounded-2xl bg-white/[0.04] p-3" aria-label="Qué priorizaría el coach" data-testid="scan-level-priority">
        <p className="mb-2 flex items-baseline justify-between gap-2">
          <span className="text-[13px] font-bold text-white">Qué priorizaría el coach</span>
          {diagnosis.focus.length > 0 && <span className="num text-[11px] text-neutral-500">{diagnosis.focus.length}</span>}
        </p>
        <PriorityList diagnosis={diagnosis} />
      </section>
      <section className="rounded-2xl bg-white/[0.04] p-3" aria-label="Cómo lo lee el coach" data-testid="scan-level-reading">
        <p className="mb-2 text-[13px] font-bold text-white">Cómo lo lee el coach</p>
        <CoachReading profile={profile} diagnosis={diagnosis} onChange={props.onSaveProfile} onOpenProgramming={props.onOpenProgramming} />
      </section>
    </>
  );
}

type LevelTab = 'resumen' | 'categorias' | 'referencia' | 'coach';

const TABS: { id: LevelTab; label: string }[] = [
  { id: 'resumen', label: 'Resumen' },
  { id: 'categorias', label: 'Categorías' },
  { id: 'referencia', label: 'Referencia' },
  { id: 'coach', label: 'Coach' },
];

/**
 * El chip «Nivel» del Escáner, en cuatro vistas: «Resumen» (tu número, el radar, los saltos y el mes), «Categorías» (la nota de Rex y las ocho categorías con sus
 * últimos entrenos), «Referencia» (tu escalón frente a gente como tú y el próximo test) y «Coach» (qué priorizaría y cómo lo lee). Las marcas y el peso siguen
 * debajo de todas. Cada parte va protegida: si una se rompe, las otras y los botones siguen.
 */
export function ScanLevelPanel(props: ScanLevelProps) {
  const [tab, setTab] = useState<LevelTab>('resumen');
  const { profile, history } = props;
  const latest = [...props.bodyweightLog].sort((a, b) => a.date.localeCompare(b.date)).pop()?.kg;
  const consistencyPct = useMemo(() => props.card?.level.consistencyPct ?? computeLevel({ profile, history }).consistencyPct, [props.card, profile, history]);
  const button = 'flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/20 px-3 text-[13px] font-bold text-white transition-colors hover:bg-white/5';
  return (
    <div className="flex flex-col gap-3" data-testid="scan-level">
      <ChipTabs items={TABS} active={tab} onChange={setTab} label="Vistas del informe de nivel" />
      {tab === 'resumen' && (
        <>
          <PartGuard name="el resumen de tu nivel" fallback={fallback('Tu resumen')}>
            <Overview {...props} />
          </PartGuard>
          <PartGuard name="las cifras del mes" fallback={fallback('Las cifras del mes')}>
            <Month profile={profile} history={history} stats={props.stats} consistencyPct={consistencyPct} />
          </PartGuard>
        </>
      )}
      {tab === 'categorias' && (
        <PartGuard name="las categorías de tu nivel" fallback={fallback('Las categorías')}>
          <LevelNote {...props} />
          <LevelCategories profile={profile} history={history} onSaveScaling={props.onSaveScaling} />
        </PartGuard>
      )}
      {tab === 'referencia' && (
        <>
          <PartGuard name="la comparación por categorías" fallback={fallback('La comparación')}>
            <ReferenceSection profile={profile} history={history} todayIso={props.todayIso} onSaveProfile={props.onSaveProfile} onOpenMarks={props.onOpenMarks} onOpenBody={props.onOpenBody} />
          </PartGuard>
          <PartGuard name="el próximo test" fallback={fallback('El próximo test')}>
            <NextTest {...props} />
          </PartGuard>
        </>
      )}
      {tab === 'coach' && (
        <PartGuard name="la lectura del coach" fallback={fallback('La lectura del coach')}>
          <Coach {...props} />
        </PartGuard>
      )}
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
