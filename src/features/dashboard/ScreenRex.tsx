import type { ComponentProps } from 'react';
import { RexCorner, type LabSection } from './RexCorner';
import type { RexScreen } from './rexAskRouter';
import type { AskAnswer } from './rexAsk';
import type { RexAction, RexSuggestion, RexTarget } from './rexDashboard';

/**
 * El Rex de las pantallas que no llevan su propia cola de sugerencias (Nutrición, Objetivos, Planificación sin sesión): el mismo Rex, en el
 * mismo sitio, con una frase y, si hace falta, un botón. Dentro de RexLab solo enseña esa frase y su
 * botón; el lab propio de cada pantalla llegará aparte.
 */
export function ScreenRex({
  id,
  lead,
  text,
  tone = 'info',
  mood = 'idle',
  actions = [],
  onAction,
  ask,
  lab,
  hints,
  screen,
  tileContext,
}: {
  /** En qué pantalla está (decide qué atajos suben en el panel) y cómo está el momento. */
  screen?: RexScreen;
  tileContext?: ComponentProps<typeof RexCorner>['tileContext'];
  id: string;
  lead: string;
  text: string;
  tone?: NonNullable<RexSuggestion['tone']>;
  mood?: RexSuggestion['mood'];
  actions?: RexAction[];
  onAction?: (target: RexTarget) => void;
  /** La caja de RexLab de esta pantalla, sus atajos y sus opciones. */
  ask?: (text: string) => AskAnswer | 'close';
  lab?: LabSection[];
  /** Frases que Rex entiende en esta pantalla y que no tienen botón: rotan en el hueco de la caja. */
  hints?: readonly string[];
}) {
  const suggestion: RexSuggestion = { id, priority: 50, lead, text: `${lead} ${text}`, tone, mood, actions, dismissible: false };
  return (
    <RexCorner
      ask={ask}
      lab={lab}
      hints={hints}
      screen={screen}
      tileContext={tileContext}
      returnsToPanel={false}
      showDate={false}
      suggestion={suggestion}
      waiting={0}
      typedAlready
      onAction={onAction ?? (() => undefined)}
      onDismiss={() => undefined}
      onNext={() => undefined}
      onTyped={() => undefined}
    />
  );
}
