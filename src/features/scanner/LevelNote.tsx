import { useMemo, useState } from 'react';
import type { AthleteProfile, SessionHistoryEntry } from '../../data/athlete/types';
import { analysisHeadline } from '../../engine/analysisHeadline';
import { getImbalanceBias, type ImbalanceGroup } from '../../engine/imbalances';
import { computeLevel } from '../../engine/levelCategories';
import { buildLoadRows } from '../../engine/loadLearning';
import { computeResponseProfile, RESPONSE_MIN_WEEKS } from '../../engine/responseProfile';
import { analysisRexLine, openGoalMovements, PROPOSAL_WEEKS } from '../dashboard/rexAnalysis';
import { RexNote } from '../shell/RexNote';

/** La nota de Rex sobre tu progreso: dónde estás y, si hay un levantamiento claro que mejorar, un objetivo ya montado. */
export function LevelNote({
  profile,
  history,
  imbalanceGroups,
  strengthRatio,
  todayIso,
  onCreateGoal,
  onOpenObjetivos,
}: {
  profile: AthleteProfile;
  history: SessionHistoryEntry[];
  imbalanceGroups: ImbalanceGroup[];
  strengthRatio: number | null;
  todayIso: string;
  onCreateGoal: (movementId: string) => void;
  onOpenObjetivos: () => void;
}) {
  const [state, setState] = useState<'idle' | 'confirm'>('idle');
  const [created, setCreated] = useState<string | null>(null);
  const rex = useMemo(() => {
    const setFeedbackLog = profile.setFeedbackLog ?? [];
    const response = computeResponseProfile(history, profile.prLog ?? [], new Date(), setFeedbackLog, profile.bodyweightLog ?? [], profile.workLog ?? [], profile.prs);
    const desbalances = imbalanceGroups.filter((g) => g.status === 'desbalance').length;
    const equilibrados = imbalanceGroups.filter((g) => g.status === 'equilibrado').length;
    const line = analysisRexLine({
      tab: 'equilibrio',
      headline: analysisHeadline({ loadRows: buildLoadRows(profile.prs, response, setFeedbackLog), perLift: response.perLift, desbalances, equilibrados }),
      strengthRatio,
      perLift: response.perLift,
      imbalances: imbalanceGroups,
      weakLiftIds: getImbalanceBias(profile.prs, profile.variantPrs, history).strengthLiftIds,
      confident: response.confident,
      weeks: Math.floor(response.dataWeeks),
      minWeeks: RESPONSE_MIN_WEEKS,
      ledger: { resolved: 0, hits: 0, rows: [] },
      openGoalMovementIds: openGoalMovements(profile, todayIso),
    });
    const level = computeLevel({ profile, history });
    const text =
      level.overall !== null
        ? `Estás en ${level.overall}${level.delta ? ` (${level.delta > 0 ? '+' : '−'}${Math.abs(level.delta)} en 3 meses)` : ''}, con ${level.filled} de ${level.categories.length} categorías con datos. Toca una para ver sus últimos entrenos.`
        : `Tienes ${level.filled} de ${level.categories.length} categorías con datos. Se van rellenando con tus marcas de barra y tus WODs (en Rx, o escalados diciendo qué cambiaste).`;
    return { text, proposal: line.proposal };
  }, [profile, history, imbalanceGroups, strengthRatio, todayIso]);

  const pill = 'rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors';
  return (
    <RexNote tone="info" mood={created ? 'happy' : 'idle'}>
      <p className="text-[13px] leading-relaxed text-neutral-200">
        <strong className="font-bold text-white">Tu progreso.</strong> {rex.text}
      </p>
      {created ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <p className="text-[13px] text-good">Creado: Subir PR · {created}.</p>
          <button onClick={onOpenObjetivos} className={`${pill} border border-brand-border text-neutral-200 hover:border-brand-gold hover:text-white`}>
            Ver objetivos
          </button>
        </div>
      ) : (
        rex.proposal &&
        (state === 'idle' ? (
          <button onClick={() => setState('confirm')} className={`${pill} mt-2.5 bg-brand-orange text-black hover:bg-brand-orange-dark`}>
            Crear un objetivo con esto
          </button>
        ) : (
          <div className="mt-2.5 rounded-xl border border-brand-orange/40 bg-brand-orange/[0.08] p-3">
            <p className="text-[13px] font-semibold text-white">Subir PR · {rex.proposal.label}</p>
            <p className="mt-0.5 text-xs text-neutral-400">
              En {PROPOSAL_WEEKS} semanas · énfasis moderado · lo propongo porque {rex.proposal.why}.
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button
                onClick={() => {
                  const p = rex.proposal;
                  if (!p) return;
                  onCreateGoal(p.movementId);
                  setCreated(p.label);
                  setState('idle');
                }}
                className={`${pill} bg-brand-orange text-black hover:bg-brand-orange-dark`}
              >
                Crearlo
              </button>
              <button onClick={onOpenObjetivos} className={`${pill} border border-brand-border text-neutral-200 hover:border-brand-gold hover:text-white`}>
                Cambiar algo con Rex
              </button>
              <button onClick={() => setState('idle')} className="rounded-full px-3 py-1.5 text-xs font-medium text-neutral-500 hover:text-neutral-300">
                No
              </button>
            </div>
          </div>
        ))
      )}
    </RexNote>
  );
}
