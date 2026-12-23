import { Component, type ReactNode } from 'react';
import { ArrowRight, BedDouble, ChevronRight, Dumbbell, Leaf, Minus, Play, Trophy, type LucideIcon } from 'lucide-react';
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

/** La sesión que no vas a hacer: etiqueta ámbar para verlo de un vistazo, lo que te dejas en gris y el botón para hacerla. */
function SkippedMini({ model, open, onRecover }: { model: SessionCardModel; open?: () => void; onRecover?: () => void }) {
  const Mark = model.moved ? ArrowRight : Minus;
  return (
    <div className="flex flex-col gap-2.5 rounded-2xl border border-warn/35 bg-white/[0.045] p-3" data-testid="session-card" data-kind="skipped">
      <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-warn/15 px-2.5 py-1 text-xs font-semibold text-warn">
        <Mark size={13} strokeWidth={3} aria-hidden="true" />
        {model.moved ? 'Pasa a mañana' : 'No hecha'}
      </span>
      <button type="button" onClick={open} className="block w-full text-left opacity-50" aria-label={`Ver la sesión: ${model.title}`}>
        <span className="block text-base font-semibold text-white">{model.title}</span>
        {model.figures.length > 0 && (
          <span className="mt-1.5 grid grid-cols-[1fr_1.4fr] gap-3">
            {model.figures.map((f) => (
              <span key={f.label} className={f.kind === 'wod' ? 'min-w-0' : 'col-start-1 min-w-0'}>
                <span className={`block font-semibold text-white ${f.kind === 'wod' ? 'line-clamp-2 text-sm' : 'num text-xl'}`}>{f.value}</span>
                <span className="block text-[11px] text-neutral-400">{f.label}</span>
              </span>
            ))}
          </span>
        )}
      </button>
      {onRecover && (
        <button type="button" onClick={onRecover} className="flex min-h-11 items-center justify-center gap-2 rounded-full border-[1.5px] border-brand-orange text-sm font-semibold text-brand-orange transition-colors hover:bg-brand-orange/10" data-testid="session-recover">
          <Play size={15} strokeWidth={2.5} fill="currentColor" aria-hidden="true" />
          {model.moved ? 'Hacerla hoy' : 'Hacerla'}
        </button>
      )}
    </div>
  );
}

function SessionMini({ model, energy, open, quiet, onSkip }: SessionCardProps & { open?: () => void }) {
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
  ) : effort ? (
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
