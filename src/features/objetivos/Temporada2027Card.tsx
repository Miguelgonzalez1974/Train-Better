import { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import type { AthleteProfile } from '../../data/athlete/types';
import { confirmSheet } from '../../lib/confirmSheet';
import { formatIsoDateShort } from '../../lib/dateFormat';
import { toLocalIsoDate } from '../../engine/periodization';
import { TEMPORADA_BLOCK_LABEL, TEMPORADA_END, TEMPORADA_HOLIDAYS, TEMPORADA_WEEKS, temporadaMonday, temporadaWeekAt, type TemporadaBlock, type TemporadaWeek } from '../../engine/temporada2027';
import { activateTemporada, backupBeforeTemporada, deactivateTemporada, isTemporadaActive, type TemporadaBackup } from '../../engine/temporada2027Setup';
import { Modal } from '../shell/Modal';

const BACKUP_KEY = 'tb-temporada-2027-backup';

const DOT: Record<TemporadaBlock, string> = {
  tests: 'bg-neutral-400',
  base: 'bg-info',
  tecnica: 'bg-purple-400',
  santa: 'bg-good',
  fuerza: 'bg-brand-gold',
  pico: 'bg-brand-orange',
  cierre: 'bg-neutral-600',
};

function readBackup(): TemporadaBackup | null {
  try {
    const raw = window.localStorage.getItem(BACKUP_KEY);
    return raw ? (JSON.parse(raw) as TemporadaBackup) : null;
  } catch {
    return null;
  }
}

function strengthText(w: TemporadaWeek): string {
  if (w.block === 'tests') return 'Máximos';
  if (w.block === 'cierre') return 'Descanso';
  return `${w.sets}×${w.reps} al ${w.pct} %${w.soft ? ' · suave' : ''}`;
}

/** Las 26 semanas en una lista: semana, lunes, fuerza y oly. */
function WeekList({ currentWeek }: { currentWeek: number | null }) {
  return (
    <ul className="flex flex-col gap-1">
      {TEMPORADA_WEEKS.map((w, i) => {
        const newBlock = i === 0 || TEMPORADA_WEEKS[i - 1].block !== w.block;
        return (
          <li key={w.n} className="flex flex-col gap-1">
            {newBlock && (
              <p className="mt-2 flex items-center gap-2 text-xs font-semibold text-neutral-200">
                <span aria-hidden="true" className={`h-2 w-2 rounded-full ${DOT[w.block]}`} />
                {TEMPORADA_BLOCK_LABEL[w.block]}
              </p>
            )}
            <div className={`num grid grid-cols-[28px_64px_1fr_auto] items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${currentWeek === w.n ? 'border-brand-orange text-white' : 'border-white/10 text-neutral-300'}`}>
              <span className="font-semibold">{w.n}</span>
              <span className="text-neutral-500">{formatIsoDateShort(temporadaMonday(w.n))}</span>
              <span>{strengthText(w)}</span>
              <span className="text-neutral-500">{w.olyPct ? `oly ${w.olyPct} %` : ''}</span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * La «Temporada 2027»: el plan escrito de antemano del 4 de enero al 30 de junio. Se activa a mano, se puede ver semana a semana antes de
 * hacerlo y se puede desactivar (vuelve lo de antes). La lógica está en `engine/temporada2027*.ts`.
 */
export function Temporada2027Card({ profile, onApply }: { profile: AthleteProfile; onApply: (next: AthleteProfile) => void }) {
  const todayIso = toLocalIsoDate(new Date());
  const [open, setOpen] = useState(false);
  const active = isTemporadaActive(profile);
  if (todayIso > TEMPORADA_END) return null;
  const week = temporadaWeekAt(todayIso);

  async function activate() {
    const ok = await confirmSheet({
      title: '¿Activar la Temporada 2027?',
      body: 'Hasta el 3 de enero entrenas como ahora. Desde el lunes 4 manda este plan, con 6 días por semana. Se guarda lo de antes por si quieres volver.',
      confirmLabel: 'Activar temporada',
    });
    if (!ok) return;
    try {
      window.localStorage.setItem(BACKUP_KEY, JSON.stringify(backupBeforeTemporada(profile)));
    } catch {
      /* sin almacenamiento: se activa igual, sin copia */
    }
    onApply(activateTemporada(profile, todayIso));
    setOpen(false);
  }

  async function deactivate() {
    const ok = await confirmSheet({ title: '¿Desactivar la temporada?', body: 'Vuelven los macros, programas y días por semana de antes.', confirmLabel: 'Desactivar' });
    if (!ok) return;
    onApply(deactivateTemporada(profile, readBackup(), todayIso));
    try {
      window.localStorage.removeItem(BACKUP_KEY);
    } catch {
      /* nada que borrar */
    }
    setOpen(false);
  }

  const status = !active ? 'Sin activar' : week ? `Activada · semana ${week.n} de 26` : 'Activada · empieza el 4 de enero';

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-3 rounded-[14px] border border-brand-orange/30 bg-brand-orange/[0.08] px-3 py-2.5 text-left"
        data-testid="temporada-2027"
      >
        <CalendarDays size={16} aria-hidden="true" className="shrink-0 text-brand-orange" />
        <span className="min-w-0 flex-1 leading-snug">
          <span className="block text-[13px] font-semibold text-white">Temporada 2027</span>
          <span className="block text-xs text-neutral-400">4 ene – 30 jun · {status}</span>
        </span>
        <span className="shrink-0 text-[13px] font-bold text-brand-orange">Ver ›</span>
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title="Temporada 2027">
        <div className="flex flex-col gap-3 text-sm text-neutral-300">
          <p className="text-xs leading-relaxed text-neutral-400">
            26 semanas con series y porcentajes fijados. Los kilos salen de tu 1RM, que se mide la semana 1. Festivos:{' '}
            {Object.entries(TEMPORADA_HOLIDAYS)
              .map(([iso, name]) => `${formatIsoDateShort(iso)} (${name})`)
              .join(', ')}
            .
          </p>
          <WeekList currentWeek={active && week ? week.n : null} />
          <div className="mt-1 flex gap-2">
            {active ? (
              <button onClick={deactivate} className="rounded-lg border border-brand-border px-4 py-2 text-sm text-neutral-300 hover:bg-white/5">
                Desactivar temporada
              </button>
            ) : (
              <button onClick={activate} className="rounded-lg bg-brand-orange px-4 py-2 text-sm font-semibold text-black hover:bg-brand-orange-dark">
                Activar temporada
              </button>
            )}
            <button onClick={() => setOpen(false)} className="rounded-lg border border-brand-border px-4 py-2 text-sm text-neutral-300 hover:bg-white/5">
              Cerrar
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
