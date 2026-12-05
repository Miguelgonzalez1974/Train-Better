import { useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, Pencil } from 'lucide-react';
import type { AthleteProfile, LevelTest, LevelTestKey, SessionHistoryEntry } from '../../data/athlete/types';
import {
  computeReferenceLevel,
  MIN_FOR_OVERALL,
  TEST_LABEL,
  TEST_RANGE,
  testDateText,
  testResults,
  timeText,
  ZONES,
  type RefCategory,
  type ReferenceLevel,
  type RefTag,
} from '../../engine/levelReference';
import { testPlanEnabled, upcomingTests } from '../../engine/levelTestPlan';
import { testDayText } from '../planificacion/LevelTestCards';
import { toast } from '../../lib/toast';
import { ZoneBar } from './ZoneBar';

/**
 * Tu nivel frente a gente de tu edad y tu peso (ver `engine/levelReference.ts`), dentro del chip «Nivel» del Escáner: un escalón por categoría, lo que
 * te falta para el siguiente y de dónde sale cada comparación. Aquí también se apuntan el año de nacimiento y los tests de tiempo.
 */
interface ReferenceProps {
  profile: AthleteProfile;
  history: SessionHistoryEntry[];
  todayIso: string;
  onSaveProfile: (patch: Partial<AthleteProfile>) => void;
  onOpenMarks: () => void;
}

const input = 'w-full min-w-0 rounded-lg border border-brand-border bg-brand-bg px-3 py-1.5 text-sm text-white focus:border-brand-gold focus:outline-none';
const primary = 'shrink-0 rounded-full bg-brand-orange px-3.5 py-1.5 text-xs font-semibold text-black transition-colors hover:bg-brand-orange-dark disabled:cursor-not-allowed disabled:opacity-50';
const secondary = 'shrink-0 rounded-full border border-brand-border px-3.5 py-1.5 text-xs font-semibold text-neutral-200 transition-colors hover:border-brand-gold hover:text-white';

const TAG_STYLE: Record<RefTag, string> = {
  medido: 'bg-good/15 text-good',
  orientativo: 'bg-warn/15 text-warn',
  'solo contra ti': 'bg-white/10 text-neutral-400',
};

/** Pide (o corrige) el año de nacimiento. */
function BirthYearForm({ current, thisYear, onSave, onCancel }: { current: number | undefined; thisYear: number; onSave: (year: number) => void; onCancel?: () => void }) {
  const [draft, setDraft] = useState(current ? String(current) : '');
  const year = Number(draft);
  const valid = Number.isInteger(year) && year >= thisYear - 90 && year <= thisYear - 14;
  return (
    <section className="rounded-2xl bg-white/[0.04] p-4" aria-label="Tu año de nacimiento" data-testid="birth-year-form">
      <p className="text-[13px] font-semibold text-white">¿En qué año naciste?</p>
      <p className="mt-0.5 text-xs leading-relaxed text-neutral-400">Lo necesito para compararte con gente de tu edad. Las tablas que uso son de hombres.</p>
      <form
        className="mt-2.5 flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) onSave(year);
        }}
      >
        <input type="text" inputMode="numeric" maxLength={4} value={draft} onChange={(e) => setDraft(e.target.value.replace(/\D/g, ''))} placeholder="Año (4 cifras)" aria-label="Año de nacimiento" className={input} />
        <button type="submit" disabled={!valid} className={primary}>
          Guardar
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="shrink-0 px-1 text-xs font-medium text-neutral-500 hover:text-neutral-300">
            No
          </button>
        )}
      </form>
    </section>
  );
}

/** Apuntar un test (minutos y segundos, con su fecha) y ver o quitar los apuntados a mano. */
function TestEntry({ testKey, profile, history, todayIso, onSaveProfile }: { testKey: LevelTestKey } & Pick<ReferenceProps, 'profile' | 'history' | 'todayIso' | 'onSaveProfile'>) {
  const [open, setOpen] = useState(false);
  const [min, setMin] = useState('');
  const [sec, setSec] = useState('');
  const [date, setDate] = useState(todayIso);
  const seconds = Number(min) * 60 + Number(sec || 0);
  const [lo, hi] = TEST_RANGE[testKey];
  const typed = min !== '';
  const valid = typed && Number(sec || 0) < 60 && seconds >= lo && seconds <= hi && date !== '' && date <= todayIso;
  const manual = testResults(profile, history, testKey)
    .filter((r) => r.manual)
    .slice(0, 3);
  const all = profile.levelTests ?? [];

  function save() {
    const entry: LevelTest = { date, key: testKey, seconds };
    onSaveProfile({ levelTests: [...all.filter((t) => !(t.key === testKey && t.date === date)), entry] });
    toast.show(`${TEST_LABEL[testKey]}: ${timeText(seconds)} apuntado`);
    setOpen(false);
    setMin('');
    setSec('');
  }

  function remove(removedDate: string) {
    onSaveProfile({ levelTests: all.filter((t) => !(t.key === testKey && t.date === removedDate)) });
    toast.show('Test quitado', { action: { label: 'Deshacer', run: () => onSaveProfile({ levelTests: all }) } });
  }

  return (
    <div className="mt-2.5">
      {manual.length > 0 && (
        <ul className="mb-2 flex flex-col gap-1">
          {manual.map((r) => (
            <li key={r.date} className="flex items-center justify-between gap-2 text-[11px] text-neutral-500" data-testid="level-test-row">
              <span>
                Apuntado: <span className="num text-neutral-300">{timeText(r.seconds)}</span> · {testDateText(r.date)}
              </span>
              <button type="button" onClick={() => remove(r.date)} className="shrink-0 px-1 py-0.5 font-medium text-neutral-500 hover:text-neutral-200">
                Quitar
              </button>
            </li>
          ))}
        </ul>
      )}
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className={secondary}>
          Apuntar {TEST_LABEL[testKey]}
        </button>
      ) : (
        <form
          className="flex flex-col gap-2 rounded-xl bg-white/[0.04] p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) save();
          }}
        >
          <div className="grid grid-cols-2 gap-2">
            <input type="text" inputMode="numeric" maxLength={3} value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, ''))} placeholder="Min" aria-label="Minutos" className={input} />
            <input type="text" inputMode="numeric" maxLength={2} value={sec} onChange={(e) => setSec(e.target.value.replace(/\D/g, ''))} placeholder="Seg" aria-label="Segundos" className={input} />
            <input type="date" value={date} max={todayIso} onChange={(e) => setDate(e.target.value)} aria-label="Fecha del test" className={`${input} col-span-2`} />
          </div>
          {typed && !valid && (
            <p className="text-[11px] text-warn">
              Revisa el tiempo: tiene que estar entre {timeText(lo)} y {timeText(hi)}.
            </p>
          )}
          <div className="flex items-center gap-2">
            <button type="submit" disabled={!valid} className={primary}>
              Guardar
            </button>
            <button type="button" onClick={() => setOpen(false)} className="px-2 py-1 text-xs font-medium text-neutral-500 hover:text-neutral-300">
              Cancelar
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

const TEST_CATEGORY: Record<LevelTestKey, string> = { fran: 'Velocidad', row2k: 'Resistencia', run5k: 'Largo' };

/** Los tests que programa el coach: el interruptor y los tres siguientes. */
export function TestPlanCard({ profile, history, todayIso, onToggle }: Pick<ReferenceProps, 'profile' | 'history' | 'todayIso'> & { onToggle: (enabled: boolean) => void }) {
  const enabled = testPlanEnabled(profile);
  const upcoming = upcomingTests(profile, history, todayIso, 3);
  return (
    <section className="rounded-2xl bg-white/[0.03] p-4" aria-label="Tests que te programa el coach" data-testid="test-plan">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] font-semibold text-white">Tests que te programa el coach</p>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Tests programados"
          onClick={() => onToggle(!enabled)}
          className={`relative h-[22px] w-10 shrink-0 rounded-full transition-colors ${enabled ? 'bg-brand-orange' : 'bg-white/15'}`}
        >
          <span className={`absolute top-[3px] h-4 w-4 rounded-full bg-brand-bg transition-all ${enabled ? 'right-[3px]' : 'left-[3px]'}`} />
        </button>
      </div>
      {enabled ? (
        <>
          <ul className="mt-1.5 divide-y divide-white/[0.06]">
            {upcoming.map((t) => (
              <li key={t.date} className="flex items-center justify-between gap-3 py-2" data-testid="test-upcoming">
                <span>
                  <span className="block text-[13px] text-neutral-200">{TEST_LABEL[t.key]}</span>
                  <span className="block text-[11px] text-neutral-500">{TEST_CATEGORY[t.key]}</span>
                </span>
                <span className="text-[13px] font-semibold text-white">{testDayText(t.date)}</span>
              </li>
            ))}
          </ul>
          <p className="text-[11px] leading-snug text-neutral-500">Uno cada 4 semanas, en lunes y antes de la barra; cada uno se repite a las 12. Se aplaza solo si no llegas bien.</p>
        </>
      ) : (
        <p className="mt-1.5 text-xs leading-relaxed text-neutral-400">Apagado: el coach no te programa tests.</p>
      )}
    </section>
  );
}

/** Lo que hay detrás de una fila: de dónde sale la comparación, lo que te falta y, si es un test, apuntarlo. */
function CategoryDetail({ category, ...props }: { category: RefCategory } & ReferenceProps) {
  const { tag, placement, marks, against, missing, warning, test } = category;
  // Con un solo dato, la barra de la categoría ya es la suya: no se repite debajo.
  const single = marks.length === 1;
  return (
    <div className="mb-2.5 rounded-xl bg-white/[0.04] p-3" data-testid="ref-category" data-key={category.key}>
      <p className="flex items-center justify-between gap-2">
        <span className={`whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${category.scaled ? TAG_STYLE.orientativo : TAG_STYLE[tag]}`}>{category.scaled ? 'escalado, con tope' : tag}</span>
        {placement && (
          <span className="shrink-0 text-[13px] font-bold text-white" data-testid="ref-zone">
            {ZONES[placement.zone]}
          </span>
        )}
      </p>
      {marks.length > 0 && (
        <ul className="mt-1.5 divide-y divide-white/[0.06]">
          {marks.map((m) => (
            <li key={m.key} className="py-2" data-testid="ref-mark" data-key={m.key}>
              <p className="flex items-baseline justify-between gap-3">
                <span className="text-[13px] text-neutral-200">{m.label}</span>
                <span className="num text-[15px] font-bold text-white">{m.value}</span>
              </p>
              {m.placement && !single && (
                <p className="mt-0.5 text-[11px] text-neutral-300">
                  {ZONES[m.placement.zone]}
                  {m.next ? ` · ${m.next}` : ''}
                </p>
              )}
              {single && m.next && <p className="mt-0.5 text-[11px] text-neutral-300">Estás {m.next}</p>}
              {m.detail && <p className="mt-0.5 text-[11px] text-neutral-500">{m.detail}</p>}
              {m.notes?.map((n) => (
                <p key={n} className="mt-0.5 text-[11px] leading-snug text-neutral-300">
                  {n}
                </p>
              ))}
            </li>
          ))}
        </ul>
      )}
      {warning && (
        <div className="mt-1.5 flex items-start justify-between gap-2 rounded-xl bg-warn/10 p-2.5" data-testid="ref-warning">
          <p className="text-[11px] leading-snug text-warn">{warning}</p>
          <button type="button" onClick={props.onOpenMarks} className={secondary}>
            Revisar
          </button>
        </div>
      )}
      {missing && <p className="mt-2 text-xs text-neutral-400">{missing}</p>}
      {against && <p className="mt-2 text-[11px] leading-snug text-neutral-500">{against}</p>}
      {test && <TestEntry testKey={test} profile={props.profile} history={props.history} todayIso={props.todayIso} onSaveProfile={props.onSaveProfile} />}
    </div>
  );
}

/** El test que falta, en corto para que quepa en la fila. */
const SHORT_TEST: Record<LevelTestKey, string> = { fran: 'Fran', row2k: 'remo', run5k: '5 km' };

/** Una categoría en una línea: tu escalón en la barra y su nombre (o lo que falta). Al tocarla, el detalle. */
function CategoryRow({ category, level, ...props }: { category: RefCategory; level: ReferenceLevel } & ReferenceProps) {
  const [open, setOpen] = useState(false);
  const { label, placement, marks, tag, test, warning } = category;
  const note = tag === 'solo contra ti' ? 'solo contra ti' : test && marks.length === 0 ? `falta ${SHORT_TEST[test]}` : level.age === null ? 'falta tu año' : level.bodyweightKg === null ? 'falta tu peso' : 'faltan datos';
  return (
    <li>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="grid w-full grid-cols-[4.75rem_minmax(0,1fr)_5rem_12px] items-center gap-1.5 py-2.5 text-left" data-testid="scan-ref-row" data-key={category.key}>
        <span className="flex min-w-0 items-center gap-1">
          <span className="truncate text-[13px] font-semibold text-white">{label}</span>
          {warning && <AlertTriangle size={12} className="shrink-0 text-warn" aria-label="revisar" />}
        </span>
        {placement ? (
          <ZoneBar placement={placement} hollow={category.scaled} />
        ) : (
          <span className="grid grid-cols-5 gap-[3px]" aria-hidden="true">
            {ZONES.map((z) => (
              <span key={z} className="h-1.5 rounded-full bg-white/10" />
            ))}
          </span>
        )}
        <span className={`text-right leading-tight ${placement ? 'text-xs font-bold text-white' : 'text-[11px] text-neutral-500'}`}>{placement ? ZONES[placement.zone] : note}</span>
        <ChevronDown size={14} className={`text-neutral-600 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && <CategoryDetail category={category} {...props} />}
    </li>
  );
}

/** «Frente a gente como tú»: tu escalón de conjunto y una línea por categoría. Aquí se apunta el año de nacimiento y, dentro de cada una, su test. */
export function ReferenceSection(props: ReferenceProps & { onOpenBody: () => void }) {
  const { profile, history, todayIso, onSaveProfile, onOpenBody } = props;
  const [editingAge, setEditingAge] = useState(false);
  const level = useMemo(() => computeReferenceLevel({ profile, history, today: new Date(`${todayIso}T12:00:00`) }), [profile, history, todayIso]);
  const thisYear = Number(todayIso.slice(0, 4));
  const needed = MIN_FOR_OVERALL - level.measured;
  const pending = level.categories.filter((c) => !c.placement && c.tag !== 'solo contra ti').map((c) => (c.test ? TEST_LABEL[c.test] : c.label));

  return (
    <section className="rounded-2xl bg-white/[0.04] p-3" aria-label="Frente a gente como tú" data-testid="level-reference">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <p className="text-[13px] font-bold text-white">Frente a gente como tú</p>
        {level.age !== null && !editingAge && (
          <button type="button" onClick={() => setEditingAge(true)} aria-label="Cambiar el año de nacimiento" className="flex min-h-8 items-center gap-1.5 text-[11px] text-neutral-400" data-testid="ref-header">
            {level.age} años{level.bodyweightKg !== null ? ` · ${String(level.bodyweightKg).replace('.', ',')} kg` : ''}
            <Pencil size={11} aria-hidden="true" />
          </button>
        )}
      </div>

      {(level.age === null || editingAge) && (
        <div className="mt-2">
          <BirthYearForm
            current={profile.birthYear}
            thisYear={thisYear}
            onSave={(birthYear) => {
              onSaveProfile({ birthYear });
              setEditingAge(false);
            }}
            onCancel={level.age === null ? undefined : () => setEditingAge(false)}
          />
        </div>
      )}

      {level.bodyweightKg === null && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-white/[0.04] p-3">
          <p className="text-xs leading-relaxed text-neutral-400">Sin tu peso no puedo comparar tus kilos.</p>
          <button type="button" onClick={onOpenBody} className={primary}>
            Apuntar peso
          </button>
        </div>
      )}

      {level.age !== null && (
        <div className="mt-1" data-testid="ref-overall">
          {level.overall ? (
            <>
              <p className="text-[11px] text-neutral-400">
                De media en {level.measured} de {level.measurable} categorías: <b className="font-bold text-white">{ZONES[level.overall.zone]}</b>
              </p>
              <div className="mt-1.5">
                <ZoneBar placement={level.overall} labels />
              </div>
            </>
          ) : (
            <p className="text-[11px] leading-snug text-neutral-400">
              Aún sin nivel de conjunto: hacen falta {MIN_FOR_OVERALL} categorías medidas y tienes {level.measured}.{needed > 0 && pending.length > 0 ? ` Puedes sumar: ${pending.join(', ')}.` : ''}
            </p>
          )}
        </div>
      )}

      <ul className="mt-2 divide-y divide-white/[0.06] border-t border-white/[0.06]">
        {level.categories.map((c) => (
          <CategoryRow key={c.key} category={c} level={level} {...props} />
        ))}
      </ul>
    </section>
  );
}

/** De dónde salen las tablas con las que se compara. */
export function ReferenceSources() {
  return (
    <>
      <p className="mt-3 text-xs leading-relaxed text-neutral-500">Peso corporal, Pesado y Ligero no tienen referencia fuera: los ves contra ti en tus 8 categorías.</p>
      <p className="mt-2 text-[11px] leading-relaxed text-neutral-500" data-testid="ref-sources">
        Fuentes: OpenPowerlifting (openpowerlifting.org), dominio público. Fran: Mangine, Cebulla y Feito (2018), Sports Medicine - Open, CC BY 4.0. 5 km: tablas por edad de Alan Jones, CC0. Olímpicos: escala propia, orientativa.
      </p>
    </>
  );
}
