/**
 * «Cómo se hace» un WOD real de la biblioteca, sacado de su texto original en inglés: qué estructura tiene (rondas, tiempos, descansos), cómo se
 * agrupan sus movimientos, si el peso cambia de una ronda a otra y qué se anota. Solo traduce lo que reconoce sin ambigüedad: una frase que no
 * entiende se queda tal cual (en inglés) y, si no entiende ni la cabecera, devuelve null y la tarjeta enseña el original entero.
 */

export interface WodBullet {
  /** La línea del original sin la viñeta ni las cargas en libras. */
  text: string;
  /** El movimiento, sin repeticiones ni cargas (para saber cuándo se repite con otro peso). */
  name: string;
  /** Carga Rx en libras (la primera columna), si la línea la trae. */
  lb: number | null;
  star: boolean;
}

export interface WodSegment {
  /** «3 MIN», «MIN IMPAR»…; null si el tramo no va por reloj. */
  time: string | null;
  rest: boolean;
  /** «Después, 3 rondas», «Cada minuto, además:»… */
  title: string | null;
  bullets: WodBullet[];
}

export interface LoadStep {
  /** «R1», «Ronda de 21»… */
  label: string;
  lb: number;
}

export interface WodExplain {
  headline: string;
  summary: string;
  segments: WodSegment[];
  /** Avisos ya traducidos («La barra sale desde el suelo»). */
  extras: string[];
  /** Frases del original que no se traducen. */
  untranslated: string[];
  /** Carga distinta en cada ronda: la lista en libras tal como viene. */
  loadSteps: LoadStep[];
}

const ORIGINAL_MARK = 'Estructura original:';

/** El texto original guardado en la nota de un WOD real, si lo lleva. */
export function originalWodTextOf(notes: string | undefined): string | null {
  if (!notes) return null;
  const at = notes.indexOf(ORIGINAL_MARK);
  if (at < 0) return null;
  return notes.slice(at + ORIGINAL_MARK.length).trim() || null;
}

/** La nota sin lo que ya enseña la tarjeta (el original y el aviso de las cargas): queda el consejo de ritmo y el objetivo. */
export function notesWithoutOriginal(notes: string): string {
  const at = notes.indexOf(ORIGINAL_MARK);
  const head = at < 0 ? notes : notes.slice(0, at);
  return head.replace(/\s*WOD real de PushJerk \([^)]*\)\. Las cargas[^.]*\./, '').trim();
}

const LB = /(\d+)(?:\s*\/\s*\d+)?\s*(?:#|lbs?\b)/;
const LB_ALL = /\s*\(?\d+(?:\s*\/\s*\d+)?\s*(?:#|lbs?\b)\)?/g;

function bulletOf(line: string): WodBullet {
  const raw = line.replace(/^•\s*/, '');
  const lb = LB.exec(raw);
  const star = /\*/.test(raw);
  const text = raw.replace(LB_ALL, '').replace(/\*/g, '').trim();
  const name = text
    .toLowerCase()
    .replace(/^(?:max\s+|\d+(?:[-–]\d+)*\s*)(?:m\b|cal(?:orie)?s?\b)?\s*/, '')
    .trim();
  return { text, name, lb: lb ? Number(lb[1]) : null, star };
}

type Kind = 'rounds-time' | 'time' | 'ladder' | 'amrap' | 'amrap-ladder' | 'max' | 'emom' | 'every' | 'windows';

interface Header {
  kind: Kind;
  rounds?: number;
  minutes?: number;
  ladder?: string[];
  what?: string;
  alternating?: boolean;
  every?: string;
  partition?: boolean;
}

const WHAT: Record<string, string> = {
  reps: 'repeticiones',
  calories: 'calorías',
  cals: 'calorías',
  distance: 'metros',
  burpees: 'burpees',
  'cal/reps': 'calorías y repeticiones',
  'reps/calories': 'repeticiones y calorías',
  'reps/cals': 'repeticiones y calorías',
};

const ladderOf = (s: string) => s.split(/[-–]/).map((x) => x.trim());

function headerOf(line: string): Header | null {
  const l = line.toLowerCase().replace(/\s+/g, ' ').trim().replace(/[:,]$/, '');
  let m: RegExpExecArray | null;
  if ((m = /^(\d+) rounds? for time(?: of)?$/.exec(l))) return { kind: 'rounds-time', rounds: Number(m[1]) };
  if ((m = /^for time, (\d+) rounds?$/.exec(l))) return { kind: 'rounds-time', rounds: Number(m[1]) };
  if ((m = /^for time(, partition(?:ed)? (?:reps )?(?:how you like|any way|as desired))?$/.exec(l))) return { kind: 'time', partition: Boolean(m[1]) };
  if ((m = /^(\d+(?:[-–]\d+)+) reps?(?:\/(?:cals?|calories))?(?: for time)?(?: of)?$/.exec(l))) return { kind: 'ladder', ladder: ladderOf(m[1]) };
  if ((m = /^(\d+) min(?:ute)?s? amrap(?: \((?:climbing ladder)\))?(?: of)?$/.exec(l))) {
    return { kind: /climbing/.test(l) ? 'amrap-ladder' : 'amrap', minutes: Number(m[1]) };
  }
  if ((m = /^(\d+) min amrap (?:of |\()(\d+(?:[-–]\d+)+)\s*(?:…|\.{3})?\)?(?:\s*\+\d+)?(?: reps)?(?: of)?$/.exec(l))) {
    return { kind: 'amrap-ladder', minutes: Number(m[1]), ladder: ladderOf(m[2]) };
  }
  if (/^\d+ min amrap \(\d+:\d+\s*[-–]\s*\d+:\d+\)$/.test(l)) return { kind: 'windows' };
  if ((m = /^(\d+) rounds? for max (reps|calories|cals|distance|burpees|cal\/reps|reps\/calories|reps\/cals)$/.exec(l))) {
    return { kind: 'max', rounds: Number(m[1]), what: WHAT[m[2]] };
  }
  if ((m = /^(\d+) min (alternating )?emom$/.exec(l))) return { kind: 'emom', minutes: Number(m[1]), alternating: Boolean(m[2]) };
  if ((m = /^(\d+) min (alternating )?e(\d+)mom$/.exec(l))) return { kind: 'every', minutes: Number(m[1]), alternating: Boolean(m[2]), every: `${m[3]} min` };
  if ((m = /^every (\d+) (min|sec)(?:ute)?s? for (\d+) (min|round)(?:ute)?s?$/.exec(l))) {
    const every = `${m[1]} ${m[2] === 'sec' ? 's' : 'min'}`;
    return m[4] === 'min' ? { kind: 'every', every, minutes: Number(m[3]) } : { kind: 'every', every, rounds: Number(m[3]) };
  }
  return null;
}

/** Una línea que abre un tramo nuevo, o null si no es una de las que se reconocen. */
function segmentOf(line: string): Omit<WodSegment, 'bullets'> | null {
  const l = line.toLowerCase().replace(/\s+/g, ' ').trim().replace(/[:,]$/, '');
  let m: RegExpExecArray | null;
  const seg = (time: string | null, title: string | null = null, rest = false) => ({ time, title, rest });
  if ((m = /^(?:rest (\d+) min(?:ute)?s?|(\d+) min(?:ute)?s?:? rest)(?: \([^)]*\))?$/.exec(l))) return seg(`${m[1] ?? m[2]} MIN`, null, true);
  if ((m = /^(?:in )?(\d+) min(?:ute)?s?(?: complete)?$/.exec(l))) return seg(`${m[1]} MIN`);
  if ((m = /^(\d+) min(?:ute)?s? amrap(?: \(\d+:\d+\s*[-–]\s*\d+:\d+\))?$/.exec(l))) return seg(`${m[1]} MIN`);
  if (/^odd min(?:ute)?s?$/.test(l)) return seg('MIN IMPAR');
  if (/^even min(?:ute)?s?$/.test(l)) return seg('MIN PAR');
  if (/^(?:then(?:,)? )?immediately into$|^then, immediately into$|^directly into$/.test(l)) return seg(null, 'Sin parar, sigue con');
  if (/^then$/.test(l)) return seg(null, 'Después');
  if ((m = /^then,? (\d+) rounds?$/.exec(l))) return seg(null, `Después, ${m[1]} rondas`);
  if ((m = /^then,? (\d+(?:[-–]\d+)+) reps$/.exec(l))) return seg(null, `Después, ${m[1]}`);
  if (/^(?:while completing the above, )?(?:every minute(?: on the minute)?|at the top of every minute|every 1 min)(?:, starting (?:at|on) \d+:\d+)?(?:, perform)?$/.test(l)) {
    return seg(null, 'Además, al empezar cada minuto');
  }
  if (/^finish each round with$/.test(l)) return seg(null, 'Al final de cada ronda');
  if (/^start each round with$/.test(l)) return seg(null, 'Empieza cada ronda con');
  if (/^after each round$/.test(l)) return seg(null, 'Después de cada ronda');
  if (/^each time you drop from the bar(?:, perform)?$|^each time the athlete comes off the bar$/.test(l)) return seg(null, 'Cada vez que te sueltes de la barra');
  if (/^each time you break double unders$/.test(l)) return seg(null, 'Cada vez que cortes los double unders');
  return null;
}

function loadStepOf(line: string): LoadStep | null {
  const m = /^\*?\s*round (of )?(\d+)s?\s*:\s*(\d+)(?:\s*\/\s*\d+)?\s*(?:#|lbs?\b)/i.exec(line);
  if (!m) return null;
  return { label: m[1] ? `Ronda de ${m[2]}` : `R${m[2]}`, lb: Number(m[3]) };
}

interface Sentences {
  extras: string[];
  untranslated: string[];
  score: string | null;
}

function readSentence(raw: string, out: Sentences) {
  const s = raw.replace(/^\*+\s*/, '').trim();
  const l = s.toLowerCase();
  if (!s || /^(?:…|\.{3})$/.test(s)) return;
  if (/^goal\b|^repeat(?: workout)? from\b|^this is a repeat\b/.test(l)) return;
  const add = (t: string) => {
    if (!out.extras.includes(t)) out.extras.push(t);
  };
  let m: RegExpExecArray | null;
  if (/^(?:use one )?barbell starts (?:from|on) the (?:ground|floor)\.?$/.test(l)) return add('La barra sale desde el suelo.');
  if (/^\*?(?:front )?squats are from the rack\.?$/.test(l)) return add('Las sentadillas salen del rack.');
  if (/^increase (?:the )?weight(?: on the barbell)?(?: (?:each|after each) (?:round|set))?[.:]?$/.test(l)) return add('El peso sube en cada ronda.');
  if (/^partition (?:the )?reps (?:as desired|how you like)\.?$/.test(l)) return add('Reparte las repeticiones como quieras.');
  if (/^(?:…\s*)?(?:continue|repeat)(?: the| this)?(?: \+\d+(?: rep)?)? pattern until (?:time(?: is up| runs out)?)\.?$/.test(l)) {
    return add('Sigue subiendo igual hasta que se acabe el tiempo.');
  }
  // El tope escrito sale en su propia línea de la tarjeta (`wodTimeCapFor`).
  if (/^(?:\d+ min time cap|time cap:? \d+ min)\.?$/.test(l)) return;
  if ((m = /^score is (?:the )?total (?:number of )?(.+?)(?: completed)?\.?$/.exec(l))) {
    out.score = `Anotas el total de ${m[1]}.`;
    return;
  }
  out.untranslated.push(s);
}

const minutesOfTime = (time: string | null): number => (time ? Number(/^(\d+) MIN$/.exec(time)?.[1] ?? 0) : 0);
const fmtMin = (n: number) => `${n} min`;

/** «21, 15 y 9»; una escalera larga, «1, 2, 3… hasta 10». */
function ladderText(ladder: string[]): string {
  if (ladder.length > 5) return `${ladder.slice(0, 3).join(', ')}… hasta ${ladder[ladder.length - 1]}`;
  return `${ladder.slice(0, -1).join(', ')} y ${ladder[ladder.length - 1]}`;
}

function describe(h: Header, segments: WodSegment[], score: string | null): { headline: string; summary: string } {
  const work = segments.filter((s) => !s.rest && s.time);
  const rest = segments.filter((s) => s.rest);
  const workMin = work.reduce((n, s) => n + minutesOfTime(s.time), 0);
  const restMin = rest.reduce((n, s) => n + minutesOfTime(s.time), 0);
  // Con un movimiento «al máximo», el tiempo que queda no es descanso: es para él.
  const spare = segments.some((s) => s.bullets.some((b) => /^max/i.test(b.text))) ? ' En el «máx», sigue hasta que se acabe el tiempo.' : ' Lo que sobre es descanso.';
  switch (h.kind) {
    case 'rounds-time':
      return { headline: `${h.rounds} ${h.rounds === 1 ? 'ronda' : 'rondas'} por tiempo`, summary: `Haz las ${h.rounds} rondas lo más rápido posible. ${score ?? 'Anotas el tiempo.'}` };
    case 'time':
      return {
        headline: 'Por tiempo',
        summary: `${h.partition ? 'Haz todo, repartido como quieras' : 'Haz todo una vez, en orden'}, lo más rápido posible. ${score ?? 'Anotas el tiempo.'}`,
      };
    case 'ladder': {
      const ladder = h.ladder ?? [];
      return { headline: `${ladder.length > 5 ? `${ladder[0]} a ${ladder[ladder.length - 1]}` : ladder.join('-')} por tiempo`, summary: `De cada movimiento: primero ${ladder[0]}, y sigues con ${ladderText(ladder.slice(1))}. ${score ?? 'Anotas el tiempo.'}` };
    }
    case 'amrap':
      return { headline: `${h.minutes} min · todas las rondas que puedas`, summary: `Repite la lista en orden hasta que se acabe el tiempo. ${score ?? 'Anotas rondas y repeticiones sueltas.'}` };
    case 'amrap-ladder':
      return {
        headline: `${h.minutes} min · subiendo repeticiones`,
        summary: `${h.ladder ? `Cada vuelta haces más: ${h.ladder.join(', ')}…` : 'Cada vuelta haces más repeticiones.'} Sigue hasta que se acabe el tiempo. ${score ?? 'Anotas el total de repeticiones.'}`,
      };
    case 'max': {
      const rounds = h.rounds ?? 1;
      const total = rounds * (workMin + restMin) - (rest.length > 0 ? minutesOfTime(rest[rest.length - 1].time) : 0);
      const timed = workMin > 0;
      const maxOnes = segments.flatMap((s) => s.bullets).filter((b) => /^max\b/i.test(b.text));
      const what = h.what === 'repeticiones' && maxOnes.length === 1 ? maxOnes[0].text.replace(/^max\s+/i, '').toLowerCase() : h.what;
      const each = timed ? `Cada ronda: ${fmtMin(workMin)} de trabajo${restMin ? ` y ${fmtMin(restMin)} de descanso` : ''}. ` : '';
      return { headline: `${rounds} rondas${timed ? ` · ${fmtMin(total)}` : ''}`, summary: `${each}${score ?? `Anotas el total de ${what}.`}` };
    }
    case 'emom':
      return {
        headline: `EMOM ${h.minutes} min`,
        summary: `Al empezar cada minuto haz lo que toca.${spare}${h.alternating ? ' Vas alternando de un minuto a otro.' : ''}${score ? ` ${score}` : ''}`,
      };
    case 'every':
      return {
        headline: `Cada ${h.every} · ${h.minutes ? `${h.minutes} min en total` : `${h.rounds} rondas`}`,
        summary: `Empieza una ronda cada ${h.every}.${spare}${h.alternating ? ' Vas alternando de una a otra.' : ''}${score ? ` ${score}` : ''}`,
      };
    case 'windows':
      return {
        headline: `${work.length} tramos · ${fmtMin(workMin + restMin)}`,
        summary: `En cada tramo, repite sus movimientos hasta que se acabe su tiempo. ${score ?? 'Anotas el total de rondas y repeticiones.'}`,
      };
  }
}

export function explainWod(original: string): WodExplain | null {
  const lines = original
    .split('\n')
    .map((l) => l.replace(/­/g, '').trim())
    .filter(Boolean);
  if (lines.length === 0) return null;
  const header = headerOf(lines[0]);
  if (!header) return null;

  const segments: WodSegment[] = [];
  const open = (s: Omit<WodSegment, 'bullets'>) => segments.push({ ...s, bullets: [] });
  const loadSteps: LoadStep[] = [];
  const read: Sentences = { extras: [], untranslated: [], score: null };
  if (header.partition) read.extras.push('Reparte las repeticiones como quieras.');

  // En un WOD por tramos de reloj la primera línea ya es el primer tramo.
  const body = header.kind === 'windows' ? lines : lines.slice(1);
  for (const line of body) {
    if (line.startsWith('•')) {
      const bullet = bulletOf(line);
      if (segments.length === 0) open({ time: null, title: null, rest: false });
      const current = segments[segments.length - 1];
      if (/^rest\b/i.test(bullet.text)) current.rest = true;
      else if (current.rest) {
        open({ time: null, title: null, rest: false });
        segments[segments.length - 1].bullets.push(bullet);
      } else current.bullets.push(bullet);
      continue;
    }
    const segment = segmentOf(line);
    if (segment) {
      open(segment);
      continue;
    }
    const step = loadStepOf(line);
    if (step) {
      loadSteps.push(step);
      continue;
    }
    for (const sentence of line.split(/(?<=[.!?])\s+/)) readSentence(sentence, read);
  }

  const used = segments.filter((s) => s.rest || s.bullets.length > 0);
  return { ...describe(header, used, read.score), segments: used, extras: read.extras, untranslated: read.untranslated, loadSteps };
}

export interface WodEntryLoads {
  /** Por cada movimiento (en el orden de la tarjeta), la carga de cada tramo en el que sale; vacío si su carga no cambia. */
  byBullet: (number | null)[];
  /** Las cargas ronda a ronda y a qué movimiento de la tarjeta le tocan. */
  steps: { entry: number; loads: { label: string; kg: number }[] } | null;
}

const BAR_KG = 20;
const toPlate = (kg: number) => Math.round(kg / 2.5) * 2.5;
/** La carga que toca a `lb` si a la más pesada del original (`topLb`) le tocan tus `topKg`: nunca menos que la barra vacía. */
const scaleKg = (topKg: number, lb: number, topLb: number) => Math.max(Math.min(BAR_KG, topKg), toPlate((topKg * lb) / topLb));

/**
 * Los kilos cuando el original cambia el peso de una ronda (o tramo) a otra: tus kilos de la tarjeta son los de la tanda más pesada y las demás
 * bajan en la misma proporción que en el original. `entryKg` son las cargas de los movimientos de la tarjeta, en su orden.
 */
export function wodRoundLoads(explain: WodExplain, entryKg: (number | undefined)[]): WodEntryLoads {
  const bullets = explain.segments.flatMap((s) => s.bullets);
  const aligned = bullets.length === entryKg.length;

  const byBullet = bullets.map((b, i) => {
    const kg = aligned ? entryKg[i] : undefined;
    if (!kg || b.lb === null) return null;
    const same = bullets.filter((x) => x.name === b.name && x.lb !== null).map((x) => x.lb as number);
    const top = Math.max(...same);
    return new Set(same).size > 1 ? scaleKg(kg, b.lb, top) : null;
  });

  let steps: WodEntryLoads['steps'] = null;
  if (explain.loadSteps.length > 1) {
    const loaded = entryKg.map((kg, i) => ({ kg, i })).filter((e) => e.kg);
    // El movimiento marcado con «*»; si no, el que lleva carga y no trae la suya en su línea.
    const star = aligned ? loaded.find((e) => bullets[e.i].star) : undefined;
    const bare = aligned ? loaded.find((e) => bullets[e.i].lb === null) : undefined;
    const target = star ?? bare ?? (loaded.length === 1 ? loaded[0] : undefined);
    if (target) {
      const top = Math.max(...explain.loadSteps.map((s) => s.lb));
      steps = { entry: target.i, loads: explain.loadSteps.map((s) => ({ label: s.label, kg: scaleKg(target.kg as number, s.lb, top) })) };
    }
  }
  return { byBullet, steps };
}
