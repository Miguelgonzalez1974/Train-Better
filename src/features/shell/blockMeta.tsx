import { Flame, Dumbbell, Zap, Trophy, Layers, Star, Wind, type LucideIcon } from 'lucide-react';
import type { Block } from '../../data/movements/types';

/**
 * Icono y color de cada bloque de sesión — fuente única para la tarjeta de un bloque (Planificación)
 * y para cualquier resumen compacto que quiera hablar el mismo lenguaje visual (p.ej. el titular de
 * "hoy" del Dashboard) sin arrastrar el resto de Planificación a su chunk.
 */
export type Accent = 'orange' | 'gold' | 'neutral';

// Estilo minimalista: el color queda reservado para el estado y la acción principal. Los bloques se
// reconocen por su icono y su nombre, así que todos comparten el mismo gris (la vuelta a la calma, más tenue).
export const ACCENT_CLASSES: Record<Accent, { icon: string; bar: string }> = {
  orange: { icon: 'text-neutral-300', bar: 'bg-white/20' },
  gold: { icon: 'text-neutral-300', bar: 'bg-white/20' },
  neutral: { icon: 'text-neutral-500', bar: 'bg-white/10' },
};

/** `color`: el de cada bloque en toda la app (tesela, etiqueta y tira de la sesión). Ninguno es el naranja de la acción principal. */
export const BLOCK_META: Record<Block, { label: string; Icon: LucideIcon; accent: Accent; color: string }> = {
  warmup: { label: 'Calentamiento', Icon: Flame, accent: 'gold', color: '#fbbf24' },
  strength: { label: 'Fuerza', Icon: Dumbbell, accent: 'orange', color: '#60a5fa' },
  wod: { label: 'WOD', Icon: Zap, accent: 'gold', color: '#f472b6' },
  oly: { label: 'Oly', Icon: Trophy, accent: 'orange', color: '#a78bfa' },
  accessory: { label: 'Accesorio', Icon: Layers, accent: 'gold', color: '#94a3b8' },
  skill: { label: 'Skill', Icon: Star, accent: 'orange', color: '#22d3ee' },
  cooldown: { label: 'Vuelta a la calma', Icon: Wind, accent: 'neutral', color: '#4ade80' },
};

/** El icono de un bloque dentro de un cuadradito teñido del color del bloque; el que está abierto, algo más intenso. */
export function BlockTile({ block, size = 36, active = false }: { block: Block; size?: number; active?: boolean }) {
  const { Icon } = BLOCK_META[block];
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-xl transition-colors duration-200"
      style={{ width: size, height: size, backgroundColor: `${BLOCK_META[block].color}${active ? '33' : '24'}`, color: BLOCK_META[block].color }}
      aria-hidden="true"
    >
      <Icon size={Math.round(size * 0.5)} strokeWidth={2.25} />
    </span>
  );
}
