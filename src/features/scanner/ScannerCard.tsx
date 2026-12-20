import { Activity, AlertTriangle, ChevronRight, Dumbbell, HeartPulse, ScanLine, Timer, Trophy, type LucideIcon } from 'lucide-react';
import type { ScanChipId, ScanChipStatus, ScanStatus, ScanTone } from '../../engine/scanStatus';

const CHIPS: Record<ScanChipId, { label: string; Icon: LucideIcon; aria: string }> = {
  wod: { label: 'WOD', Icon: Timer, aria: 'WOD' },
  movimientos: { label: 'Mov.', Icon: Activity, aria: 'Movimientos' },
  fuerza: { label: 'Fuerza', Icon: Dumbbell, aria: 'Fuerza' },
  recuperacion: { label: 'Recup.', Icon: HeartPulse, aria: 'Recuperación' },
  nivel: { label: 'Nivel', Icon: Trophy, aria: 'Nivel' },
};

const TONE: Record<ScanTone, { tile: string; ink: string; dot: string; word: string }> = {
  good: { tile: 'bg-good/15', ink: 'text-good', dot: 'bg-good', word: 'bien' },
  warn: { tile: 'bg-warn/15', ink: 'text-warn', dot: 'bg-warn', word: 'atención' },
  bad: { tile: 'bg-bad/15', ink: 'text-bad', dot: 'bg-bad', word: 'mal' },
  info: { tile: 'bg-info/15', ink: 'text-info', dot: 'bg-info', word: '' },
  none: { tile: 'bg-white/[0.05]', ink: 'text-neutral-500', dot: '', word: 'sin datos' },
};

function Tile({ chip, onOpen }: { chip: ScanChipStatus; onOpen: () => void }) {
  const { label, Icon, aria } = CHIPS[chip.id];
  const tone = TONE[chip.tone];
  const said = [aria, tone.word, chip.note && chip.tone !== 'none' ? chip.note : ''].filter(Boolean).join(', ');
  return (
    <button type="button" onClick={onOpen} aria-label={said} className="group flex min-w-0 flex-col items-center gap-1 rounded-xl py-0.5 active:scale-[0.97]" data-testid={`scanner-chip-${chip.id}`} data-tone={chip.tone}>
      <span className={`relative flex h-11 w-full items-center justify-center rounded-xl ${tone.tile}`} aria-hidden="true">
        <Icon size={20} strokeWidth={2.25} className={tone.ink} />
        {chip.tone !== 'none' && <span className={`absolute right-1.5 top-1.5 h-2 w-2 rounded-full ${tone.dot}`} />}
      </span>
      <span className="text-[11px] font-medium leading-none text-neutral-400 group-hover:text-neutral-200">{label}</span>
    </button>
  );
}

/**
 * La tarjeta «Escáner» del Dashboard: el título, los cinco informes como iconos con su color (verde bien, ámbar atención, rojo mal, azul solo información,
 * gris sin datos) y debajo lo primero que ha visto la app en ti. Tocar un icono abre ese informe; tocar el título, el resumen global.
 */
export function ScannerCard({ onOpen, status }: { onOpen: (chip: ScanChipId | 'global') => void; status: ScanStatus }) {
  const { headline } = status;
  const headTone = headline ? TONE[headline.tone] : null;
  return (
    <div className="day-card px-4 py-3.5" data-testid="scanner-card">
      <button type="button" onClick={() => onOpen('global')} className="flex w-full items-center gap-3 text-left" data-testid="scanner-open">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-info/15" aria-hidden="true">
          <ScanLine size={20} strokeWidth={2.25} className="text-info" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-bold leading-tight text-white">Escáner</span>
          <span className="mt-0.5 block text-xs leading-snug text-neutral-400">Lo que la app ve en ti</span>
        </span>
        <ChevronRight size={18} className="shrink-0 text-neutral-500" aria-hidden="true" />
      </button>

      <div className="mt-3 grid grid-cols-5 gap-1.5" data-testid="scanner-chips">
        {status.chips.map((chip) => (
          <Tile key={chip.id} chip={chip} onOpen={() => onOpen(chip.id)} />
        ))}
      </div>

      <div className="mt-3 border-t border-white/[0.07] pt-3">
        {headline && headTone ? (
          <button type="button" onClick={() => onOpen(headline.chip)} className="flex w-full items-start gap-2 text-left" data-testid="scanner-headline">
            <AlertTriangle size={16} strokeWidth={2.25} className={`mt-px shrink-0 ${headTone.ink}`} aria-hidden="true" />
            <span className="line-clamp-2 text-[13px] leading-snug text-neutral-200">{headline.text}</span>
          </button>
        ) : (
          <p className="text-[13px] leading-snug text-neutral-400" data-testid="scanner-headline">
            Apunta unos WOD y series: el Escáner empezará a verte.
          </p>
        )}
      </div>
    </div>
  );
}
