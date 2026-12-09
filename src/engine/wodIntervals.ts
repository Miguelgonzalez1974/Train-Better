/**
 * WODs por intervalos («5 rondas x AMRAP 3 min con 1 min de descanso entre rondas»): el tiempo total está fijado por el formato, así que no se anota
 * como resultado (el resultado son las repeticiones o rondas); solo se enseña como dato. Lee el texto del formato, o el texto original de un WOD real
 * («5 rounds for max reps: 3 min: … 1 min: Rest»), y devuelve los bloques y el descanso.
 */

export interface WodIntervals {
  /** Duración de cada bloque de trabajo, en segundos. */
  blocks: number[];
  /** Descanso entre bloques, en segundos (0 si los descansos van dentro de cada ronda). */
  restSeconds: number;
  /** Trabajo + descansos entre bloques (sin descanso tras el último), en segundos. */
  totalSeconds: number;
}

/** Un WOD real «N rounds for max reps» cuyas rondas se miden en minutos o segundos: lee un ciclo del texto original y lo repite N veces. */
function fromOriginalText(notes: string): WodIntervals | null {
  const at = notes.indexOf('Estructura original:');
  const text = at >= 0 ? notes.slice(at + 'Estructura original:'.length) : notes;
  const head = /(\d+) rounds? for max reps/i.exec(text);
  if (!head) return null;
  const n = Number(head[1]);
  if (n < 2) return null;
  const segments: { sec: number; rest: boolean }[] = [];
  for (const raw of text.slice(head.index + head[0].length).split('\n')) {
    const line = raw.replace(/^[\s•\-–]+/, '').trim();
    if (/^rounds? \d/i.test(line) || /^(barbell|score|note|goal)/i.test(line)) break;
    const t = /(\d+)\s*(min(?:ute)?s?|sec(?:ond)?s?)\b/i.exec(line);
    if (!t) {
      // «1 minute:» y, en la línea de debajo, «• Rest»: ese tramo es el descanso.
      if (/^rest\b/i.test(line) && segments.length > 0) segments[segments.length - 1].rest = true;
      continue;
    }
    const sec = Number(t[1]) * (/^min/i.test(t[2]) ? 60 : 1);
    if (sec > 0) segments.push({ sec, rest: /\brest\b/i.test(line) });
  }
  if (segments.length === 0 || segments.every((s) => s.rest)) return null;
  const cycle = segments.reduce((sum, s) => sum + s.sec, 0);
  const trailing = segments[segments.length - 1].rest ? segments[segments.length - 1].sec : 0;
  const total = n * cycle - trailing;
  if (total < 180 || total > 3600) return null;
  // Un solo descanso, al final de cada ronda: «5 × 3 min con 1 min de descanso».
  const restCount = segments.filter((s) => s.rest).length;
  if (trailing > 0 && restCount === 1) {
    const work = cycle - trailing;
    return { blocks: Array.from({ length: n }, () => work), restSeconds: trailing, totalSeconds: total };
  }
  return { blocks: Array.from({ length: n }, () => cycle), restSeconds: 0, totalSeconds: total };
}

export function wodIntervalsOf(format: string | undefined | null, notes?: string | null): WodIntervals | null {
  if (!format) return null;

  // Los que genera la app: «Al máximo · 5 x 3:00 (1:00 descanso) — puntúa reps totales».
  const own = /(\d+) x (\d+):(\d{2}) \((\d+):(\d{2}) descanso\)/i.exec(format);
  if (own) {
    const n = Number(own[1]);
    const work = Number(own[2]) * 60 + Number(own[3]);
    const restOwn = Number(own[4]) * 60 + Number(own[5]);
    if (n < 2 || work <= 0) return null;
    return { blocks: Array.from({ length: n }, () => work), restSeconds: restOwn, totalSeconds: n * work + (n - 1) * restOwn };
  }

  const rest = /con (\d+) min de descanso/i.exec(format) ?? /\((\d+) min de descanso/i.exec(format);
  if (!rest) return notes && /for max reps/i.test(format) ? fromOriginalText(notes) : null;
  const restSeconds = Number(rest[1]) * 60;
  let blocks: number[] | null = null;

  // «5 rondas x AMRAP 3 min …», «5 rondas de AMRAP 4 min …», «3 bloques AMRAP 5 …», «3 bloques de AMRAP 4 (…) …»
  const equal = /(\d+) (?:rondas|bloques)(?: x| de)? AMRAP (\d+)(?: min)?\b/i.exec(format);
  if (equal) blocks = Array.from({ length: Number(equal[1]) }, () => Number(equal[2]) * 60);

  // «Bloques AMRAP 2-2-2-3 con 1 min de descanso entre bloques»
  const listed = /bloques AMRAP (\d+(?:-\d+)+)/i.exec(format);
  if (!blocks && listed) blocks = listed[1].split('-').map((n) => Number(n) * 60);

  if (!blocks || blocks.length < 2 || blocks.some((b) => !(b > 0))) return null;
  const totalSeconds = blocks.reduce((sum, b) => sum + b, 0) + restSeconds * (blocks.length - 1);
  return { blocks, restSeconds, totalSeconds };
}

/** Minutos para leer: «3 min», «1,5 min»; si no caen en medios minutos, «15:40 min». */
function minText(sec: number): string {
  if (sec % 30 === 0) return `${String(sec / 60).replace('.', ',')} min`;
  return `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')} min`;
}

/** «5 × 3 min con 1 min de descanso · 19 min en total» (o «4 bloques (2-2-2-3 min)…» cuando no son iguales). */
export function describeWodIntervals(iv: WodIntervals): string {
  const same = iv.blocks.every((b) => b === iv.blocks[0]);
  const total = `${minText(Math.round(iv.totalSeconds))} en total`;
  if (iv.restSeconds === 0) return `${iv.blocks.length} rondas de ${minText(iv.blocks[0])} · ${total}`;
  const work = same ? `${iv.blocks.length} × ${minText(iv.blocks[0])}` : `${iv.blocks.length} bloques (${iv.blocks.map((b) => String(b / 60).replace('.', ',')).join('-')} min)`;
  return `${work} con ${minText(iv.restSeconds)} de descanso · ${total}`;
}
