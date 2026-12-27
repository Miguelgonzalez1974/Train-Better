import type { ReactNode } from 'react';
import { Flag } from 'lucide-react';
import type { AthleteProfile, LevelTestKey, SessionHistoryEntry } from '../../data/athlete/types';
import { testDateText as withYear, testResults, timeText } from '../../engine/levelReference';
import { testName, upcomingTests } from '../../engine/levelTestPlan';
import { isoDiffDays } from '../../engine/periodization';
import { PartGuard } from '../shell/PartGuard';
import { MiniCard } from './MiniCard';

/** «lun 14 dic»: sin el año, que en una lista corta sobra. */
const SHORT = new Intl.DateTimeFormat('es', { weekday: 'short', day: 'numeric', month: 'short' });
const testDateText = (iso: string) => SHORT.format(new Date(`${iso}T12:00:00`)).replace(/[.,]/g, '');

const whenText = (inDays: number) => (inDays <= 0 ? 'hoy' : inDays === 1 ? 'mañana' : inDays <= 14 ? `en ${inDays} días` : `en ${Math.round(inDays / 7)} semanas`);

/** La última marca de un test: el tiempo y el día; o que aún no hay ninguna. */
function lastText(profile: AthleteProfile, history: SessionHistoryEntry[], key: LevelTestKey): string {
  const last = testResults(profile, history, key)[0];
  return last ? `Último: ${timeText(last.seconds)} · ${withYear(last.date)}` : 'Último: sin marca todavía';
}

/**
 * «Próximos tests»: una sola minitarjeta plegada con lo que toca (Fran, remo 2 km, remo 5 km) y su última marca. Plegada, una línea con el siguiente y cuándo.
 * Desplegada, la lista; y si ese día se hizo un test, su resultado (`result`) va arriba, para verlo sin una tarjeta suelta. Solo informa.
 */
export function TestsMini({
  profile,
  history,
  todayIso,
  showUpcoming,
  doneKey,
  result,
}: {
  profile: AthleteProfile;
  history: SessionHistoryEntry[];
  todayIso: string;
  /** Los próximos solo se cuentan desde hoy: en un día pasado la tarjeta solo enseña el resultado de ese día. */
  showUpcoming: boolean;
  /** El test que se hizo ese día, si se hizo. */
  doneKey?: LevelTestKey;
  result?: ReactNode;
}) {
  const upcoming = showUpcoming ? upcomingTests(profile, history, todayIso, 3) : [];
  if (upcoming.length === 0 && !doneKey) return null;
  const next = upcoming[0];
  const doneLast = doneKey ? testResults(profile, history, doneKey)[0] : undefined;
  const subtitle = doneKey
    ? `${testName(doneKey)}${doneLast ? ` ${timeText(doneLast.seconds)}` : ''} · hecho${showUpcoming ? ' hoy' : ''}`
    : next
      ? `${testName(next.key)} · ${testDateText(next.date)}`
      : undefined;
  return (
    <PartGuard name="los próximos tests" fallback={null}>
      <MiniCard
        icon={Flag}
        tone="cardio"
        title="Próximos tests"
        subtitle={subtitle}
        testId="tests-card"
        fold
        chip={next ? <span className="inline-flex h-7 items-center whitespace-nowrap rounded-md bg-white/10 px-2 text-xs font-semibold text-white">{doneKey ? 'próx. ' : ''}{whenText(isoDiffDays(todayIso, next.date))}</span> : undefined}
      >
        <div className="flex flex-col gap-2.5">
          {result}
          {upcoming.map((t) => (
            <div key={t.key + t.date} data-testid="tests-row">
              <p className="flex items-baseline justify-between gap-3 text-[13px] font-semibold text-white">
                <span>{testName(t.key)}</span>
                <span>{testDateText(t.date)}</span>
              </p>
              <p className="mt-0.5 text-xs text-neutral-400">{lastText(profile, history, t.key)}</p>
            </div>
          ))}
        </div>
      </MiniCard>
    </PartGuard>
  );
}
