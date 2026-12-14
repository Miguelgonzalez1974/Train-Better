import { Apple } from 'lucide-react';
import { MiniCard } from './MiniCard';
import { nutritionPct, type NutritionSummary } from './nutritionSummary';

/** Lo comido hoy como minitarjeta: proteína e hidratos frente a lo que toca y el porcentaje que llevas. Al tocarla, la pestaña Nutrición. */
export function NutritionMini({ nutrition, onOpen }: { nutrition: NutritionSummary; onOpen: () => void }) {
  const g = (n: number) => Math.round(n);
  return (
    <MiniCard
      icon={Apple}
      tone="descanso"
      title="Nutrición"
      subtitle={`Prot. ${g(nutrition.protein.done)}/${g(nutrition.protein.target)} g · Hidr. ${g(nutrition.carbs.done)}/${g(nutrition.carbs.target)} g`}
      testId="nutrition-card"
      fold
      chip={
        <span className="num inline-flex h-7 items-center rounded-md bg-white/10 px-2 text-xs font-semibold text-white" data-testid="nutrition-pct">
          {nutritionPct(nutrition)} %
        </span>
      }
    >
      <div className="flex flex-col gap-2.5">
        {(
          [
            ['Proteína', nutrition.protein],
            ['Hidratos', nutrition.carbs],
          ] as const
        ).map(([label, x]) => (
          <div key={label} data-testid="nutrition-detail-row">
            <div className="flex items-baseline justify-between gap-3 text-[13px]">
              <span className="text-neutral-300">{label}</span>
              <span className="num text-white">
                {g(x.done)} / {g(x.target)} g
              </span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-white/60" style={{ width: `${Math.min(100, Math.round((x.done / Math.max(1, x.target)) * 100))}%` }} />
            </div>
          </div>
        ))}
        <button type="button" onClick={onOpen} className="min-h-9 text-center text-[13px] font-medium text-neutral-300 transition-colors hover:text-white" data-testid="nutrition-open">
          Abrir Nutrición
        </button>
      </div>
    </MiniCard>
  );
}
