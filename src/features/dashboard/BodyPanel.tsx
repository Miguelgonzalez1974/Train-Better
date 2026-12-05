import type { AthleteProfile, BodyweightEntry } from '../../data/athlete/types';
import { SectionLabel } from '../shell/SectionLabel';
import { BodyweightCard } from './BodyweightCard';
import { PR_ROWS } from './prRows';

const comma = (n: number | string) => String(n).replace('.', ',');

/** La ventana «Mi peso»: tu peso (con su evolución y dónde apuntarlo) y tu fuerza frente a él. */
export function BodyPanel({ profile, bodyweightLog, onBodyweightChange }: { profile: AthleteProfile; bodyweightLog: BodyweightEntry[]; onBodyweightChange: (log: BodyweightEntry[]) => void }) {
  const latest = [...bodyweightLog].sort((a, b) => a.date.localeCompare(b.date)).pop()?.kg;
  const ratios = latest ? PR_ROWS.filter(({ key }) => profile.prs[key] > 0) : [];
  return (
    <div className="flex flex-col gap-3">
      <section className="rounded-2xl bg-white/[0.03] p-4" aria-label="Peso corporal">
        <SectionLabel className="mb-3">Peso corporal</SectionLabel>
        <BodyweightCard log={bodyweightLog} onChange={onBodyweightChange} embedded />
      </section>
      <section className="rounded-2xl bg-white/[0.03] p-4" aria-label="Tu fuerza frente a tu peso">
        <SectionLabel>Tu fuerza frente a tu peso</SectionLabel>
        {ratios.length === 0 ? (
          <p className="mt-2 text-xs leading-relaxed text-neutral-400">Apunta tu peso para ver cuántas veces lo levantas en cada marca.</p>
        ) : (
          <ul className="mt-1 divide-y divide-white/[0.06]">
            {ratios.map(({ key, label }) => (
              <li key={key} className="flex items-center justify-between gap-3 py-2">
                <span className="text-[13px] text-neutral-200">{label}</span>
                <span className="num text-[15px] font-bold text-white">×{comma((profile.prs[key] / (latest as number)).toFixed(1))}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
