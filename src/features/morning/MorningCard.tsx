import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, ArrowRight, Bell, Brain, Check, Equal, Flame, Frown, HeartPulse, Meh, Minus, Moon, Plus, Shield, ShieldCheck, Smile, Sun, TrendingDown, TrendingUp } from 'lucide-react';
import { athleteRepository } from '../../data/athlete/athleteRepository';
import type { HabitTag, PainArea, SoreLevelNum, SoreZoneId } from '../../data/athlete/types';
import { formatSleep, HABIT_LABEL, HABIT_ORDER, SLEEP_OK_FROM } from '../../engine/habits';
import { suggestSoreAreas, zonesOfArea } from '../../engine/soreSuggestions';
import { hasAnyAnswer, answersFromCheck, type CardAnswers, type MorningIcon, type MorningLine, type MorningTone } from '../../engine/morningCheckIn';
import { getActivePainFlags, PAIN_AREA_AVOID_TEXT, PAIN_AREA_LABEL, PAIN_DURATION_LABEL, type NewPain, type PainDuration, type PainFollowUp } from '../../engine/painFlags';
import type { CheckInOverall } from '../../engine/readiness';
import { getReadinessCheckForDate } from '../../engine/readiness';
import { toLocalIsoDate } from '../../engine/periodization';
import { recoveryColor } from '../dashboard/RecoveryCard';
import { ACCENT as EFFORT } from '../dashboard/StrainRing';
import { BodyMap, SORE_COLOR } from './BodyMap';
import { HrvInputs } from './HrvInputs';
import { StrapConnection, StrapStatus, StrapTag, useStrap } from './Strap';
import { fillFromNight, usedStrap, withStrapNights, type StrapNight } from '../../engine/strapNights';
import { hrvLogWith } from '../../engine/hrv';
import type { HrvHistoryEntry } from '../../data/athlete/types';
import { DayLightPill } from '../shell/DayLightPill';
import { LightChoice } from '../shell/LightChoice';
import { applyDayChoice, commitMorning, previewMorning, type MorningResult } from './morningCommit';

const GOOD = 'rgb(var(--c-state-good))';
const MID = 'rgb(var(--c-state-mid))';
const LOW = 'rgb(var(--c-state-low))';
const SLEEP = 'rgb(var(--c-sleep))';
const DEFAULT_HOURS = 7.5;

const OVERALL: { value: CheckInOverall; label: string; Icon: typeof Smile; color: string }[] = [
  { value: 'bien', label: 'Bien', Icon: Smile, color: GOOD },
  { value: 'normal', label: 'Normal', Icon: Meh, color: MID },
  { value: 'mal', label: 'Mal', Icon: Frown, color: LOW },
];

const PAIN_AREAS = Object.keys(PAIN_AREA_LABEL) as PainArea[];
const PAIN_DURATIONS = Object.keys(PAIN_DURATION_LABEL) as PainDuration[];

const FOLLOW_UP: { value: PainFollowUp; label: string }[] = [
  { value: 'sigue', label: 'Sigue' },
  { value: 'mejor', label: 'Mejor' },
  { value: 'paso', label: 'Ya pasó' },
];

const TONE_COLOR: Record<MorningTone, string> = { good: GOOD, mid: MID, warn: MID, bad: LOW, sleep: SLEEP, info: EFFORT, neutral: 'rgb(var(--c-n-400))' };
const LINE_ICON: Record<MorningIcon, typeof Check> = {
  'trend-up': TrendingUp,
  'trend-down': TrendingDown,
  equal: Equal,
  moon: Moon,
  shield: Shield,
  'shield-check': ShieldCheck,
  flame: Flame,
  brain: Brain,
  heart: HeartPulse,
  bell: Bell,
  check: Check,
};

const DAY_FORMAT = new Intl.DateTimeFormat('es', { weekday: 'short', day: 'numeric', month: 'short' });
const greeting = () => {
  const h = new Date().getHours();
  return h < 14 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches';
};

const LABEL = 'text-[11px] font-semibold uppercase tracking-[0.1em] text-neutral-500';

function Section({ icon, label, color, aside, children, className = '' }: { icon: ReactNode; label: string; color?: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3 py-3 ${className}`} aria-label={label}>
      <p className={`mb-2 flex items-center gap-1.5 ${LABEL}`} style={color ? { color } : undefined}>
        {icon}
        {label}
        {aside && <span className="ml-auto text-[11px] font-normal normal-case tracking-normal text-neutral-500">{aside}</span>}
      </p>
      {children}
    </section>
  );
}

function RoundButton({ onClick, label, children, small }: { onClick: () => void; label: string; children: ReactNode; small?: boolean }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      className={`flex shrink-0 items-center justify-center rounded-full border border-white/10 text-neutral-300 transition-colors hover:bg-white/5 ${small ? 'h-[30px] w-[30px]' : 'h-[34px] w-[34px]'}`}
    >
      {children}
    </button>
  );
}

/** Cinco tramos que se rellenan hasta el elegido (0 = muy bajo … 4 = muy alto). */
function Scale({ label, words, value, onChange }: { label: string; words: string[]; value: number | undefined; onChange: (v: number) => void }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-[13px] font-semibold text-neutral-100">{label}</span>
        <span className="text-[11.5px] text-neutral-500">{value === undefined ? '—' : words[value]}</span>
      </div>
      <div className="flex gap-1" role="radiogroup" aria-label={label}>
        {words.map((w, i) => (
          <button
            key={w}
            role="radio"
            aria-checked={value === i}
            aria-label={w}
            onClick={() => onChange(i)}
            className={`h-[22px] flex-1 rounded-md transition-colors duration-200 ${value !== undefined && i <= value ? 'bg-neutral-200' : 'bg-white/[0.07]'}`}
          />
        ))}
      </div>
    </div>
  );
}

function Ring({ readiness, target }: { readiness: number | null; target: { low: number; high: number } | null }) {
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setFilled(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const R_OUT = 50;
  const R_IN = 34;
  const circ = (r: number) => 2 * Math.PI * r;
  const tint = readiness !== null ? recoveryColor(readiness) : 'rgb(var(--c-n-600))';
  const arc = (r: number, from: number, to: number) => ({ strokeDasharray: `${filled ? ((to - from) / 100) * circ(r) : 0} ${circ(r)}`, strokeDashoffset: -((from / 100) * circ(r)) });
  const slide = 'transition-[stroke-dasharray] duration-[900ms] ease-out motion-reduce:transition-none';
  return (
    <div className="relative mx-auto h-[128px] w-[128px]">
      <svg viewBox="0 0 120 120" className="h-full w-full" role="img" aria-label={`Preparación ${readiness ?? 'sin datos'}${target ? `, objetivo de esfuerzo ${target.low} a ${target.high}` : ''}`}>
        <g transform="rotate(-90 60 60)">
          <circle cx="60" cy="60" r={R_OUT} fill="none" strokeWidth={9} className="stroke-white/[0.07]" />
          {target && <circle cx="60" cy="60" r={R_OUT} fill="none" strokeWidth={9} strokeLinecap="round" style={{ stroke: EFFORT, ...arc(R_OUT, target.low, target.high) }} className={slide} />}
          <circle cx="60" cy="60" r={R_IN} fill="none" strokeWidth={9} className="stroke-white/[0.07]" />
          {readiness !== null && <circle cx="60" cy="60" r={R_IN} fill="none" strokeWidth={9} strokeLinecap="round" style={{ stroke: tint, ...arc(R_IN, 0, readiness) }} className={slide} />}
        </g>
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="num text-2xl font-semibold leading-none" style={{ color: tint }}>
          {readiness ?? '—'}
          {readiness !== null && <span className="text-[0.55em] font-medium">%</span>}
        </span>
      </div>
    </div>
  );
}

function Lines({ title, lines }: { title: string; lines: MorningLine[] }) {
  if (lines.length === 0) return null;
  return (
    <div>
      <p className={`mb-2 ${LABEL}`}>{title}</p>
      <ul className="flex flex-col gap-2">
        {lines.map((l) => {
          const Icon = LINE_ICON[l.icon];
          return (
            <li key={l.text} className="flex items-start gap-2.5 text-[13px] leading-snug text-neutral-200">
              <Icon size={15} strokeWidth={2.25} className="mt-px shrink-0" style={{ color: TONE_COLOR[l.tone] }} aria-hidden="true" />
              <span>{l.text}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

interface MorningCardProps {
  /** `auto`: salta al abrir la app (la pregunta de la mañana); `edit`: se abre desde la pestaña Preparación para corregir. */
  mode: 'auto' | 'edit';
  /** Cierra la tarjeta. `changed` = si se guardó algo (hay que refrescar lo que enseñan las pestañas). */
  onClose: (changed: boolean) => void;
}

/**
 * La tarjeta de la mañana: una sola pantalla compacta con todo lo que el coach necesita saber de hoy — cómo amaneces, cómo
 * siguen tus molestias, sueño, agujetas por zona, estrés, motivación, HRV y pulso en reposo — y, al terminar, los anillos del día y la
 * lista honesta de qué cambia hoy y qué solo se apunta. Sale al abrir la app cada día (también en descanso) y "Más tarde" la
 * deja como una pastilla en el Resumen.
 */
export function MorningCard({ mode, onClose }: MorningCardProps) {
  const todayIso = useMemo(() => toLocalIsoDate(new Date()), []);
  const profile = useMemo(() => athleteRepository.getProfile(), []);
  const history = useMemo(() => athleteRepository.getHistory(), []);
  const activeFlags = useMemo(() => getActivePainFlags(profile.painFlags, todayIso), [profile.painFlags, todayIso]);

  const [answers, setAnswers] = useState<CardAnswers>(() => answersFromCheck(getReadinessCheckForDate(profile.readinessLog, todayIso)));
  const [followUps, setFollowUps] = useState<Record<string, PainFollowUp>>({});
  /** Las molestias nuevas que se están contando hoy: zona → cuánto crees que va a durar. Se guardan con el check-in. */
  const [newPains, setNewPains] = useState<Partial<Record<PainArea, PainDuration>>>({});
  /** Se ha pedido «Añadir molestia»: las zonas solo se enseñan entonces. */
  const [addingPain, setAddingPain] = useState(false);
  const painOpen = addingPain || Object.keys(newPains).length > 0;
  const [result, setResult] = useState<MorningResult | null>(null);
  const [committed, setCommitted] = useState(false);
  /** El HRV de días anteriores cargado a mano: se recalcula el rango en cuanto se guarda. */
  const [hrvHistory, setHrvHistory] = useState<HrvHistoryEntry[] | undefined>(profile.hrvHistory);
  const hrvLog = useMemo(() => hrvLogWith(profile.readinessLog, hrvHistory) ?? [], [profile.readinessLog, hrvHistory]);

  const patch = (p: Partial<CardAnswers>) => setAnswers((a) => ({ ...a, ...p }));
  /** Las veces que la pulsera ha rellenado la tarjeta: los campos de HRV se vuelven a montar con lo nuevo. */
  const [fills, setFills] = useState(0);
  const strap = useStrap(todayIso, applyNights, usedStrap(profile));
  const night = strap.state.status === 'ok' ? strap.state.night : null;
  /** Rellena lo que falte con la noche de hoy y guarda las anteriores para el rango de HRV. */
  function applyNights(nights: StrapNight[]) {
    const current = athleteRepository.getProfile();
    const history = withStrapNights(current.hrvHistory, nights, todayIso);
    if (history !== current.hrvHistory) {
      athleteRepository.saveProfile({ ...current, hrvHistory: history });
      setHrvHistory(history);
    }
    const today = nights.find((n) => n.date === todayIso);
    if (!today) return;
    setAnswers((a) => fillFromNight(a, today));
    setFills((n) => n + 1);
  }
  const answered = hasAnyAnswer(answers) || Object.keys(followUps).length > 0 || Object.keys(newPains).length > 0;
  /** Cómo quedaría el día con lo contado hasta ahora (la barra de arriba); null mientras no haya nada contestado. */
  const preview = useMemo(() => (hasAnyAnswer(answers) ? previewMorning(answers, history, todayIso) : null), [answers, history, todayIso]);
  /** Las zonas que se esperan cargadas por el entreno de ayer, mientras no estén ya marcadas. */
  const sorePicks = useMemo(() => suggestSoreAreas(history, todayIso).filter((s) => !zonesOfArea(s.area).some((z) => answers.soreZones?.[z])), [history, todayIso, answers.soreZones]);
  const close = () => onClose(committed);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose(committed);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [committed, onClose]);

  function save(next: CardAnswers) {
    setResult(commitMorning(next, followUps, history, todayIso, (Object.entries(newPains) as [PainArea, PainDuration][]).map(([area, duration]): NewPain => ({ area, duration }))));
    setCommitted(true);
  }

  /** Tocar una zona de molestia: se marca (con «1-2 semanas» por defecto) o se desmarca. */
  function togglePain(area: PainArea) {
    setNewPains((p) => {
      const { [area]: was, ...rest } = p;
      return was ? rest : { ...p, [area]: 'semanas' };
    });
  }

  function stepHours(delta: number) {
    setAnswers((a) => ({ ...a, hours: Math.min(12, Math.max(3, (a.hours ?? DEFAULT_HOURS) + delta)) }));
  }
  function toggleHabit(tag: HabitTag) {
    setAnswers((a) => {
      const current = a.habits ?? [];
      return { ...a, habits: current.includes(tag) ? current.filter((h) => h !== tag) : [...current, tag] };
    });
  }
  /** Una zona sugerida: se marca como agujetas leves (después se cambia a fuertes tocándola en el muñeco). */
  function pickArea(area: Parameters<typeof zonesOfArea>[0]) {
    setAnswers((a) => ({ ...a, soreZones: { ...(a.soreZones ?? {}), ...Object.fromEntries(zonesOfArea(area).map((z) => [z, 1 as SoreLevelNum])) } }));
  }
  /** Tocar una zona: sin agujetas → leves → fuertes → sin agujetas. */
  function cycleZone(id: SoreZoneId) {
    setAnswers((a) => {
      const zones = { ...(a.soreZones ?? {}) };
      const next = (((zones[id] ?? 0) + 1) % 3) as 0 | SoreLevelNum;
      if (next === 0) delete zones[id];
      else zones[id] = next;
      return { ...a, soreZones: zones };
    });
  }

  const dateLabel = DAY_FORMAT.format(new Date()).replace(/\./g, '');

  return (
    <div role="dialog" aria-modal="true" aria-label="Tu mañana" className="fixed inset-0 z-[60] overflow-y-auto bg-brand-bg">
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col px-4 pb-4 pt-5">
        {result ? (
          <div className="animate-section-in flex flex-1 flex-col gap-5 motion-reduce:animate-none">
            <div className="pt-2">
              <Ring readiness={result.readiness} target={result.target} />
              <p className={`mt-2 text-center ${LABEL}`} style={{ color: result.readiness !== null ? recoveryColor(result.readiness) : undefined }}>
                Preparación
              </p>
              {result.light && <DayLightPill light={result.light} className="mt-3" />}
              <p className="mt-1 text-center text-[13px]">
                {result.target ? (
                  <>
                    <span className={LABEL} style={{ color: EFFORT }}>
                      Objetivo de esfuerzo
                    </span>{' '}
                    <b className="num text-[15px] font-semibold" style={{ color: EFFORT }}>
                      {result.target.low}–{result.target.high}
                    </b>
                  </>
                ) : result.day === 'rest' ? (
                  <span className="text-neutral-400">Hoy descansas. Descansar bien suma para mañana.</span>
                ) : null}
              </p>
            </div>
            {result.choose && result.light && <LightChoice light={result.light} {...result.choose} onApply={(choice) => setResult(applyDayChoice(choice, result, history, todayIso))} />}
            <Lines title="Lo que cambia hoy" lines={result.changes} />
            <Lines title="Solo lo apunto" lines={result.notes} />
            <div className="mt-auto flex flex-col gap-1 pt-2">
              <button onClick={close} className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-brand-orange text-[15px] font-semibold text-black shadow-md shadow-brand-orange/20 transition-colors hover:bg-brand-orange-dark">
                Empezar el día <ArrowRight size={16} aria-hidden="true" />
              </button>
              <button onClick={() => setResult(null)} className="py-2 text-[12.5px] text-neutral-500 transition-colors hover:text-white">
                Editar respuestas
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col gap-2">
            <div className="flex items-baseline justify-between px-0.5">
              <h1 className="text-xl font-semibold tracking-tight text-white">{mode === 'edit' ? 'Tu check-in de hoy' : greeting()}</h1>
              <div className="flex items-baseline gap-3">
                <span className="text-[11.5px] text-neutral-500">{dateLabel}</span>
                <button onClick={close} className="text-[12.5px] text-neutral-500 transition-colors hover:text-white">
                  {mode === 'edit' ? 'Cancelar' : 'Más tarde'}
                </button>
              </div>
            </div>

            <StrapStatus strap={strap} />

            <div className="sticky top-0 z-10 -mx-1 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-brand-bg/95 px-3 py-2 backdrop-blur" data-testid="morning-live" aria-live="polite">
              {preview && preview.readiness !== null ? (
                <>
                  <p className="text-[13px] text-neutral-300">
                    Preparación{' '}
                    <b className="num text-base font-semibold" style={{ color: recoveryColor(preview.readiness) }}>
                      {preview.readiness}%
                    </b>
                  </p>
                  {preview.light && <DayLightPill light={preview.light} />}
                </>
              ) : (
                <p className="text-[12.5px] text-neutral-400">{preview ? 'Con esto aún no hay nota. Sigue contando.' : 'Cuéntame cómo estás y te digo cómo queda tu día.'}</p>
              )}
            </div>

            <Section icon={<Sun size={13} aria-hidden="true" />} label="Cómo amaneces" color="rgb(var(--c-brand-gold))">
              <div className="flex gap-2">
                {OVERALL.map(({ value, label, Icon, color }) => {
                  const on = answers.overall === value;
                  return (
                    <button
                      key={value}
                      onClick={() => patch({ overall: on ? null : value })}
                      aria-pressed={on}
                      className={`flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border text-[13px] font-medium transition-colors duration-200 ${on ? 'bg-white/[0.07] text-white' : 'border-white/10 text-neutral-300 hover:bg-white/5'}`}
                      style={on ? { borderColor: color } : undefined}
                    >
                      <Icon size={19} strokeWidth={2} style={{ color }} aria-hidden="true" />
                      {label}
                    </button>
                  );
                })}
              </div>
              {answers.overall === 'bien' && (
                <button
                  onClick={() => save(answers)}
                  className="animate-section-in mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl text-[13px] font-semibold motion-reduce:animate-none"
                  style={{ backgroundColor: 'rgb(var(--c-state-good) / 0.14)', color: GOOD }}
                >
                  Todo bien, empezar el día <ArrowRight size={14} aria-hidden="true" />
                </button>
              )}
            </Section>


            <Section icon={<Moon size={13} aria-hidden="true" />} label="Sueño" color={SLEEP} aside={answers.hours === undefined ? undefined : night && answers.hours === night.sleepHours ? <StrapTag /> : answers.hours >= SLEEP_OK_FROM ? 'Ideal' : `Menos de ${SLEEP_OK_FROM} h`}>
              <div className="flex items-center justify-between gap-2">
                <RoundButton onClick={() => stepHours(-0.5)} label="Menos horas">
                  <Minus size={15} />
                </RoundButton>
                <span className="num min-w-[4.75rem] text-center text-2xl font-semibold leading-none" style={{ color: answers.hours === undefined ? 'rgb(var(--c-white) / 0.3)' : 'rgb(var(--c-white))' }}>
                  {formatSleep(answers.hours ?? DEFAULT_HOURS)}
                </span>
                <RoundButton onClick={() => stepHours(0.5)} label="Más horas">
                  <Plus size={15} />
                </RoundButton>
                <span className="mx-0.5 h-7 w-px bg-white/10" aria-hidden="true" />
                <div className="flex gap-px" role="radiogroup" aria-label="Calidad del sueño">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} role="radio" aria-checked={answers.quality === n} aria-label={`${n} de 5`} onClick={() => patch({ quality: n })} className="flex p-0.5" style={{ color: answers.quality !== undefined && n <= answers.quality ? SLEEP : 'rgb(var(--c-white) / 0.2)' }}>
                      <Moon size={18} fill={answers.quality !== undefined && n <= answers.quality ? 'currentColor' : 'none'} strokeWidth={2} />
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-2.5 border-t border-white/[0.07] pt-2.5">
                <p className="mb-1.5 text-[11px] text-neutral-500">Ayer y anoche</p>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Hábitos de ayer y de anoche">
                  {HABIT_ORDER.map((tag) => {
                    const on = answers.habits?.includes(tag) ?? false;
                    return (
                      <button key={tag} onClick={() => toggleHabit(tag)} aria-pressed={on} className={`rounded-full border px-2.5 py-1 text-[12px] font-medium transition-colors duration-200 ${on ? 'border-transparent text-black' : 'border-white/10 text-neutral-300 hover:bg-white/5'}`} style={on ? { backgroundColor: SLEEP } : undefined}>
                        {HABIT_LABEL[tag]}
                      </button>
                    );
                  })}
                </div>
              </div>
            </Section>

            <section className="rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3 py-3" aria-label="HRV y pulso">
              <HrvInputs
                key={fills}
                hrv={answers.hrv}
                hr={answers.restingHr}
                log={hrvLog}
                todayIso={todayIso}
                // Con la pulsera conectada, lo que corrijas sigue contando como suyo.
                onChange={(p) => patch(strap.connected ? { ...p, hrvSource: 'pulsera' } : p)}
                onHistoryChange={setHrvHistory}
                strap={strap.connected}
                fromStrap={night !== null && night.hrv !== undefined && answers.hrv === night.hrv}
              />
            </section>
            {!strap.lost && <StrapConnection strap={strap} />}

            {sorePicks.length > 0 && (
              <section className="rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3 py-2.5" aria-label="Agujetas sugeridas" data-testid="sore-picks">
                <p className="mb-1.5 text-[11px] text-neutral-500">Por tu entreno, ¿te notas algo en…?</p>
                <div className="flex flex-wrap gap-1.5">
                  {sorePicks.map((s) => (
                    <button key={s.area} onClick={() => pickArea(s.area)} className="rounded-full border px-3 py-1.5 text-[12.5px] font-medium text-neutral-100 transition-colors hover:bg-white/5" style={{ borderColor: 'rgb(var(--c-state-mid) / 0.5)' }}>
                      {s.label} <span className="font-normal text-neutral-400">· {s.why}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            <div className="flex gap-2">
              <Section icon={<Flame size={13} aria-hidden="true" />} label="Agujetas" color={MID} className="flex w-[148px] shrink-0 flex-col items-center !px-2">
                <BodyMap zones={answers.soreZones ?? {}} onCycle={cycleZone} />
                <p className="mt-1.5 flex gap-2.5 text-[11px] text-neutral-500">
                  <span>
                    <span style={{ color: SORE_COLOR[1] }}>●</span> leves
                  </span>
                  <span>
                    <span style={{ color: SORE_COLOR[2] }}>●</span> fuertes
                  </span>
                </p>
                <p className="mt-0.5 text-[11px] text-neutral-500">músculo cansado</p>
              </Section>
              <Section icon={<Brain size={13} aria-hidden="true" />} label="Energía y mente" className="flex min-w-0 flex-1 flex-col justify-between gap-2.5">
                <Scale label="Energía" words={['Muy baja', 'Baja', 'Media', 'Alta', 'Muy alta']} value={answers.energy} onChange={(v) => patch({ energy: v })} />
                <Scale label="Estrés" words={['Muy bajo', 'Bajo', 'Medio', 'Alto', 'Muy alto']} value={answers.stress} onChange={(v) => patch({ stress: v })} />
                <Scale label="Motivación" words={['Muy baja', 'Baja', 'Media', 'Alta', 'Muy alta']} value={answers.motivation} onChange={(v) => patch({ motivation: v })} />
              </Section>
            </div>

            {/* Todo lo que duele, en un solo sitio y pegado a las agujetas: lo que ya estaba abierto y, al pedirlo, una molestia nueva. */}
            <section className="rounded-2xl border bg-white/[0.03] px-3 py-2.5" style={{ borderColor: 'rgb(var(--c-state-mid) / 0.4)' }} aria-label="Molestias y lesiones" data-testid="new-pains">
              {activeFlags.length === 0 && !painOpen ? (
                <div className="flex items-center gap-3">
                  <p className="flex-1 text-[13px] font-medium text-neutral-100">
                    ¿Te duele algo? <span className="text-[11px] font-normal text-neutral-500">(no agujetas)</span>
                  </p>
                  <button onClick={() => setAddingPain(true)} className="flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-[12.5px] font-medium text-neutral-200 hover:bg-white/5" data-testid="add-pain">
                    <Plus size={13} aria-hidden="true" />
                    Añadir
                  </button>
                </div>
              ) : (
                <>
                  <p className={`flex items-center gap-1.5 ${LABEL}`} style={{ color: MID }}>
                    <AlertTriangle size={12} aria-hidden="true" />
                    Molestias
                  </p>
                  <p className="mb-2 mt-0.5 text-[11px] text-neutral-500">Dolor que cambia tu sesión, no agujetas.</p>
                  {activeFlags.map((flag) => (
                    <div key={flag.id} className="mb-2.5" data-testid={`pain-open-${flag.area}`}>
                      <p className="mb-1.5 text-[13px] font-semibold text-neutral-100">
                        {PAIN_AREA_LABEL[flag.area]} <span className="text-[11px] font-normal text-neutral-500">¿cómo sigue?</span>
                      </p>
                      <div className="flex gap-1.5" role="radiogroup" aria-label={`¿Cómo sigue ${PAIN_AREA_LABEL[flag.area].toLowerCase()}?`}>
                        {FOLLOW_UP.map(({ value, label }) => {
                          const on = followUps[flag.id] === value;
                          return (
                            <button
                              key={value}
                              role="radio"
                              aria-checked={on}
                              onClick={() =>
                                setFollowUps((f) => {
                                  const next = { ...f };
                                  if (on) delete next[flag.id];
                                  else next[flag.id] = value;
                                  return next;
                                })
                              }
                              className={`h-[34px] flex-1 rounded-full border px-1 text-[12.5px] font-medium transition-colors duration-200 ${on ? 'font-semibold text-black' : 'border-white/10 text-neutral-400 hover:text-white'}`}
                              style={on ? { backgroundColor: MID, borderColor: MID } : undefined}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                  {painOpen ? (
                    <div className={activeFlags.length > 0 ? 'border-t border-white/[0.07] pt-2.5' : ''}>
                      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Dónde te duele">
                        {PAIN_AREAS.filter((area) => !activeFlags.some((f) => f.area === area)).map((area) => {
                          const on = newPains[area] !== undefined;
                          return (
                            <button key={area} onClick={() => togglePain(area)} aria-pressed={on} data-testid={`new-pain-${area}`} className={`rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition-colors ${on ? 'border-transparent text-black' : 'border-white/10 text-neutral-300 hover:bg-white/5'}`} style={on ? { backgroundColor: LOW } : undefined}>
                              {PAIN_AREA_LABEL[area]}
                            </button>
                          );
                        })}
                      </div>
                      {(Object.entries(newPains) as [PainArea, PainDuration][]).map(([area, duration]) => (
                        <div key={area} className="mt-2.5" data-testid={`new-pain-detail-${area}`}>
                          <p className="mb-1.5 text-[11px] text-neutral-400">{PAIN_AREA_LABEL[area]}: ¿cuánto crees que durará?</p>
                          <div className="flex gap-1.5" role="radiogroup" aria-label={`Duración de la molestia de ${PAIN_AREA_LABEL[area].toLowerCase()}`}>
                            {PAIN_DURATIONS.map((d) => (
                              <button key={d} role="radio" aria-checked={duration === d} onClick={() => setNewPains((p) => ({ ...p, [area]: d }))} className={`flex-1 rounded-full border px-1 py-1.5 text-[12px] font-medium transition-colors ${duration === d ? 'border-white bg-white text-brand-bg' : 'border-white/10 text-neutral-300 hover:bg-white/5'}`}>
                                {PAIN_DURATION_LABEL[d]}
                              </button>
                            ))}
                          </div>
                          <p className="mt-1.5 text-[11px]" style={{ color: MID }}>
                            Evitaré {PAIN_AREA_AVOID_TEXT[area]}.
                          </p>
                        </div>
                      ))}
                      <button
                        onClick={() => {
                          setAddingPain(false);
                          setNewPains({});
                        }}
                        className="mt-2 text-[11px] text-neutral-500 underline underline-offset-4"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    PAIN_AREAS.some((area) => !activeFlags.some((f) => f.area === area)) && (
                      <button onClick={() => setAddingPain(true)} className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/20 py-2 text-[12.5px] font-medium text-neutral-300 hover:bg-white/5" data-testid="add-pain">
                        <Plus size={13} aria-hidden="true" />
                        Añadir molestia
                      </button>
                    )
                  )}
                </>
              )}
            </section>

            <div className="mt-auto pt-2">
              {answered ? (
                <button onClick={() => save(answers)} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand-orange text-[15px] font-semibold text-black shadow-md shadow-brand-orange/20 transition-colors hover:bg-brand-orange-dark">
                  Ver mi día <ArrowRight size={16} aria-hidden="true" />
                </button>
              ) : (
                <button onClick={close} className="flex h-12 w-full items-center justify-center rounded-2xl border border-white/10 text-[15px] font-medium text-neutral-300 transition-colors hover:bg-white/5">
                  {mode === 'edit' ? 'Cerrar' : 'Más tarde'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
