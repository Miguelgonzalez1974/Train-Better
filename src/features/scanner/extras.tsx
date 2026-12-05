import { useMemo, useState } from 'react';
import type { AthleteProfile, BodyweightEntry, Goal, SessionHistoryEntry } from '../../data/athlete/types';
import { computeConditioningBalance } from '../../engine/conditioningBalance';
import { learnHardness } from '../../engine/hardnessLearning';
import type { ImbalanceGroup } from '../../engine/imbalances';
import { CoachAccuracyCard } from '../dashboard/CoachAccuracyCard';
import { EnergyDomainsCard } from '../dashboard/EnergyDomainsCard';
import { ImbalancesCard } from '../dashboard/ImbalancesCard';
import { recentWods } from '../dashboard/myLevelModel';
import { ResponseProfileCard } from '../dashboard/ResponseProfileCard';
import { VolumeContent } from '../dashboard/VolumeSummaryModal';
import { WodPacingCard } from '../dashboard/WodPacingCard';
import { WodZonesCard } from '../dashboard/WodZonesCard';
import { Fold } from '../shell/Fold';
import { PartGuard } from '../shell/PartGuard';
import { shortDate } from './shared';

const fallback = <p className="rounded-2xl bg-white/[0.04] p-4 text-sm text-neutral-400">Estas secciones no se han podido mostrar.</p>;

function RecentList({ history }: { history: SessionHistoryEntry[] }) {
  const recent = useMemo(() => recentWods(history), [history]);
  if (recent.length === 0) return <p className="text-xs leading-relaxed text-neutral-400">Cuando anotes el resultado de un WOD al cerrar la sesión, saldrá aquí.</p>;
  return (
    <ul className="divide-y divide-white/[0.06]">
      {recent.map((w) => (
        <li key={`${w.date}-${w.value}`} className="flex items-center gap-3 py-2.5" data-testid="recent-wod">
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-semibold leading-snug text-white">{w.title}</span>
            <span className={`block text-[11px] ${w.best ? 'text-good' : 'text-neutral-500'}`}>
              {shortDate(w.date)} · {w.best ? 'mejor marca' : w.rx ? 'Rx' : 'escalado'}
            </span>
          </span>
          <span className="num shrink-0 text-[15px] font-bold text-white">{w.value}</span>
        </li>
      ))}
    </ul>
  );
}

function Energy({ profile, history }: { profile: AthleteProfile; history: SessionHistoryEntry[] }) {
  const [open, setOpen] = useState(false);
  // Sin macrociclo la tarjeta no pinta nada: tampoco su hueco.
  const any = useMemo(() => computeConditioningBalance(profile, history, new Date()) !== null, [profile, history]);
  if (!any) return null;
  return (
    <div className="rounded-2xl bg-white/[0.03] px-4">
      <EnergyDomainsCard profile={profile} history={history} collapsed={!open} onToggleCollapsed={() => setOpen((v) => !v)} />
    </div>
  );
}

/** Al final del chip «WOD»: las zonas de tus WODs (con «Trabajarlo»), tu ritmo, los dominios energéticos y tus últimos resultados. */
export function WodExtras({ profile, history, todayIso, onCreateWorkGoal }: { profile: AthleteProfile; history: SessionHistoryEntry[]; todayIso: string; onCreateWorkGoal: (goal: Goal) => void }) {
  return (
    <PartGuard name="los plegados del chip WOD" fallback={fallback}>
      <div className="flex flex-col gap-3" data-testid="scan-wod-extras">
        <Fold title="Tu WOD por zonas">
          <WodZonesCard profile={profile} history={history} todayIso={todayIso} onCreateWorkGoal={onCreateWorkGoal} />
        </Fold>
        <Fold title="Tu ritmo en los WODs">
          <WodPacingCard profile={profile} history={history} todayIso={todayIso} onCreateWorkGoal={onCreateWorkGoal} />
        </Fold>
        <Energy profile={profile} history={history} />
        <Fold title="Resultados recientes">
          <RecentList history={history} />
        </Fold>
      </div>
    </PartGuard>
  );
}

function Imbalances({ groups }: { groups: ImbalanceGroup[] }) {
  const [open, setOpen] = useState(true);
  return <ImbalancesCard groups={groups} collapsed={!open} onToggleCollapsed={() => setOpen((v) => !v)} />;
}

function Response({ profile, history, todayIso, bodyweightLog }: { profile: AthleteProfile; history: SessionHistoryEntry[]; todayIso: string; bodyweightLog: BodyweightEntry[] }) {
  const hardness = useMemo(() => learnHardness(profile, history, todayIso), [profile, history, todayIso]);
  return <ResponseProfileCard history={history} prLog={profile.prLog ?? []} setFeedbackLog={profile.setFeedbackLog ?? []} bodyweightLog={bodyweightLog} workLog={profile.workLog ?? []} prs={profile.prs} defaultOpen hardness={hardness} />;
}

/** Al final del chip «Fuerza»: el equilibrio entre levantamientos, cómo respondes a las cargas, si el coach acierta y el volumen. */
export function LiftExtras({ profile, history, todayIso, bodyweightLog, imbalanceGroups }: { profile: AthleteProfile; history: SessionHistoryEntry[]; todayIso: string; bodyweightLog: BodyweightEntry[]; imbalanceGroups: ImbalanceGroup[] }) {
  const off = imbalanceGroups.filter((g) => g.status === 'desbalance').length;
  return (
    <PartGuard name="los plegados del chip Fuerza" fallback={fallback}>
      <div className="flex flex-col gap-3" data-testid="scan-lift-extras">
        <Fold title="Equilibrio entre levantamientos" summary={off > 0 ? <span className="text-warn">{off} desviado{off === 1 ? '' : 's'}</span> : undefined}>
          <Imbalances groups={imbalanceGroups} />
        </Fold>
        <Fold title="Cómo respondes a las cargas">
          <Response profile={profile} history={history} todayIso={todayIso} bodyweightLog={bodyweightLog} />
        </Fold>
        <Fold title="¿Acierta el coach?">
          <CoachAccuracyCard profile={profile} todayIso={todayIso} />
        </Fold>
        <Fold title="Volumen por día">
          <VolumeContent />
        </Fold>
      </div>
    </PartGuard>
  );
}
