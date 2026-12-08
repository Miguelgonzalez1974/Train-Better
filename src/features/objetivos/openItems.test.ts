import { describe, expect, it } from 'vitest';
import type { Goal, StrengthProgram } from '../../data/athlete/types';
import { makeMacro, makeProfile as fixtureProfile } from '../../engine/__fixtures';
import { buildOpenItems, objetivosRexLine } from './openItems';

const TODAY = '2026-11-04';

/** El perfil de pruebas trae un macrociclo de ejemplo: aquí parte sin ninguno para que cada caso ponga solo lo suyo. */
const makeProfile = (o: Parameters<typeof fixtureProfile>[0] = {}) => fixtureProfile({ macrocycles: [], ...o });

const goal = (extra: Partial<Goal>): Goal => ({
  id: 'g1',
  type: 'subir-pr',
  movementId: 'back-squat',
  targetDate: '2027-01-13',
  emphasis: 'moderado',
  createdAt: '2026-10-01',
  ...extra,
});

const program = (extra: Partial<StrengthProgram> = {}): StrengthProgram => ({
  id: 'p1',
  startDate: '2026-10-28',
  endDate: '2026-12-22',
  method: '531',
  lifts: [],
  ...extra,
});

describe('lo que tengo abierto', () => {
  it('sin nada guardado no hay nada abierto ni aviso', () => {
    const g = buildOpenItems(makeProfile({}), [], TODAY);
    expect(g.total).toBe(0);
    expect(g.pauseNote).toBeNull();
    expect([g.objetivos, g.fondo, g.viene, g.terminados].every((x) => x.length === 0)).toBe(true);
  });

  describe('objetivos', () => {
    it('un objetivo con levantamiento a tiempo va al día, con su barra y la raya de lo esperable', () => {
      const [item] = buildOpenItems(makeProfile({ goals: [goal({})] }), [], TODAY).objetivos;
      // El título es el levantamiento; el tipo de objetivo y la fecha van debajo.
      expect(item.title).toBe('Back Squat');
      expect(item.name).toBe('Back Squat');
      expect(item.chip).toEqual({ text: 'Al día', tone: 'good' });
      expect(item.pct).toBe(33);
      expect(item.tick).toBe(33);
      expect(item.sub).toMatch(/^Subir PR · 13 ene/);
      expect(item.actions).toEqual(['editar', 'terminar']);
      expect(item.facts[0]).toMatch(/60-75 %/);
    });

    it('con el énfasis intensivo cuenta el 90-95 % de los días', () => {
      expect(buildOpenItems(makeProfile({ goals: [goal({ emphasis: 'intensivo' })] }), [], TODAY).objetivos[0].facts[0]).toMatch(/90-95 %/);
    });

    it('pasada la mitad del plazo sin ningún test, el motor lo trata como atrasado y lo dice: falta un test', () => {
      const [item] = buildOpenItems(makeProfile({ goals: [goal({ createdAt: '2026-08-01', targetDate: '2026-12-01' })] }), [], TODAY).objetivos;
      expect(item.chip).toEqual({ text: 'Falta un test', tone: 'warn' });
      expect(item.facts.join(' ')).toMatch(/haz un test/);
      expect(item.facts.join(' ')).toMatch(/90 % o más/);
    });

    it('una competición cuenta los días, sin barra de avance', () => {
      const [item] = buildOpenItems(makeProfile({ goals: [goal({ type: 'preparar-competicion', movementId: undefined, targetDate: '2026-11-06', eventEndDate: '2026-11-07' })] }), [], TODAY).objetivos;
      expect(item.chip).toEqual({ text: 'Faltan 2 d', tone: 'accent' });
      expect(item.pct).toBeNull();
      expect(item.sub).toMatch(/del 6 nov al 7 nov/);
    });

    it('un objetivo sin levantamiento (resistencia) va "en marcha" y no lleva la raya', () => {
      const [item] = buildOpenItems(makeProfile({ goals: [goal({ type: 'elevar-resistencia', movementId: undefined })] }), [], TODAY).objetivos;
      expect(item.chip).toEqual({ text: 'En marcha', tone: 'good' });
      expect(item.tick).toBeNull();
    });

    it('uno vencido va a terminados y solo se puede terminar', () => {
      const g = buildOpenItems(makeProfile({ goals: [goal({ targetDate: '2026-10-20' })] }), [], TODAY);
      expect(g.objetivos).toHaveLength(0);
      expect(g.total).toBe(0);
      expect(g.terminados[0].actions).toEqual(['terminar']);
      expect(g.terminados[0].chip.text).toBe('Vencido');
    });

    it('van ordenados por fecha: el más cercano primero', () => {
      const g = buildOpenItems(makeProfile({ goals: [goal({ id: 'lejos', targetDate: '2027-03-01' }), goal({ id: 'cerca', targetDate: '2026-12-01' })] }), [], TODAY);
      expect(g.objetivos.map((i) => i.refId)).toEqual(['cerca', 'lejos']);
    });
  });

  describe('plan de fondo', () => {
    const macro = makeMacro({ id: 'otono', label: 'Macrociclo otoño', startDate: '2026-09-23', endDate: '2026-12-16' });

    it('el macrociclo activo sale en marcha, con su semana, su fase y su avance', () => {
      const [item] = buildOpenItems(makeProfile({ macrocycles: [macro] }), [], TODAY).fondo;
      expect(item.kind).toBe('macro');
      expect(item.chip).toEqual({ text: 'En marcha', tone: 'good' });
      expect(item.sub).toMatch(/semana 7 de 12/);
      expect(item.sub).toMatch(/hasta el 16 dic/);
      expect(item.pct).toBe(58);
      expect(item.actions).toEqual(['editar', 'plan', 'eliminar']);
    });

    it('los macrociclos futuros esperan en "lo que viene" y los pasados van a terminados', () => {
      const future = makeMacro({ id: 'invierno', label: 'Invierno', startDate: '2026-12-16', endDate: '2027-03-10' });
      const past = makeMacro({ id: 'verano', label: 'Verano', startDate: '2026-04-01', endDate: '2026-08-01' });
      const g = buildOpenItems(makeProfile({ macrocycles: [macro, future, past] }), [], TODAY);
      expect(g.viene.map((i) => i.refId)).toEqual(['invierno']);
      expect(g.viene[0].chip.text).toBe('Programado');
      expect(g.terminados.map((i) => i.refId)).toEqual(['verano']);
      expect(g.total).toBe(2);
    });

    it('si dos macrociclos se pisan, solo el que usa el motor cuenta como activo', () => {
      const other = makeMacro({ id: 'otro', label: 'Otro', startDate: '2026-10-01', endDate: '2026-12-01' });
      const g = buildOpenItems(makeProfile({ macrocycles: [macro, other] }), [], TODAY);
      expect(g.fondo).toHaveLength(1);
      expect(g.viene.map((i) => i.refId)).toContain('otro');
    });

    it('con un programa de fuerza activo, manda él: el macrociclo y los objetivos quedan en pausa y sale el aviso', () => {
      const g = buildOpenItems(makeProfile({ macrocycles: [macro], goals: [goal({})], strengthPrograms: [program()] }), [], TODAY);
      expect(g.fondo.map((i) => i.kind)).toEqual(['programa', 'macro']);
      expect(g.fondo[0].chip).toEqual({ text: 'Manda ahora', tone: 'accent' });
      expect(g.fondo[0].sub).toMatch(/semana 2 de 8/);
      expect(g.fondo[1].chip.text).toBe('En pausa');
      expect(g.fondo[1].dim).toBe(true);
      expect(g.objetivos[0].chip.text).toBe('En pausa');
      expect(g.objetivos[0].facts[0]).toMatch(/22 dic/);
      expect(g.pauseNote).toMatch(/22 dic/);
    });

    it('un programa solo sin nada que pausar no saca el aviso', () => {
      expect(buildOpenItems(makeProfile({ strengthPrograms: [program()] }), [], TODAY).pauseNote).toBeNull();
    });

    it('un programa futuro espera, y uno ya acabado va a terminados', () => {
      const g = buildOpenItems(makeProfile({ strengthPrograms: [program({ id: 'futuro', startDate: '2027-01-05', endDate: '2027-03-01' }), program({ id: 'viejo', startDate: '2026-08-01', endDate: '2026-09-30' })] }), [], TODAY);
      expect(g.viene.map((i) => i.refId)).toEqual(['futuro']);
      expect(g.terminados.map((i) => i.refId)).toEqual(['viejo']);
    });

    it('la rampa vigente sale con sus semanas; una ya agotada va a terminados', () => {
      const live = buildOpenItems(makeProfile({ intensityRamp: { startDate: '2026-11-01', strengthWeeks: 4, olyWeeks: 4, wodWeeks: 3 } }), [], TODAY);
      expect(live.fondo[0].kind).toBe('rampa');
      expect(live.fondo[0].sub).toMatch(/fuerza semana 1\/4/);
      expect(live.fondo[0].pct).toBe(0);
      const done = buildOpenItems(makeProfile({ intensityRamp: { startDate: '2026-09-01', strengthWeeks: 2, olyWeeks: 2, wodWeeks: 1 } }), [], TODAY);
      expect(done.fondo).toHaveLength(0);
      expect(done.terminados[0].actions).toEqual(['quitar']);
    });
  });

  it('el total cuenta lo abierto de todos los bloques y no lo terminado', () => {
    const g = buildOpenItems(
      makeProfile({
        goals: [goal({}), goal({ id: 'viejo', targetDate: '2026-10-10' })],
        macrocycles: [makeMacro({ id: 'm', label: 'M', startDate: '2026-09-23', endDate: '2026-12-16' })],
        intensityRamp: { startDate: '2026-11-01', strengthWeeks: 4, olyWeeks: 4, wodWeeks: 3 },
      }),
      [],
      TODAY,
    );
    expect(g.total).toBe(3);
    expect(g.terminados).toHaveLength(1);
  });
});

describe('la frase del Rex fijo', () => {
  const line = (profile: ReturnType<typeof makeProfile>) => objetivosRexLine(buildOpenItems(profile, [], TODAY), profile, TODAY);

  it('un objetivo atrasado manda sobre lo demás', () => {
    expect(line(makeProfile({ goals: [goal({ createdAt: '2026-08-01', targetDate: '2026-12-01' })] }))).toBe('A tu objetivo de Back Squat le falta un test para saber cómo vas.');
  });

  it('sin atrasos, la sesión por la que va el programa que convive con el macro', () => {
    const texas = program({ method: 'texas', startDate: '2026-11-02', endDate: '2027-01-03', companion: { weekdays: [0, 2, 4], weeks: 8, cursor: 6, deferrals: 0 } });
    expect(line(makeProfile({ strengthPrograms: [texas] }))).toMatch(/va por la sesión 7 de 24\.$/);
  });

  it('un macro que empieza esta semana', () => {
    expect(line(makeProfile({ macrocycles: [makeMacro({ id: 'm', label: 'M', startDate: '2026-11-05', endDate: '2027-02-01' })] }))).toBe('Mañana empieza tu macro.');
  });

  it('sin nada que destacar, cuenta lo que tienes abierto', () => {
    expect(line(makeProfile({}))).toMatch(/No tienes nada abierto/);
    expect(line(makeProfile({ goals: [goal({})] }))).toMatch(/^Tienes 1 abierto/);
  });
});

describe('objetivos con meta en kilos', () => {
  const kgGoal = (extra: Partial<Goal> = {}): Goal => goal({ targetKg: 190, startKg: 170, createdAt: '2026-10-01', targetDate: '2027-01-13', ...extra });

  it('la barra mide los kilos recorridos, el sub dice la meta y el detalle da los numeros', () => {
    const profile = makeProfile({ goals: [kgGoal()], prs: { ...fixtureProfile({}).prs, backSquat: 180 } });
    const [item] = buildOpenItems(profile, [], TODAY).objetivos;
    expect(item.pct).toBe(50);
    expect(item.title).toBe('Back Squat a 190 kg');
    expect(item.sub).toMatch(/13 ene/);
    // La cifra grande: de dónde partes a dónde vas, y lo que falta.
    expect(item.figure).toEqual({ main: '180', rest: '→ 190 kg', note: 'te faltan 10 kg' });
    expect(item.facts[0]).toMatch(/Te faltan 10 kg: necesitas subir/);
    expect(item.facts.join(' ')).toMatch(/A este ritmo llegarías/);
    expect(item.legend).toMatch(/en kilos/);
  });

  it('el chip dice conseguida o por detrás (también cuando a tu ritmo no llegas), igual en todas las metas', () => {
    const chip = (kg: number, extra: Partial<Goal> = {}) => buildOpenItems(makeProfile({ goals: [kgGoal(extra)], prs: { ...fixtureProfile({}).prs, backSquat: kg } }), [], TODAY).objetivos[0].chip;
    expect(chip(190)).toEqual({ text: 'Conseguida', tone: 'good' });
    expect(chip(172, { targetKg: 185 })).toEqual({ text: 'Por detrás', tone: 'warn' });
    expect(chip(171, { targetKg: 260 })).toEqual({ text: 'Por detrás', tone: 'warn' });
  });

  it('sin meta en kilos nada cambia', () => {
    const [item] = buildOpenItems(makeProfile({ goals: [goal({})] }), [], TODAY).objetivos;
    expect(item.sub).toMatch(/13 ene/);
    expect(item.figure).toBeUndefined();
    expect(item.legend).not.toMatch(/kilos/);
  });
});

describe('metas de gimnásticos con foco de skill', () => {
  const gym = (movementId: string): Goal => goal({ type: 'mejorar-gimnasticos', movementId });

  it('el muscle-up en barra enseña el paso de la escalera en que estás', () => {
    const profile = makeProfile({ goals: [gym('bar-muscle-up')], skillFocus: { mu: { step: 1, since: TODAY } } });
    const [item] = buildOpenItems(profile, [], TODAY).objetivos;
    expect(item.figure?.main).toBe('Paso 2');
    expect(item.figure?.rest).toMatch(/^de 4 · /);
  });

  it('el handstand walk también; otra habilidad o el muscle-up de anillas con foco en barra, no', () => {
    const hsw = buildOpenItems(makeProfile({ goals: [gym('handstand-walk')] }), [], TODAY).objetivos[0];
    expect(hsw.figure?.main).toMatch(/^Paso [0-9]$/);
    expect(hsw.figure?.rest).toMatch(/^de 5 · /);
    expect(buildOpenItems(makeProfile({ goals: [gym('ring-muscle-up')] }), [], TODAY).objetivos[0].figure).toBeUndefined();
    expect(buildOpenItems(makeProfile({ goals: [gym('pull-up')] }), [], TODAY).objetivos[0].figure).toBeUndefined();
  });
});
