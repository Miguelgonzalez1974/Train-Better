import { Heart } from 'lucide-react';
import type { WodHeartRecord } from '../../data/athlete/types';
import { rpeFromHeart } from '../../engine/heartEffort';
import { ZoneBar } from '../shell/HeartZones';

/**
 * «Tu pulso dice 7»: bajo el «Cómo de duro» de un entreno que se cronometró, lo que sugiere el pulso (tiempo en cada zona). Solo sugiere:
 * el RPE que hay puesto no cambia hasta tocar «Usar». Sin pulsera, o con poca señal, no sale.
 */
export function HeartEffortCard({ record, rpe, onUse }: { record: WodHeartRecord | null; rpe: number; onUse: (rpe: number) => void }) {
  const effort = record ? rpeFromHeart(record) : null;
  if (!record || !effort) return null;
  const same = effort.rpe === rpe;
  const hardMin = Math.round(effort.hardSec / 60);
  return (
    <div className="rounded-xl border border-brand-gold/45 bg-brand-gold/10 p-3" data-testid="heart-effort">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-white">
          <Heart size={14} strokeWidth={2.5} className="text-brand-orange" aria-hidden="true" />
          {same ? `Tu pulso coincide con tu ${rpe}` : `Tu pulso dice ${effort.rpe}`}
        </span>
        {!same && (
          <button type="button" onClick={() => onUse(effort.rpe)} className="rounded-full border border-brand-gold px-3 py-1 text-xs font-semibold text-white hover:bg-white/5" data-testid="heart-effort-use">
            Usar {effort.rpe}
          </button>
        )}
      </div>
      <p className="num mt-1 text-xs text-neutral-300">
        {effort.minutes} min · {record.avg} media · {record.max} máx.
      </p>
      <div className="mt-2">
        <ZoneBar zones={record.zones} />
      </div>
      <p className="mt-1.5 text-xs text-neutral-400">
        {hardMin >= 1 ? `${hardMin} min en zona 4-5.` : 'Casi nada en zona 4-5.'}
        {same ? '' : ` Tú has puesto ${rpe}.`}
      </p>
    </div>
  );
}
