import { Component, type ReactNode } from 'react';
import { BedDouble, ChevronRight, Dumbbell, Leaf, Play, Trophy, type LucideIcon } from 'lucide-react';
import { RECOVERY_BONUS } from '../../engine/energyBonus';
import type { SessionCardModel } from './sessionCardModel';
import type { EnergyItem } from './dayEnergy';
import { MiniCard, type MiniTone } from './MiniCard';

/** Si pintar la tarjeta fallara (un dato guardado inesperado), en su sitio queda una fila sencilla y el resto del Resumen sigue funcionando. */
class CardGuard extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error) {
    console.error('La tarjeta de sesión no se pudo pintar:', error);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

interface SessionCardProps {
  model: SessionCardModel;
  /** Lo que la sesión restará de energía y su duración; da la línea pequeña de la sesión por hacer. */
  energy?: EnergyItem;
  onOpenPlan: () => void;
  onOpenDone: () => void;
  /** Hay otra cosa más urgente por delante (el check-in): la sesión por hacer no lleva el botón de empezar. */
  quiet?: boolean;
  /** «Hoy no la hago»: solo la sesión de recuperación activa la lleva; la quita de «Tu día» sin marcar el día como descanso. */
  onSkip?: () => void;
  /** «Hacerla»: recupera la sesión apartada y lleva a ella. */
  onRecover?: () => void;
  /** El aro del esfuerzo ya enseña «previsto ~N»: la tarjeta no lo repite. */
  plannedInRing?: boolean;
}

const ICON: Record<SessionCardModel['kind'], LucideIcon> = { pending: Dumbbell, skipped: Dumbbell, done: Dumbbell, rest: BedDouble, compete: Trophy, program: Dumbbell, empty: Dumbbell, missing: Dumbbell };
const TONE: Record<SessionCardModel['kind'], MiniTone> = { pending: 'fuerza', skipped: 'descanso', done: 'fuerza', rest: 'descanso', compete: 'coach', program: 'fuerza', empty: 'descanso', missing: 'descanso' };

/**
 * La sesión del día como una minitarjeta igual que las demás de «Tu día». Antes de hacerla lleva lo previsto («~38 previsto», discontinuo) y el
 * botón de empezar; al hacerla, el mismo sitio pasa a mostrar lo hecho. Toda la tarjeta se toca: abre la sesión (o lo que hiciste).
 */
export function SessionCard(props: SessionCardProps) {
  const open = props.model.action === 'done' ? props.onOpenDone : props.model.action === 'plan' ? props.onOpenPlan : undefined;
  return (
    <CardGuard
      key={`${props.model.kind}-${props.model.title}`}
      fallback={
        <button onClick={open} className="day-card w-full px-[13px] py-3 text-left text-[13px] font-semibold text-white" data-testid="session-card" data-kind="fallback">
          Tu sesión · toca para verla
        </button>
      }
    >
      {props.model.kind === 'skipped' ? <SkippedMini model={props.model} open={open} onRecover={props.onRecover} /> : <SessionMini {...props} open={open} />}
    </CardGuard>
  );
}

/**
 * La sesión que no vas a hacer: la misma fila que las demás minitarjetas, apagada, con una banda oblicua en el hueco entre el nombre y el play. Tocar la
 * fila la enseña; el play la recupera.
 */
function SkippedMini({ model, open, onRecover }: { model: SessionCardModel; open?: () => void; onRecover?: () => void }) {
  const main = model.figures[0];
  // Del levantamiento principal, el peso y sus repeticiones; si la sesión es solo WOD, su formato.
  const detail = main ? (main.kind === 'wod' ? main.label : `${main.value} · ${main.label.split(' · ')[0]}`) : undefined;
  return (
    <div className="relative flex items-center gap-3 overflow-hidden rounded-2xl bg-white/[0.05] p-2.5" data-testid="session-card" data-kind="skipped">
      <button type="button" onClick={open} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl text-left transition-colors hover:bg-white/[0.04]">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-white/10 text-neutral-500" aria-hidden="true">
          <Dumbbell size={18} strokeWidth={2.25} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate pr-4 text-sm font-semibold leading-tight text-neutral-400">{model.title}</span>
          {detail && <span className="mt-0.5 block truncate pr-7 text-xs leading-tight text-neutral-500">{detail}</span>}
        </span>
      </button>
      <span
        className="pointer-events-none absolute right-[3px] top-1/2 flex h-[18px] w-[130px] items-center justify-center whitespace-nowrap bg-warn text-[9px] font-bold uppercase tracking-wide text-brand-bg"
        style={{ transform: 'translateY(-50%) rotate(-60deg)' }}
        data-testid="skipped-band"
      >
        {model.moved ? 'Mañana' : 'No hecha'}
      </span>
      {onRecover && (
        <button
          type="button"
          onClick={onRecover}
          aria-label={model.moved ? 'Hacerla hoy' : 'Hacerla'}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[1.5px] border-brand-orange text-brand-orange transition-colors hover:bg-brand-orange/10"
          data-testid="session-recover"
        >
          <Play size={15} strokeWidth={2.5} fill="currentColor" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

function SessionMini({ model, energy, open, quiet, onSkip, plannedInRing }: SessionCardProps & { open?: () => void }) {
  const pending = model.kind === 'pending';
  const recovery = pending && model.recovery === true;
  const { effort, line } = model;
  const minutes = energy && !energy.done && energy.minutes > 0 ? `${energy.minutes} min · RPE ~${String(energy.rpe).replace('.', ',')}` : undefined;
  // Un aviso del coach («sesión ajustada») pesa más que los minutos; si no, los minutos y el RPE; si no, lo que diga el modelo.
  const subtitle = recovery ? `Opcional${energy && energy.minutes > 0 ? ` · ${energy.minutes} min` : ''}` : pending ? (line?.warn ? line.text : minutes ?? line?.text) : model.meta ?? line?.text;
  // La recuperación activa devuelve energía en vez de gastarla: el chip dice cuánto (verde, discontinuo mientras no se hace).
  const chip = recovery ? (
    <span className="num inline-flex h-7 items-center whitespace-nowrap rounded-md border border-dashed border-good/50 px-2 text-xs font-semibold text-good" data-testid="session-effort">
      +{RECOVERY_BONUS} % previsto
    </span>
  ) : effort && !(effort.planned && plannedInRing) ? (
    <span
      className={`num inline-flex h-7 items-center whitespace-nowrap rounded-md px-2 text-xs font-semibold ${effort.planned ? 'border border-dashed border-white/30 text-neutral-200' : 'bg-white/10 text-white'} ${effort.over ? 'text-warn' : ''}`}
      data-testid="session-effort"
    >
      {effort.planned ? `~${effort.value} ${effort.over ? 'se pasa' : 'previsto'}` : `${effort.value} · ${effort.label}`}
    </span>
  ) : undefined;
  const trailing =
    pending && !quiet ? (
      <span
        className={`flex h-9 w-9 items-center justify-center rounded-full ${recovery ? 'border-[1.5px] border-good/60 text-good' : 'bg-brand-orange text-black'}`}
        data-testid="session-start"
        aria-hidden="true"
      >
        <Play size={15} strokeWidth={2.5} fill="currentColor" />
      </span>
    ) : open ? (
      <ChevronRight size={16} className="text-neutral-600" aria-hidden="true" />
    ) : undefined;
  return (
    <MiniCard
      icon={recovery ? Leaf : ICON[model.kind]}
      tone={recovery ? 'movilidad' : TONE[model.kind]}
      title={model.title.replace(/^Hoy: /, '')}
      subtitle={subtitle}
      chip={chip}
      trailing={trailing}
      onOpen={open}
      testId="session-card"
      wrap
      kind={model.kind}
      muted={model.kind === 'missing' || model.kind === 'empty'}
    >
      {recovery && onSkip ? (
        <button type="button" onClick={onSkip} className="-mb-1 min-h-8 w-full text-right text-[13px] font-medium text-neutral-400 transition-colors hover:text-white" data-testid="skip-recovery">
          Hoy no la hago
        </button>
      ) : undefined}
    </MiniCard>
  );
}
