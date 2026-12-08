import { useEffect, useMemo, useState } from 'react';
import { confirmSheet } from '../../lib/confirmSheet';
import { CalendarRange } from 'lucide-react';
import type { AthleteProfile, SessionHistoryEntry } from '../../data/athlete/types';
import { toLocalIsoDate } from '../../engine/periodization';
import { nextCompetitionGoal } from '../../engine/postCompetition';
import { applySeasonSetup, backupBeforeSeason, buildSeasonSetup, describeRemovals, keptCompanionPrograms, restoreSeasonBackup, swapToTexas, type SeasonBackup, type SeasonCompetition } from '../../engine/seasonSetup';
import { isCompanionProgram } from '../../engine/strengthCompanion';
import { STRENGTH_METHOD_LABEL } from '../../engine/strengthPrograms';
import { CompanionWeeks } from '../planificacion/CompanionWeeks';
import { formatIsoDateShort } from '../../lib/dateFormat';
import { rexBus } from '../../lib/rexBus';
import { Modal } from '../shell/Modal';
import { shortDate } from './openItems';

const BACKUP_KEY = 'tb-season-backup';
const HIDDEN_KEY = 'tb-season-card-hidden';

function readJson<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/** Los bloques de la temporada como una barra proporcional a sus semanas, con el nombre y la fecha de inicio debajo. */
function SeasonBar({ macros }: { macros: { id: string; label: string; startDate: string; endDate: string }[] }) {
  const weeks = (m: { startDate: string; endDate: string }) => Math.max(1, Math.round((new Date(`${m.endDate}T00:00:00`).getTime() - new Date(`${m.startDate}T00:00:00`).getTime() + 86400000) / (7 * 86400000)));
  return (
    <div aria-label="Bloques de la temporada">
      <div className="flex gap-0.5">
        {macros.map((m, i) => (
          <div key={m.id} style={{ flex: weeks(m) }} className={`flex h-6 items-center justify-center truncate px-1 text-[11px] font-semibold text-neutral-200 ${i === macros.length - 1 ? 'bg-brand-gold/25' : 'bg-white/10'} ${i === 0 ? 'rounded-l-md' : ''} ${i === macros.length - 1 ? 'rounded-r-md' : ''}`}>
            {m.label.split(' · ')[0]}
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-0.5 text-[11px] text-neutral-500">
        {macros.map((m) => (
          <span key={m.id} style={{ flex: weeks(m) }} className="truncate">
            {formatIsoDateShort(m.startDate)} · {weeks(m)} sem
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * «Nueva temporada»: monta de una vez, tras terminar una competición, un macro continuo hasta junio en tres bloques (con sus fases) y un
 * programa de fuerza que convive con él. Enseña lo que se va a quitar y lo que se va a crear, guarda copia de lo anterior y se puede
 * deshacer. La lógica está en `engine/seasonSetup.ts`; aquí solo se enseña y se aplica.
 */
export function SeasonSetupCard({ profile, history, onApply }: { profile: AthleteProfile; history: SessionHistoryEntry[]; onApply: (next: AthleteProfile) => void }) {
  const todayIso = toLocalIsoDate(new Date());
  // Con una competición a la vista la temporada lleva hasta ella; sin competición, hasta junio como siempre.
  const nextGoal = useMemo(() => nextCompetitionGoal(profile.goals, todayIso), [profile.goals, todayIso]);
  const competition = useMemo<SeasonCompetition | undefined>(
    () => (nextGoal ? { goalId: nextGoal.id, start: nextGoal.targetDate, end: nextGoal.eventEndDate && nextGoal.eventEndDate >= nextGoal.targetDate ? nextGoal.eventEndDate : nextGoal.targetDate, provisional: Boolean(nextGoal.provisional) } : undefined),
    [nextGoal],
  );
  const setup = useMemo(() => buildSeasonSetup(todayIso, undefined, { competition }), [todayIso, competition]);
  const hiddenKey = competition ? `${HIDDEN_KEY}-comp:${competition.goalId}` : HIDDEN_KEY;
  const [open, setOpen] = useState(false);
  const [weeksOpen, setWeeksOpen] = useState(false);
  const [hidden, setHidden] = useState(() => readJson<boolean>(hiddenKey) === true);
  const [backup, setBackup] = useState<SeasonBackup | null>(() => readJson<SeasonBackup>(BACKUP_KEY));
  const applied = (profile.strengthPrograms ?? []).some(isCompanionProgram) && backup !== null;
  // RexLab de Objetivos abre la revisión de la temporada o el programa semana a semana.
  useEffect(() => {
    const offSeason = rexBus.on('season-open', () => setOpen(true));
    const offWeeks = rexBus.on('companion-weeks', () => setWeeksOpen(true));
    return () => {
      offSeason();
      offWeeks();
    };
  }, []);

  if (!setup) return null;
  if (hidden && !applied) return null;

  function apply() {
    if (!setup) return;
    const saved = backupBeforeSeason(profile, new Date().toISOString());
    try {
      window.localStorage.setItem(BACKUP_KEY, JSON.stringify(saved));
    } catch {
      /* sin almacenamiento: se aplica igual, pero sin copia */
    }
    setBackup(saved);
    onApply(applySeasonSetup(profile, setup, todayIso));
    setOpen(false);
  }

  async function undo() {
    if (!backup || !(await confirmSheet({ title: '¿Volver a lo de antes?', body: 'Vuelven tus macros, objetivos y programas de antes de aplicar la temporada.', confirmLabel: 'Volver a lo de antes' }))) return;
    onApply(restoreSeasonBackup(profile, backup));
    try {
      window.localStorage.removeItem(BACKUP_KEY);
    } catch {
      /* nada que borrar */
    }
    setBackup(null);
  }

  function hide() {
    try {
      window.localStorage.setItem(hiddenKey, 'true');
    } catch {
      /* se vuelve a ver */
    }
    setHidden(true);
  }

  const removals = describeRemovals(profile, setup, todayIso);
  const keptTexas = keptCompanionPrograms(profile, todayIso);

  const companion = (profile.strengthPrograms ?? []).find(isCompanionProgram);

  if (applied) {
    return (
      <>
        <section className="flex flex-col gap-2 rounded-xl border border-white/10 px-3.5 py-2.5 text-xs text-neutral-400" aria-label="Temporada aplicada">
          <span className="flex items-center gap-2">
            <CalendarRange size={15} aria-hidden="true" className="shrink-0 text-good" />
            {competition ? `Temporada hacia tu competición del ${shortDate(competition.start)} aplicada` : 'Temporada hasta junio aplicada'}
            {companion ? <span className="text-neutral-500">· programa: {STRENGTH_METHOD_LABEL[companion.method]}</span> : null}
          </span>
          <div className="flex flex-wrap gap-2">
            {companion && (
              <button onClick={() => setWeeksOpen(true)} className="rounded-full border border-brand-border px-3 py-1 font-semibold text-neutral-200 hover:bg-white/5">
                Ver semana a semana
              </button>
            )}
            {companion && companion.method !== 'texas' && (
              <button
                onClick={async () => {
                  const ok = await confirmSheet({ title: '¿Cambiar a Texas Method?', body: 'Tu programa de fuerza pasa al Texas Method de 8 semanas, desde mañana. El macro no cambia.', confirmLabel: 'Cambiar a Texas Method' });
                  if (ok) onApply(swapToTexas(profile, todayIso));
                }}
                className="rounded-full border border-brand-border px-3 py-1 font-semibold text-neutral-200 hover:bg-white/5"
              >
                Probar Texas Method
              </button>
            )}
            <button onClick={undo} className="rounded-full border border-brand-border px-3 py-1 font-semibold text-neutral-200 hover:bg-white/5">
              Deshacer temporada
            </button>
          </div>
        </section>
        {companion && <CompanionWeeks open={weeksOpen} onClose={() => setWeeksOpen(false)} profile={profile} history={history} program={companion} todayIso={todayIso} />}
      </>
    );
  }

  return (
    <>
      {/* La propuesta, en una línea: el detalle (bloques, lo que se quita y lo que se crea) está en la ventana. */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-3 rounded-[14px] border border-info/20 bg-info/[0.07] px-3 py-2.5 text-left"
        aria-label="Nueva temporada: ver la propuesta"
        data-testid="season-proposal"
      >
        <CalendarRange size={16} aria-hidden="true" className="shrink-0 text-info" />
        <span className="min-w-0 flex-1 text-[13px] leading-snug text-neutral-200">
          Rex tiene una <b className="font-semibold text-white">propuesta de temporada</b> {competition ? 'hasta tu competición' : 'hasta junio'}.
        </span>
        <span className="shrink-0 text-[13px] font-bold text-info">Ver ›</span>
      </button>

      <CompanionWeeks open={weeksOpen} onClose={() => setWeeksOpen(false)} profile={profile} history={history} program={setup.program} todayIso={todayIso} />
      <Modal open={open} onClose={() => setOpen(false)} title="Nueva temporada">
        <div className="flex flex-col gap-4 text-sm text-neutral-300">
          <div className="flex flex-col gap-2">
            <p className="text-xs leading-relaxed text-neutral-400">
              {competition
                ? `${setup.macrocycles.length === 1 ? 'Un bloque' : `${setup.macrocycles.length} bloques`} de macro desde el ${formatIsoDateShort(setup.startDate)} hasta tu competición del ${shortDate(competition.start)}${competition.provisional ? ' (fecha provisional)' : ''} y un programa de fuerza que convive con ellos. Tu competición y los objetivos que no han vencido se quedan.`
                : `Un macro continuo en tres bloques y un programa de fuerza que convive con él, desde el ${formatIsoDateShort(setup.startDate)} hasta el ${formatIsoDateShort(setup.endDate)}.`}
            </p>
            <SeasonBar macros={setup.macrocycles} />
          </div>
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-neutral-500">Se quita</p>
            {removals.macrocycles.length + removals.programs.length + removals.goals === 0 ? (
              <p className="text-neutral-500">Nada: no tienes macros, objetivos ni programas.</p>
            ) : (
              <ul className="flex flex-col gap-1 text-neutral-400">
                {removals.macrocycles.map((m) => (
                  <li key={m}>Macro · {m}</li>
                ))}
                {removals.goals > 0 && <li>{removals.goals === 1 ? '1 objetivo' : `${removals.goals} objetivos`}</li>}
                {removals.programs.map((p) => (
                  <li key={p}>Programa · {p}</li>
                ))}
              </ul>
            )}
            <p className="mt-1.5 text-xs text-neutral-400">
              {competition ? `Se mantiene: tu competición del ${shortDate(competition.start)} y los objetivos que no han vencido. ` : ''}El macro de ahora sigue hasta el día antes de que empiece la temporada ({formatIsoDateShort(setup.startDate)}), así no te quedas sin macro entre medias.
              {keptTexas.length > 0 ? ' Tu Texas Method sigue donde lo dejaste.' : ''}
            </p>
            <p className="mt-1.5 text-xs text-neutral-500">Guardo una copia: si no te convence, «Deshacer» lo deja como estaba.</p>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-neutral-500">Macro · {setup.totalWeeks} semanas</p>
            <ul className="flex flex-col gap-2">
              {setup.macrocycles.map((m) => (
                <li key={m.id} className="rounded-lg bg-white/[0.04] px-3 py-2">
                  <p className="font-semibold text-white">{m.label}</p>
                  <p className="text-xs text-neutral-500">
                    {formatIsoDateShort(m.startDate)} → {formatIsoDateShort(m.endDate)} · acumulación {m.phaseWeeks?.[0]}, intensificación {m.phaseWeeks?.[1]}, pico {m.phaseWeeks?.[2]}, descarga{' '}
                    {m.phaseWeeks?.[3]}
                  </p>
                </li>
              ))}
            </ul>
            <p className="mt-1.5 text-xs text-neutral-500">
              Vuelta tras la competición: la primera semana, la carga de fuerza, oly y WOD va reducida y sube sola.
            </p>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-neutral-500">Programa de fuerza · convive con el macro</p>
            {keptTexas.length > 0 ? (
              <div className="rounded-lg bg-white/[0.04] px-3 py-2">
                <p className="font-semibold text-white">Texas Method · en marcha</p>
                <p className="text-xs text-neutral-500">Ya lo tienes empezado: se queda como está, con las sesiones que llevas hechas y su siguiente sesión. No se reinicia.</p>
              </div>
            ) : (
            <div className="rounded-lg bg-white/[0.04] px-3 py-2">
              <p className="font-semibold text-white">Texas Method · 8 semanas · 24 sesiones</p>
              <p className="text-xs text-neutral-500">
                Texas Method clásico desde mañana ({formatIsoDateShort(setup.program.startDate)}): lunes de volumen (sentadilla 5×5 al 90 % de tu 5RM más banca o press militar), miércoles de
                recuperación y viernes de marca (un 5RM nuevo en sentadilla y en el press de la semana). Banca y press militar se alternan, y la carga sube cuando logras la marca del viernes. Cada
                día te lo ofrece debajo de la sesión del macro, y tú decides si lo haces: Rex te avisa si el semáforo está ámbar o rojo, pero no lo bloquea.
              </p>
              <button onClick={() => setWeeksOpen(true)} className="mt-2 rounded-full border border-brand-border px-3 py-1 text-xs font-semibold text-neutral-200 hover:bg-white/5">
                Ver semana a semana
              </button>
            </div>
            )}
          </div>

          <div className="flex gap-2">
            <button onClick={apply} className="rounded-lg bg-brand-orange px-4 py-2 text-sm font-semibold text-black hover:bg-brand-orange-dark">
              Aplicar temporada
            </button>
            <button onClick={() => setOpen(false)} className="rounded-lg border border-brand-border px-4 py-2 text-sm text-neutral-300 hover:bg-white/5">
              Cancelar
            </button>
            <button
              onClick={() => {
                hide();
                setOpen(false);
              }}
              className="ml-auto px-2 py-2 text-xs text-neutral-500 hover:text-neutral-300"
            >
              No me interesa
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
