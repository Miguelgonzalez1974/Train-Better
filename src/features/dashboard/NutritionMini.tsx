import { ChevronRight, Apple } from 'lucide-react';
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
      onOpen={onOpen}
      chip={
        <span className="num inline-flex h-7 items-center rounded-md bg-white/10 px-2 text-xs font-semibold text-white" data-testid="nutrition-pct">
          {nutritionPct(nutrition)} %
        </span>
      }
      trailing={<ChevronRight size={16} className="text-neutral-600" aria-hidden="true" />}
    />
  );
}
