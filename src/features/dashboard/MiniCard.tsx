import { useState, type ReactNode } from 'react';
import { ChevronDown, type LucideIcon } from 'lucide-react';

/** El color del azulejo del icono: un tono por clase de cosa del día, con los colores de ESTADO de la app (el naranja es solo de acción). */
export type MiniTone = 'fuerza' | 'cardio' | 'movilidad' | 'sueno' | 'descanso' | 'coach';

const TILE: Record<MiniTone, string> = {
  fuerza: 'bg-info/15 text-info',
  cardio: 'bg-warn/15 text-warn',
  movilidad: 'bg-good/15 text-good',
  sueno: 'bg-sleep/15 text-sleep',
  descanso: 'bg-white/10 text-neutral-300',
  coach: 'bg-brand-gold/15 text-brand-gold',
};

/**
 * La minitarjeta de «Tu día»: azulejo con el icono de la clase de cosa, el nombre con una línea pequeña debajo y, a la derecha, lo que suma o resta
 * (`chip`). Todo lo del día —el sueño, cada entreno, la movilidad— tiene este mismo aspecto para que dos entrenos pesen lo mismo a la vista. Lo que va
 * en `children` (el pulso de ese entreno, el desglose de la noche) cuelga debajo, separado por una línea fina.
 */
export function MiniCard({
  icon: Icon,
  tone,
  title,
  subtitle,
  chip,
  trailing,
  onOpen,
  expanded,
  children,
  testId = 'mini-card',
  kind,
  muted = false,
  wrap = false,
  fold = false,
}: {
  icon: LucideIcon;
  tone: MiniTone;
  title: string;
  subtitle?: ReactNode;
  chip?: ReactNode;
  /** Algo más a la derecha del chip (un «Quitar», una flecha). */
  trailing?: ReactNode;
  /** Si se pasa, la fila de arriba es un botón (y `expanded` dice si lo de debajo está abierto). */
  onOpen?: () => void;
  expanded?: boolean;
  children?: ReactNode;
  testId?: string;
  kind?: string;
  /** Lo que aún no se ha hecho: el nombre en gris. */
  muted?: boolean;
  /** El nombre puede ocupar dos líneas (la sesión, que suele ser larga). */
  wrap?: boolean;
  /** Plegada: solo la fila; al tocarla se despliega lo de debajo (`children`). Sin `children` no hay nada que plegar y la fila se comporta como siempre. */
  fold?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const folded = fold && Boolean(children);
  const head = (
    <>
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ${TILE[tone]}`} aria-hidden="true">
        <Icon size={18} strokeWidth={2.25} />
      </span>
      <span className="min-w-0 text-left">
        <span className={`block text-sm font-semibold leading-tight ${wrap ? 'line-clamp-2' : 'truncate'} ${muted ? 'text-neutral-400' : 'text-white'}`}>{title}</span>
        {subtitle && (
          <span className="mt-0.5 block truncate text-xs leading-tight text-neutral-400" data-testid="activity-detail">
            {subtitle}
          </span>
        )}
      </span>
      <span className="flex items-center gap-2">
        {chip}
        {trailing}
        {folded && <ChevronDown size={15} strokeWidth={2.25} className={`text-neutral-500 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />}
      </span>
    </>
  );
  const row = 'grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 text-left';
  return (
    <div className="rounded-2xl bg-white/[0.05] p-2.5" data-testid={testId} data-kind={kind}>
      {folded ? (
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className={`${row} rounded-xl transition-colors hover:bg-white/[0.04]`} data-testid={`${testId}-toggle`}>
          {head}
        </button>
      ) : onOpen ? (
        <button type="button" onClick={onOpen} aria-expanded={expanded} className={`${row} rounded-xl transition-colors hover:bg-white/[0.04]`}>
          {head}
        </button>
      ) : (
        <div className={row}>{head}</div>
      )}
      {children && (!folded || open) && <div className="mt-2.5 border-t border-white/[0.08] pt-2.5">{children}</div>}
    </div>
  );
}
