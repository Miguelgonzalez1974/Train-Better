import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Timer, Pause, Play, RotateCcw, X, Minus, Plus, Maximize2, Minimize2 } from 'lucide-react';
import { saveOtherClock } from '../../lib/otherClock';
import { ClockWhatPicker, CLOCK_OTHER_DEFAULT } from './ClockWhatPicker';
import { capStep, capView, clockStopToRecord, readClockRuns, recordClockSeen, recordClockStop } from './workoutClockResult';
import type { WodCap } from '../../engine/wodCap';
import { clockBus, clockState, type ClockScope } from '../../lib/clockState';
import { WodRibbon } from './WodRibbon';
import { RexPaceCard } from './RexPaceCard';
import { ClockGauge } from './ClockGauge';
import { HeartRatePanel, StripBpm, useShownBpm } from './HeartRate';
import { WodHeartCard } from './WodHeartCard';
import { wodHeart } from '../../lib/wodHeartRecorder';
import { CurveNotice } from '../shell/CurveNotice';
import { planSeconds, planSimple, planSingleAmrap, planState, ghostMark, planTap, planHasRest, type ClockEvent, type ClockPlan, type PlanState } from '../../engine/wodClockPlan';
import { WodCards } from './WodCards';
import { amrapDeltaText, amrapStanding, deltaText, ghostPosition, liveDelta, marksToSegments, trackTotal, withReps, type Ghost, type TrackMode, type WodTrackInfo } from '../../engine/wodGhost';
import { paceGhost, type PaceTip } from '../../engine/wodPace';

/**
 * El modo fantasma de una parte del WOD (ver `engine/wodGhost.ts`): de qué tramos consta, el fantasma que toca para cada forma de
 * cronometrar y si viene apagado (día suave, de descarga, con semáforo ámbar o rojo: ahí no se empuja).
 */
export interface TrackConfig {
  info: WodTrackInfo;
  ghostFor: (mode: TrackMode) => Ghost | null;
  ghostDefaultOff: boolean;
  /** La pauta de ritmo de Rex para este WOD (ver `engine/wodPace.ts`), o null si no tiene nada que decir. */
  paceFor?: () => PaceTip | null;
}

/** La tira de tarjetas de una parte del WOD (ver `engine/wodClockPlan.ts`): los tramos y tus tiempos por movimiento de la vez anterior. */
export interface CardsConfig {
  plan: ClockPlan;
  previous: { date: string; seconds: number[]; totalSeconds: number } | null;
}

/** Cuántas casillas de ronda caben en la cinta de un AMRAP (si haces más, la cinta se desplaza). */
const AMRAP_WINDOW = 18;

const SHORT_MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const shortDate = (iso: string) => `${Number(iso.slice(8, 10))} ${SHORT_MONTHS[Number(iso.slice(5, 7)) - 1]}`;

const PRESETS = [60, 90, 120, 180];
const PRE_START_SECONDS = 10;
const TABATA_DEFAULT_WORK = 20;
const TABATA_DEFAULT_REST = 10;
const TABATA_DEFAULT_ROUNDS = 8;
const EMOM_DEFAULT_INTERVAL = 60;
const EMOM_DEFAULT_ROUNDS = 10;

type TimerMode = 'rest' | 'workout' | 'emom' | 'tabata';

/**
 * La caja de la cinta del reloj cerrado. Flota sobre todo, también sobre las tarjetas de anotar, así que publica lo que ocupa
 * (cinta y aviso de la curva) en `--clock-strip-h` para que lo de debajo baje y no quede tapado. La vista previa no publica nada.
 */
function localIsoToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function ClockStripBox({ preview, children }: { preview: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || preview) return;
    const root = document.documentElement;
    const report = () => root.style.setProperty('--clock-strip-h', `${Math.ceil(el.getBoundingClientRect().height)}px`);
    report();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(report);
    observer?.observe(el);
    return () => {
      observer?.disconnect();
      root.style.removeProperty('--clock-strip-h');
    };
  }, [preview]);
  return (
    <div ref={ref} role="region" aria-label="Reloj del entreno" data-clock-strip className={`fixed inset-x-0 top-0 ${preview ? 'z-[55]' : 'z-40'} px-3 pt-[calc(0.5rem+env(safe-area-inset-top))] md:left-[17rem] md:px-6`}>
      {children}
    </div>
  );
}

function mmss(total: number): string {
  const s = Math.max(0, Math.round(total));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Pitido corto sin assets — oscilador de Web Audio. Silencioso si el navegador no lo permite. */
function beep(freq = 880, ms = 500) {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + ms / 1000);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + ms / 1000);
    osc.onended = () => ctx.close();
  } catch {
    /* sin sonido, no pasa nada */
  }
}

type WakeLockSentinelLike = { release: () => Promise<void>; addEventListener?: (type: string, cb: () => void) => void };
type NavigatorWithWakeLock = Navigator & { wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> } };

const SCREEN_LOCK_KEY = 'train-better:screen-lock';

/** Preferencia del atleta ("mantener pantalla activa") — encendida por defecto la primera vez. */
function readScreenLockPref(): boolean {
  try {
    const v = localStorage.getItem(SCREEN_LOCK_KEY);
    return v === null ? true : v === '1';
  } catch {
    return true;
  }
}

/**
 * Screen Wake Lock API a bajo nivel — solo pide/suelta, sin decidir cuándo. Soportada en
 * Chrome/Android en cualquier pestaña y en Safari/iOS 16.4+ **solo si la app está instalada en la
 * pantalla de inicio** (en Safari normal la propiedad puede existir pero la petición se rechaza en
 * silencio). El llamador decide cuándo pedirla — mejor dentro del propio gesto del usuario (pulsar
 * "Empezar"), porque algunos navegadores exigen que la petición ocurra pegada a esa interacción.
 */
function useWakeLock(): { held: boolean; supported: boolean; request: () => void; release: () => void } {
  const [held, setHeld] = useState(false);
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;

  const release = useCallback(() => {
    sentinelRef.current?.release().catch(() => {});
    sentinelRef.current = null;
    setHeld(false);
  }, []);

  const request = useCallback(() => {
    const nav = navigator as NavigatorWithWakeLock;
    if (!nav.wakeLock) return;
    nav.wakeLock
      .request('screen')
      .then((sentinel) => {
        sentinelRef.current = sentinel;
        setHeld(true);
        sentinel.addEventListener?.('release', () => setHeld(false));
      })
      .catch(() => setHeld(false));
  }, []);

  useEffect(() => () => release(), [release]);

  return { held, supported, request, release };
}

/** Interruptor "mantener pantalla activa" — compartido entre Entreno y Tabata. */
function ScreenLockToggle({
  screenLockOn,
  supported,
  onChange,
}: {
  screenLockOn: boolean;
  supported: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2">
      <span className="text-xs font-semibold text-neutral-300">Mantener pantalla activa</span>
      <button
        role="switch"
        aria-checked={screenLockOn}
        aria-label="Mantener pantalla activa durante el entreno"
        onClick={() => onChange(!screenLockOn)}
        disabled={!supported}
        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors duration-200 disabled:opacity-30 ${
          screenLockOn ? 'bg-brand-neon' : 'bg-white/15'
        }`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-black/80 transition-transform duration-200 ${
            screenLockOn ? 'translate-x-4' : 'translate-x-0.5'
          }`}
        />
      </button>
    </div>
  );
}

/** Frase de estado del wake lock — compartida entre Entreno y Tabata (cada una con su propio `running`). */
function WakeLockStatusLine({
  supported,
  screenLockOn,
  running,
  held,
}: {
  supported: boolean;
  screenLockOn: boolean;
  running: boolean;
  held: boolean;
}) {
  return (
    <p className="mb-2 mt-1.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-neutral-500">
      <span className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${held ? 'bg-brand-neon' : 'bg-neutral-600'}`} aria-hidden="true" />
      {!supported
        ? 'Tu navegador no permite mantener la pantalla activa.'
        : !screenLockOn
          ? 'Desactivado — la pantalla puede apagarse sola.'
          : !running
            ? 'Se activará al pulsar Empezar.'
            : held
              ? 'Pantalla activa mientras entrenas.'
              : 'No se pudo activar — si estás en iPhone, añade la app a tu pantalla de inicio; si no, revisa el ahorro de batería.'}
    </p>
  );
}

type ClockTone = 'neon' | 'gold' | 'orange';
const TONE_TEXT: Record<ClockTone, string> = { neon: 'text-brand-neon', gold: 'text-brand-gold', orange: 'text-brand-orange' };
const TONE_BG: Record<ClockTone, string> = { neon: 'bg-brand-neon', gold: 'bg-brand-gold', orange: 'bg-brand-orange' };
const TONE_TINT: Record<ClockTone, string> = { neon: 'bg-brand-neon/25', gold: 'bg-brand-gold/25', orange: 'bg-brand-orange/30' };

/**
 * La cifra del tiempo en el panel del reloj (el de dentro de la pantalla, no el de pantalla completa): con la pulsera conectada va dentro del
 * arco de zonas de pulso, más pequeña que sola; sin ella, la cifra grande de siempre. `orange`: terminado, último minuto o límite alcanzado.
 */
function PanelClock({ time, orange, small }: { time: string; orange: boolean; small?: boolean }) {
  const { connected } = useShownBpm();
  if (!connected) {
    return <p className={`py-1 text-center ${small ? 'text-[4.5rem]' : 'text-[5.5rem]'} font-bold leading-none tabular-nums ${orange ? 'text-brand-orange' : 'text-white'}`}>{time}</p>;
  }
  return (
    <div className="relative mx-auto my-1 h-52 w-full max-w-[17rem]">
      <ClockGauge time={time} backing={false} timeClass={orange ? 'text-brand-orange' : 'text-white'} />
    </div>
  );
}

interface FullscreenClockProps {
  label: string;
  sub?: string;
  time: string;
  tone: ClockTone;
  /** Colorea el fondo entero (Tabata: trabajo/descanso; terminado): se distingue de lejos sin leer nada. */
  tint?: boolean;
  primary: { label: string; running: boolean; onClick: () => void };
  onReset?: () => void;
  extras?: { label: string; onClick: () => void }[];
  rounds?: { value: number; onAdd: () => void; onSub: () => void };
  /** Modo fantasma: sustituye al contador de rondas por la cinta de tramos y un botón grande que cierra el tramo activo. */
  track?: { ribbon: ReactNode; ribbonWide: ReactNode; roundLine: string; delta: string | null; deltaGood: boolean; neutral?: boolean; buttonLabel: string; finished: boolean; canUndo: boolean; onTap: () => void; onUndo: () => void };
  /** Barra de avance hasta un límite (time cap): `warn` la pone en naranja (último minuto o límite alcanzado). */
  progress?: { value: number; warn: boolean };
  onClose: () => void;
}

/**
 * Colores FIJOS del tema oscuro para la pantalla completa. El tema claro cambia `white`, los grises y los colores de marca
 * (a oscuros), pero esta pantalla es siempre negra: sin esto el texto sale gris oscuro sobre negro. Se pisan solo aquí,
 * con las variables del tema (un poco más vivos el dorado y el naranja, para leerlos de lejos).
 */
const CLOCK_COLORS = {
  colorScheme: 'dark',
  '--c-white': '255 255 255',
  '--c-n-100': '255 255 255',
  '--c-n-200': '245 245 245',
  '--c-n-300': '229 229 229',
  '--c-n-400': '212 212 212',
  '--c-n-500': '163 163 163',
  '--c-n-600': '115 115 115',
  '--c-brand-orange': '255 122 26',
  '--c-brand-gold': '250 204 21',
  '--c-brand-neon': '74 222 128',
} as CSSProperties;

/**
 * Reloj a pantalla completa para verlo de lejos (el móvil apoyado en el suelo o la pared): la cifra ocupa toda la
 * pantalla, apaisado se pone al lado el contador de rondas y los botones van abajo, grandes y con colores sólidos. Es la
 * misma máquina del reloj de siempre; esto solo cambia cómo se ve.
 */
function FullscreenClock({ label, sub, time, tone, tint, primary, onReset, extras, rounds, track, progress, onClose }: FullscreenClockProps) {
  const { connected } = useShownBpm();
  // Apaisado (el móvil tumbado, poca altura): el título y el cierre van encima del reloj, sin fila propia, y los botones en la columna de la
  // derecha, bajo las rondas o el botón del tramo. Así el arco ocupa casi toda la altura y nada se solapa. Vertical no cambia.
  const sideTop = progress ? 'landscape:pt-14' : 'landscape:pt-12';
  // Con el botón del tramo en pantalla, «Pausa» queda pequeña y gris: con fatiga se pulsaba en vez de «hecho». Parado, el botón vuelve a ser grande.
  const quiet = Boolean(track) && primary.running;
  const controls = (
    <div className={`flex items-stretch gap-2 ${quiet ? 'justify-between' : ''}`}>
      {extras?.map((e) => (
        <button key={e.label} onClick={e.onClick} className="rounded-2xl border-2 border-white/30 px-6 py-4 text-lg font-bold text-white active:bg-white/20 landscape:px-4 landscape:py-2.5 landscape:text-base">
          {e.label}
        </button>
      ))}
      <button
        onClick={primary.onClick}
        className={
          quiet
            ? 'flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-6 py-2.5 text-sm font-bold text-neutral-300 active:bg-white/25'
            : `flex flex-1 items-center justify-center gap-2 rounded-2xl py-4 text-2xl font-extrabold text-black active:opacity-80 landscape:py-2.5 landscape:text-xl ${TONE_BG[tone]}`
        }
      >
        {primary.running ? <Pause size={quiet ? 16 : 26} strokeWidth={3} /> : <Play size={26} strokeWidth={3} />}
        {primary.label}
      </button>
      {onReset && (
        <button
          onClick={onReset}
          aria-label="Reiniciar"
          className={quiet ? 'rounded-xl bg-white/10 px-4 py-2.5 text-neutral-300 active:bg-white/25' : 'rounded-2xl border-2 border-white/30 px-5 py-4 text-white active:bg-white/20 landscape:px-4 landscape:py-2.5'}
        >
          <RotateCcw size={quiet ? 18 : 24} strokeWidth={2.5} />
        </button>
      )}
    </div>
  );
  return (
    <div className="fixed inset-0 z-[60] flex flex-col gap-2 bg-black p-4 landscape:pl-[max(1rem,env(safe-area-inset-left))] landscape:pr-[max(1rem,env(safe-area-inset-right))]" style={CLOCK_COLORS} role="dialog" aria-label="Reloj a pantalla completa">
      <div aria-hidden="true" className={`pointer-events-none absolute inset-0 transition-colors duration-300 ${tint ? TONE_TINT[tone] : ''}`} />
      {progress && (
        <div className="relative z-10 h-3 shrink-0 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-label="Avance hasta el límite de tiempo" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.value * 100)}>
          <div className={`h-full rounded-full transition-[width] duration-200 ${progress.warn ? 'bg-brand-orange' : 'bg-brand-neon'}`} style={{ width: `${Math.round(progress.value * 1000) / 10}%` }} />
        </div>
      )}
      {/* Vertical: el título arriba, en su fila. Apaisado: flotando sobre la esquina del reloj (a la derecha, la ronda, la diferencia con el fantasma y el cierre). */}
      <div className={`relative z-10 order-first flex items-center justify-between gap-3 landscape:pointer-events-none landscape:absolute landscape:inset-x-4 landscape:z-20 ${progress ? 'landscape:top-9' : 'landscape:top-3'}`}>
        {/* Apaisado, en una sola línea y a lo ancho del reloj: apilado y estrecho, el texto de abajo quedaba tapado por la cifra. */}
        <div className="min-w-0 landscape:flex landscape:max-w-[60%] landscape:items-baseline landscape:gap-3">
          <p className={`truncate font-extrabold uppercase tracking-[0.12em] text-2xl landscape:shrink-0 landscape:text-xl ${TONE_TEXT[tone]}`}>{label}</p>
          {sub && <p className="truncate text-lg font-semibold text-white landscape:text-base">{sub}</p>}
        </div>
        {track && (
          <div className="ml-auto hidden shrink-0 items-baseline gap-3 landscape:flex" aria-live="polite">
            <p className="text-base font-semibold text-neutral-300">{track.roundLine}</p>
            {track.delta !== null && <p className={`text-2xl font-black tabular-nums ${track.neutral ? 'text-neutral-200' : track.deltaGood ? 'text-brand-neon' : 'text-brand-orange'}`}>{track.delta}</p>}
          </div>
        )}
        <div className="flex shrink-0 items-center gap-3 landscape:pointer-events-auto">
          <button onClick={onClose} aria-label="Salir de pantalla completa" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/15 text-white active:bg-white/30">
            <Minimize2 size={22} />
          </button>
        </div>
      </div>

      <div className="relative z-10 flex min-h-0 flex-1 flex-col items-stretch gap-3 landscape:flex-row">
        {/* Apaisado, con texto bajo el título: el reloj empieza por debajo de esa línea. */}
        <div className={`relative flex min-h-0 flex-1 items-center justify-center ${sub ? 'landscape:mt-9' : ''}`}>
          {/* Con la pulsera conectada, el tiempo va dentro del arco de zonas de pulso; sin ella, como siempre. */}
          {connected ? (
            <ClockGauge time={time} />
          ) : (
            <p
              className={`font-black leading-none tabular-nums text-white ${track ? '[font-size:min(30vh,15vw)] landscape:[font-size:min(40vh,20vw)]' : ''}`}
              style={track ? undefined : { fontSize: 'min(48vh, 27vw)' }}
              aria-live="off"
            >
              {time}
            </p>
          )}
        </div>
        {track && (
          <>
            {/* Vertical: delta, cinta y botón en una columna bajo el reloj. */}
            <div className="flex min-h-0 shrink-0 flex-col justify-center gap-3 landscape:hidden" aria-live="polite">
              <div className="flex items-baseline justify-between gap-3">
                <p className={`text-3xl font-black tabular-nums ${track.delta === null || track.neutral ? 'text-neutral-300' : track.deltaGood ? 'text-brand-neon' : 'text-brand-orange'}`}>{track.delta ?? track.roundLine}</p>
                {track.delta !== null && <p className="text-base font-semibold text-neutral-300">{track.roundLine}</p>}
              </div>
              {track.ribbon}
              <div className="flex items-stretch gap-2">
                <button onClick={track.onTap} disabled={track.finished} className="flex flex-1 items-center justify-center rounded-2xl bg-brand-neon py-5 text-2xl font-black text-black active:opacity-80 disabled:opacity-40">
                  {track.buttonLabel}
                </button>
                <button onClick={track.onUndo} disabled={!track.canUndo} className="rounded-2xl border-2 border-white/30 px-5 text-base font-bold text-white active:bg-white/20 disabled:opacity-30">
                  Deshacer
                </button>
              </div>
            </div>
            {/* Apaisado: el botón del tramo a la derecha del reloj, con Deshacer, Pausa y Reiniciar debajo; la cinta va aparte, a todo lo ancho. */}
            <div className={`hidden min-h-0 shrink-0 flex-col justify-end gap-2 landscape:flex landscape:w-[38%] ${sideTop}`}>
              <button onClick={track.onTap} disabled={track.finished} className="flex min-h-[3.5rem] flex-1 items-center justify-center rounded-2xl bg-brand-neon px-3 text-center text-2xl font-black leading-tight text-black active:opacity-80 disabled:opacity-40">
                {track.buttonLabel}
              </button>
              <div className="flex items-stretch gap-2">
                <button onClick={track.onUndo} disabled={!track.canUndo} className="rounded-xl border-2 border-white/30 px-3 py-2.5 text-sm font-bold text-white active:bg-white/20 disabled:opacity-30">
                  Deshacer
                </button>
                <button
                  onClick={primary.onClick}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 active:opacity-80 ${primary.running ? 'bg-white/10 text-sm font-bold text-neutral-300' : `text-base font-extrabold text-black ${TONE_BG[tone]}`}`}
                >
                  {primary.running ? <Pause size={18} strokeWidth={3} /> : <Play size={18} strokeWidth={3} />}
                  {primary.label}
                </button>
                {onReset && (
                  <button onClick={onReset} aria-label="Reiniciar" className="rounded-xl border-2 border-white/30 px-3 text-white active:bg-white/20">
                    <RotateCcw size={18} strokeWidth={2.5} />
                  </button>
                )}
              </div>
            </div>
          </>
        )}
        {rounds && (
          <div className="flex shrink-0 items-stretch gap-2 landscape:hidden">
            <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border-2 border-white/30 py-2" aria-live="polite">
              <span className="font-black leading-none tabular-nums text-white" style={{ fontSize: 'min(22vh, 18vw)' }}>
                {rounds.value}
              </span>
              <span className="mt-1 text-sm font-bold uppercase tracking-wider text-neutral-300">rondas</span>
            </div>
            <div className="flex flex-[1.3] gap-2">
              <button onClick={rounds.onSub} aria-label="Restar ronda" className="flex w-16 items-center justify-center rounded-2xl border-2 border-white/30 text-white active:bg-white/20">
                <Minus size={26} strokeWidth={3} />
              </button>
              <button onClick={rounds.onAdd} aria-label="Sumar ronda" className="flex flex-1 flex-col items-center justify-center rounded-2xl bg-brand-neon text-black active:opacity-80">
                <span className="text-6xl font-black leading-none">+1</span>
                <span className="mt-1 text-sm font-bold">ronda</span>
              </button>
            </div>
          </div>
        )}
        {/* Apaisado, sin cinta: las rondas (si las hay) y los botones, en la columna de la derecha. */}
        {!track && (
          <div className={`hidden min-h-0 shrink-0 flex-col justify-end gap-2 landscape:flex landscape:w-[38%] ${sideTop}`}>
            {rounds && (
              <div className="flex min-h-0 flex-1 flex-col gap-2">
                <div className="flex min-h-0 flex-1 flex-col items-center justify-center rounded-2xl border-2 border-white/30" aria-live="polite">
                  <span className="font-black leading-none tabular-nums text-white" style={{ fontSize: 'min(18vh, 10vw)' }}>
                    {rounds.value}
                  </span>
                  <span className="mt-0.5 text-xs font-bold uppercase tracking-wider text-neutral-300">rondas</span>
                </div>
                <div className="flex h-[22vh] min-h-[3.5rem] gap-2">
                  <button onClick={rounds.onSub} aria-label="Restar ronda" className="flex w-14 items-center justify-center rounded-2xl border-2 border-white/30 text-white active:bg-white/20">
                    <Minus size={24} strokeWidth={3} />
                  </button>
                  <button onClick={rounds.onAdd} aria-label="Sumar ronda" className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-brand-neon text-black active:opacity-80">
                    <span className="text-4xl font-black leading-none">+1</span>
                    <span className="text-sm font-bold">ronda</span>
                  </button>
                </div>
              </div>
            )}
            {controls}
          </div>
        )}
      </div>

      <CurveNotice variant="clock" />

      {/* Apaisado: la cinta de tramos a todo lo ancho del móvil, con los nombres completos. */}
      {track && (
        <div className="relative z-10 hidden shrink-0 landscape:block" aria-live="polite">
          {track.ribbonWide}
        </div>
      )}

      <div className="relative z-10 landscape:hidden">{controls}</div>
    </div>
  );
}
const CAP_STEP_SECONDS = 60;
const CAP_MIN_SECONDS = 60;
const CAP_MAX_SECONDS = 99 * 60;
const CAP_DEFAULT_SECONDS = 15 * 60;

/**
 * El límite de tiempo del WOD en el modo Entreno: el del propio WOD (cap de un benchmark o de una programación real, o los minutos
 * de un AMRAP), o el que se ponga a mano. Se ajusta de minuto en minuto antes de empezar; "Quitar" deja el cronómetro libre.
 */
function CapRow({
  cap,
  suggested,
  editable,
  onChange,
  steady,
}: {
  /** El límite es lo que dura la sesión (recuperación activa). */
  steady?: boolean;
  cap: WodCap | null;
  suggested: WodCap | null;
  editable: boolean;
  onChange: (next: number | null | undefined) => void;
}) {
  const word = steady ? 'Duración' : cap?.kind === 'amrap' ? 'AMRAP' : cap?.soft ? 'Sugerido' : 'Time cap';
  if (!cap) {
    if (!editable) return null;
    return (
      <div className="mb-1 flex gap-1.5">
        <button
          onClick={() => onChange(CAP_DEFAULT_SECONDS)}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/5 px-3 py-2 text-xs font-semibold text-neutral-300 transition-colors hover:bg-white/10"
        >
          <Plus size={13} strokeWidth={2.5} aria-hidden="true" />
          Poner un time cap
        </button>
        {suggested && (
          <button
            onClick={() => onChange(undefined)}
            className="rounded-lg bg-white/5 px-3 py-2 text-xs font-semibold text-neutral-300 transition-colors hover:bg-white/10"
          >
            {suggested.soft ? 'Tope sugerido' : 'Cap del WOD'} · {mmss(suggested.seconds)}
          </button>
        )}
      </div>
    );
  }
  const step = (delta: number) => onChange(Math.min(CAP_MAX_SECONDS, Math.max(CAP_MIN_SECONDS, cap.seconds + delta)));
  const fromWod = suggested !== null && suggested.seconds === cap.seconds;
  return (
    <div className="mb-1 flex items-center justify-between gap-2 rounded-lg bg-white/5 px-3 py-1.5">
      <div className="min-w-0">
        <span className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{word}</span>
        {fromWod && <span className={`text-[11px] text-neutral-500 ${suggested?.soft ? 'block' : 'ml-2'}`}>{suggested?.soft ? 'solo avisa' : 'del WOD'}</span>}
      </div>
      {editable ? (
        <div className="flex items-center gap-2">
          <button onClick={() => step(-CAP_STEP_SECONDS)} aria-label="Quitar un minuto al cap" className="flex h-6 w-6 items-center justify-center rounded-md bg-white/5 text-neutral-300 hover:bg-white/10">
            <Minus size={12} strokeWidth={2.5} />
          </button>
          <span className="w-12 text-center text-sm font-bold tabular-nums text-white">{mmss(cap.seconds)}</span>
          <button onClick={() => step(CAP_STEP_SECONDS)} aria-label="Sumar un minuto al cap" className="flex h-6 w-6 items-center justify-center rounded-md bg-white/5 text-neutral-300 hover:bg-white/10">
            <Plus size={12} strokeWidth={2.5} />
          </button>
          <button onClick={() => onChange(null)} className="ml-1 text-[11px] font-semibold text-neutral-500 underline decoration-dotted hover:text-neutral-200">
            Quitar
          </button>
        </div>
      ) : (
        <span className="text-sm font-bold tabular-nums text-white">{mmss(cap.seconds)}</span>
      )}
    </div>
  );
}

/**
 * Antes de empezar un WOD por tiempo: cronometrarlo por tramos (la cinta), si es por rondas o por movimientos, y el fantasma contra el que
 * correr. Sin ninguna marca anterior se dice que hoy se guardan los parciales para la próxima vez.
 */
function TrackSetup({
  cfg,
  on,
  onOn,
  mode,
  onMode,
  ghost,
  ghostOn,
  onGhostOn,
}: {
  cfg: TrackConfig;
  on: boolean;
  onOn: (v: boolean) => void;
  mode: TrackMode;
  onMode: (m: TrackMode) => void;
  ghost: Ghost | null;
  ghostOn: boolean;
  onGhostOn: (v: boolean) => void;
}) {
  const amrap = cfg.info.kind === 'amrap';
  // Un AMRAP se cuenta en rondas; un WOD por tiempo, en tiempo. `approx` = viene de un WOD parecido, no del mismo.
  const ghostBig = ghost ? (amrap ? `${ghost.durations.length} ${ghost.durations.length === 1 ? 'ronda' : 'rondas'}` : mmss(ghost.totalSeconds)) : '';
  const ghostText = ghost
    ? ghost.kind === 'parciales'
      ? `${ghostBig} · ${shortDate(ghost.date!)} · ${ghost.approx ? 'un WOD parecido (mismo formato)' : ghost.rx ? 'Rx' : 'escalado'}`
      : ghost.kind === 'marca'
        ? `${ghostBig} · ${shortDate(ghost.date!)} · sin parciales, a ritmo constante`
        : ghost.kind === 'pauta'
          ? `${ghostBig} · pauta de ritmo de Rex, constante`
          : `${amrap ? '~' : ''}${ghostBig} · objetivo del coach (estimado)`
    : null;
  const toggle = (checked: boolean, label: string, onChange: (v: boolean) => void) => (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-5 w-9 shrink-0 rounded-full transition-colors duration-200 ${checked ? 'bg-brand-neon' : 'bg-white/15'}`}
    >
      <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-black/80 transition-transform duration-200 ${checked ? 'translate-x-4' : 'translate-x-0.5'}`} />
    </button>
  );
  return (
    <div className="mb-2 flex flex-col gap-1.5 rounded-lg bg-white/5 px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-neutral-300">{amrap ? 'Marcar cada ronda' : 'Cronometrar por tramos'}</span>
        {toggle(on, amrap ? 'Marcar cada ronda' : 'Cronometrar por tramos', onOn)}
      </div>
      {on && cfg.info.modes.length > 1 && (
        <div className="flex rounded-md bg-black/20 p-0.5" role="radiogroup" aria-label="Forma de cronometrar">
          {cfg.info.modes.map((m) => (
            <button
              key={m}
              role="radio"
              aria-checked={mode === m}
              onClick={() => onMode(m)}
              className={`flex-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors ${mode === m ? 'bg-white/15 text-white' : 'text-neutral-500 hover:text-neutral-200'}`}
            >
              {m === 'ronda' ? 'Por rondas' : 'Por movimientos'}
            </button>
          ))}
        </div>
      )}
      {on &&
        (ghost ? (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-neutral-300">Correr contra el fantasma</p>
              <p className="truncate text-[11px] text-neutral-500">{ghostText}</p>
              {ghostOn && ghost.rx === false && <p className="text-[11px] text-warn">Esa marca fue escalada: ve a Rx solo si quieres compararlas.</p>}
            </div>
            {toggle(ghostOn, 'Correr contra el fantasma', onGhostOn)}
          </div>
        ) : (
          <p className="text-[11px] leading-relaxed text-neutral-500">
            {amrap ? 'Aún no hay rondas anteriores de un AMRAP así: hoy se guardan las tuyas y serán el fantasma de la próxima vez.' : 'Aún no hay una marca de este WOD: hoy se guardan tus parciales y serán el fantasma de la próxima vez.'}
          </p>
        ))}
      {on && ghost && !ghostOn && cfg.ghostDefaultOff && <p className="text-[11px] text-neutral-500">Apagado hoy: en un día suave el coach no te empuja a correr contra nadie. Se guardan tus rondas igualmente.</p>}
    </div>
  );
}

/** Fila de ajuste ±paso para la configuración del Tabata (trabajo/descanso/rondas). */
function TabataConfigRow({
  label,
  value,
  suffix,
  step,
  min,
  onChange,
}: {
  label: string;
  value: number;
  suffix: string;
  step: number;
  min: number;
  onChange: (next: number) => void;
}) {
  return (
    <div className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-1.5">
      <span className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{label}</span>
      <div className="flex items-center gap-2.5">
        <button
          onClick={() => onChange(Math.max(min, value - step))}
          aria-label={`Restar ${label.toLowerCase()}`}
          className="flex h-6 w-6 items-center justify-center rounded-md bg-white/5 text-neutral-300 hover:bg-white/10"
        >
          <Minus size={12} strokeWidth={2.5} />
        </button>
        <span className="w-12 text-center text-sm font-bold tabular-nums text-white">
          {value}
          {suffix}
        </span>
        <button
          onClick={() => onChange(value + step)}
          aria-label={`Sumar ${label.toLowerCase()}`}
          className="flex h-6 w-6 items-center justify-center rounded-md bg-white/5 text-neutral-300 hover:bg-white/10"
        >
          <Plus size={12} strokeWidth={2.5} />
        </button>
      </div>
    </div>
  );
}

/**
 * Reloj flotante del entreno — un único botón en la esquina, agrandado (84px cerrado) para que se
 * lea desde lejos del móvil, con cuatro pestañas:
 * - **Descanso**: cuenta atrás entre series (presets 60/90/120/180 s, ajuste ±15, pitido + vibración
 *   al llegar a 0).
 * - **Entreno**: cronómetro ascendente para cronometrar el bloque entero (AMRAP, For Time), con
 *   contador de rondas manual y la pantalla encendida mientras corre.
 * - **EMOM**: un solo intervalo que se repite (60 s por defecto, ajustable) con contador de "minuto
 *   X de N" — a diferencia de Tabata no alterna trabajo/descanso, avisa una vez por intervalo y el
 *   descanso es lo que sobre del minuto.
 * - **Tabata**: trabajo/descanso automático con rondas (20/10×8 por defecto, ajustable), cambia de
 *   fase sola con pitido + vibración, también con pantalla activa.
 * Entreno, EMOM y Tabata arrancan con una cuenta atrás de preparación de `PRE_START_SECONDS` — tiempo
 * para colocarte antes de que el crono empiece de verdad; se puede saltar tocando la pantalla. Solo
 * se muestra en el arranque en frío, no al reanudar tras una pausa.
 * Vive mientras haya una sesión activa en Planificación; el estado se pierde al salir de la
 * pestaña, aceptable para un reloj que solo importa durante el entreno de hoy.
 */
export function TrainingTimer({
  caps,
  track,
  cards,
  heartLabels,
  noWod = false,
  scope = 'main',
}: {
  caps?: Partial<Record<1 | 2, WodCap | null>>;
  track?: Partial<Record<1 | 2, TrackConfig | null>>;
  /** La tira de tarjetas de cada parte: un toque por movimiento y los descansos como tramos. */
  cards?: Partial<Record<1 | 2, CardsConfig | null>>;
  /** De qué entreno es el pulso que se graba, por parte del WOD (ver `wodLabelsOf`). */
  heartLabels?: Partial<Record<1 | 2, string>>;
  /** El día no tiene WOD (descanso, o sin WOD): el cronómetro de entreno es siempre «otra cosa». */
  noWod?: boolean;
  /** `preview`: el reloj de la vista previa de otro día — cronometra el WOD de ese día sin guardar nada y se pinta por encima de su ventana. */
  scope?: ClockScope;
} = {}) {
  const preview = scope === 'preview';
  const [expanded, setExpanded] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [mode, setMode] = useState<TimerMode>('rest');
  const wakeLock = useWakeLock();
  const [screenLockOn, setScreenLockOn] = useState<boolean>(readScreenLockPref);

  // Descanso — cuenta atrás.
  const [duration, setDuration] = useState(90);
  const [remaining, setRemaining] = useState(90);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const endRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const tick = useCallback(() => {
    if (endRef.current == null) return;
    const left = (endRef.current - Date.now()) / 1000;
    if (left <= 0) {
      setRemaining(0);
      setRunning(false);
      setDone(true);
      endRef.current = null;
      beep();
      navigator.vibrate?.([180, 90, 180]);
      return;
    }
    setRemaining(left);
    rafRef.current = window.setTimeout(tick, 200);
  }, []);

  useEffect(() => {
    if (running) {
      endRef.current = Date.now() + remaining * 1000;
      rafRef.current = window.setTimeout(tick, 200);
    }
    return () => {
      if (rafRef.current != null) window.clearTimeout(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, tick]);

  const start = (secs?: number) => {
    const d = secs ?? duration;
    setDuration(d);
    setRemaining(d);
    setDone(false);
    setRunning(true);
  };
  const toggle = () => {
    if (done) return start(duration);
    setRunning((r) => !r);
  };
  const reset = () => {
    setRunning(false);
    setDone(false);
    setRemaining(duration);
    endRef.current = null;
  };
  const adjust = (delta: number) => {
    const next = Math.max(15, Math.round((running ? remaining : duration) + delta));
    if (running) {
      setRemaining(next);
      endRef.current = Date.now() + next * 1000;
    } else {
      setDuration(next);
      setRemaining(next);
    }
    setDone(false);
  };

  // Entreno — cronómetro ascendente + rondas manuales.
  const [workoutElapsed, setWorkoutElapsed] = useState(0);
  const [workoutRunning, setWorkoutRunning] = useState(false);
  const [rounds, setRounds] = useState(0);
  const workoutStartRef = useRef<number | null>(null);
  const workoutRafRef = useRef<number | null>(null);
  // Tanda del cronómetro de hoy (de arrancar desde cero hasta reiniciar): la siguiente a las ya guardadas. Cada vez que
  // paras, el tiempo y las rondas quedan guardados para el resultado del WOD al cerrar la sesión (ver workoutClockResult).
  const workoutRunRef = useRef(preview ? 0 : readClockRuns().length);

  // Time cap (o duración del AMRAP): el del WOD de hoy, o el que el atleta ponga a mano. `undefined` = el del WOD, `null` = sin cap.
  const [capOverride, setCapOverride] = useState<number | null | undefined>(undefined);
  // «¿Qué cronometras?»: null = el WOD de hoy; un nombre = otra cosa (solo pulso y recuperación, sin tope, fantasma ni rondas, sin tocar el WOD).
  const [other, setOther] = useState<string | null>(noWod ? CLOCK_OTHER_DEFAULT : null);
  // Si el día se queda sin WOD (se cambia la sesión), el reloj pasa a «otra cosa».
  useEffect(() => {
    if (noWod) setOther((o) => o ?? CLOCK_OTHER_DEFAULT);
  }, [noWod]);
  const runPart: 1 | 2 = workoutRunRef.current >= 1 && (caps?.[2] || cards?.[2]) ? 2 : 1;
  const suggestedCap = other !== null ? null : (caps?.[runPart] ?? null);
  const effectiveCap: WodCap | null =
    other !== null || capOverride === null ? null : typeof capOverride === 'number' ? { seconds: capOverride, kind: suggestedCap?.kind ?? 'cap', soft: suggestedCap?.soft } : suggestedCap;
  // Los refs llevan el valor vivo al tick (sus dependencias son estables) y al efecto que guarda la parada.
  const capRef = useRef<WodCap | null>(null);
  capRef.current = effectiveCap;
  // Modo fantasma: el WOD de esta tanda por tramos (rondas o movimientos), con el fantasma si toca. Los tramos se cierran a mano
  // (`marks` = los segundos del cronómetro en que se cerró cada uno).
  const trackCfg = other !== null ? null : (track?.[runPart] ?? null);
  const [trackOff, setTrackOff] = useState(false);
  const [trackModeSel, setTrackModeSel] = useState<TrackMode | null>(null);
  const [ghostSel, setGhostSel] = useState<boolean | null>(null);
  const [marks, setMarks] = useState<number[]>([]);
  // La tira de tarjetas: manda sobre la cinta, salvo que en un WOD sin descansos se elija «Por rondas».
  const cardsCfg = other !== null ? null : (cards?.[runPart] ?? null);
  const [events, setEvents] = useState<ClockEvent[]>([]);
  const cardsPlain = cardsCfg !== null && (planSimple(cardsCfg.plan) || planSingleAmrap(cardsCfg.plan));
  const cardsOn = cardsCfg !== null && !trackOff && !(cardsPlain && trackCfg !== null && trackModeSel === 'ronda');
  const trackOn = trackCfg !== null && !trackOff && !cardsOn;
  const trackMode: TrackMode = trackCfg
    ? cardsOn
      ? 'movimiento'
      : trackModeSel && trackCfg.info.modes.includes(trackModeSel)
        ? trackModeSel
        : trackCfg.info.defaultMode
    : 'ronda';
  // Con qué se compara (fantasma o pauta): la cinta, o las tarjetas de un WOD de principio a fin.
  const ghostCfg = trackCfg !== null && !trackOff && (!cardsOn || cardsPlain) ? trackCfg : null;
  const trackSegments = trackCfg ? trackTotal(trackCfg.info, trackMode) : 0;
  const cycleLen = trackCfg && trackMode === 'movimiento' ? trackCfg.info.movements.length : 1;
  const ghostEnabled = ghostSel === null ? !trackCfg?.ghostDefaultOff : ghostSel;
  // La pauta de Rex (solo con la cinta puesta, sin empezar, y no en un día suave: ahí no se empuja): si la aceptas, es el fantasma de hoy.
  const [paceSel, setPaceSel] = useState<'on' | 'off' | null>(null);
  const paceTip = ghostCfg && !ghostCfg.ghostDefaultOff ? (ghostCfg.paceFor?.() ?? null) : null;
  const paceOn = paceSel === 'on' && paceTip !== null;
    // Con las tarjetas, la mejor referencia son tus propios tiempos por movimiento la vez que hiciste este WOD (salvo en un AMRAP, que va por rondas).
  const ownGhost: Ghost | null =
    cardsOn && !paceOn && !planSingleAmrap(cardsCfg!.plan) && cardsCfg!.previous ? { kind: 'parciales', date: cardsCfg!.previous.date, durations: cardsCfg!.previous.seconds, totalSeconds: cardsCfg!.previous.totalSeconds, rx: null } : null;
  const ghostMode: TrackMode = cardsOn && trackCfg?.info.kind === 'amrap' ? 'ronda' : trackMode;
  const ghostAvailable = ownGhost ?? (ghostCfg ? (paceOn ? paceGhost(paceTip!.pace, ghostCfg.info, ghostMode) : ghostCfg.ghostFor(ghostMode)) : null);
  const ghost = ghostEnabled ? ghostAvailable : null;
  const trackFinished = trackOn && marks.length >= trackSegments && trackSegments > 0;
  const roundsRef = useRef(0);
  const capHitRef = useRef(false);
  const warnedRef = useRef(false);
  const capSnapshotRef = useRef<{ seconds: number; rounds: number; capped: boolean } | null>(null);
  const [capHit, setCapHit] = useState(false);
  // Tras llegar al cap, el atleta puede seguir cronometrando (para saber cuánto tardaría): eso no cambia lo que se guarda.
  const [capContinued, setCapContinued] = useState(false);

  const workoutTick = useCallback(() => {
    if (workoutStartRef.current == null) return;
    const elapsed = (Date.now() - workoutStartRef.current) / 1000;
    const cap = capRef.current;
    const step = capStep(elapsed, cap, { hit: capHitRef.current, warned: warnedRef.current });
    // Un tope sugerido solo avisa: pita, vibra y el reloj sigue contando.
    if (step.kind === 'hit' && cap?.soft) {
      capHitRef.current = true;
      beep(660, 900);
      navigator.vibrate?.([300, 120, 300]);
    } else if (step.kind === 'hit' && cap) {
      // Llegó al límite: el reloj se para solo y deja guardado lo que había (un CAP, o el final normal de un AMRAP).
      capHitRef.current = true;
      capSnapshotRef.current = { seconds: step.seconds, rounds: roundsRef.current, capped: cap.kind === 'cap' };
      workoutStartRef.current = null;
      setWorkoutElapsed(step.seconds);
      setWorkoutRunning(false);
      setCapHit(true);
      beep(660, 900);
      navigator.vibrate?.([300, 120, 300, 120, 300]);
      return;
    }
    if (step.kind === 'warn') {
      warnedRef.current = true;
      beep(880, 350);
      navigator.vibrate?.(180);
    }
    setWorkoutElapsed(elapsed);
    workoutRafRef.current = window.setTimeout(workoutTick, 200);
  }, []);

  useEffect(() => {
    roundsRef.current = rounds;
  }, [rounds]);

  useEffect(() => {
    if (workoutRunning || workoutElapsed < 1) return;
    const stop = clockStopToRecord({ elapsed: workoutElapsed, rounds, snapshot: capSnapshotRef.current, continuedPastCap: capContinued });
    // La vista previa de otro día no guarda nada: el reloj guarda «lo de hoy» y ensuciaría el resultado del WOD de hoy.
    if (preview) return;
    // «Otra cosa»: no es resultado del WOD; solo se recuerda cuánto duró para ponerlo en «Añadir entreno» / «Hice otra cosa».
    if (other !== null) {
      saveOtherClock(localIsoToday(), other, workoutElapsed, wodHeart.runMark()?.startedAt);
      return;
    }
    const mark = wodHeart.runMark();
    const heart = mark ? { heart: { startedAt: mark.startedAt, offsetSec: Math.max(0, Math.round(mark.activeSec - workoutElapsed)) } } : {};
    recordClockStop(
      workoutRunRef.current,
      cardsOn && events.length > 0
        ? { ...stop, ...heart, events, trackMode: 'movimiento', ...(paceOn && ghostEnabled ? { paceSeconds: paceTip!.pace } : {}) }
        : trackOn && marks.length > 0
          ? { ...stop, ...heart, marks, trackMode, ...(paceOn && ghostEnabled ? { paceSeconds: paceTip!.pace } : {}) }
          : { ...stop, ...heart },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workoutRunning, workoutElapsed, rounds, capContinued, marks, events]);

  // Mientras corre, se anota cada pocos segundos hasta dónde marca: si luego se cierra el reloj sin parar (o se sigue tras una pausa), el cierre de la
  // sesión sabe que el tiempo del WOD pudo ser mayor que el de la última parada y lo avisa.
  useEffect(() => {
    if (!workoutRunning || preview || other !== null) return;
    const id = window.setInterval(() => {
      if (workoutStartRef.current != null) recordClockSeen(workoutRunRef.current, (Date.now() - workoutStartRef.current) / 1000);
    }, 5000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workoutRunning, preview]);

  // Al llegar al cap no hace falta seguir con la pantalla encendida.
  useEffect(() => {
    if (capHit) wakeLock.release();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [capHit]);

  useEffect(() => {
    if (workoutRunning) {
      workoutStartRef.current = Date.now() - workoutElapsed * 1000;
      workoutRafRef.current = window.setTimeout(workoutTick, 200);
    }
    return () => {
      if (workoutRafRef.current != null) window.clearTimeout(workoutRafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workoutRunning, workoutTick]);

  const toggleWorkout = () => {
    const next = !workoutRunning;
    // Reanudar tras llegar al cap = seguir cronometrando por cuenta del atleta.
    if (next && capHitRef.current) setCapContinued(true);
    setWorkoutRunning(next);
    if (next && screenLockOn) wakeLock.request();
    else wakeLock.release();
  };
  const resetWorkout = () => {
    if (!preview) wodHeart.finish();
    // Reiniciar tras una parada cierra esa tanda: la siguiente (p.ej. la parte 2 de un doble WOD) cuenta aparte.
    if (workoutElapsed >= 1 && other === null) workoutRunRef.current += 1;
    setWorkoutRunning(false);
    setWorkoutElapsed(0);
    setRounds(0);
    workoutStartRef.current = null;
    capHitRef.current = false;
    warnedRef.current = false;
    capSnapshotRef.current = null;
    setMarks([]);
    setEvents([]);
    setCapHit(false);
    setCapContinued(false);
    // El cap de la tanda nueva vuelve a ser el de su WOD (la parte 2 de un doble WOD puede tener otro).
    setCapOverride(undefined);
    wakeLock.release();
  };
  // Cierra el tramo activo (el que toca): guarda el segundo exacto, suma la ronda si era el último movimiento de la vuelta y, con el último
  // tramo, para el reloj (el WOD está hecho).
  const closeSegment = () => {
    if (!trackOn || !workoutRunning || marks.length >= trackSegments) return;
    const elapsed = workoutStartRef.current != null ? (Date.now() - workoutStartRef.current) / 1000 : workoutElapsed;
    const next = [...marks, Math.round(elapsed * 10) / 10];
    setMarks(next);
    setRounds(Math.floor(next.length / cycleLen));
    if (next.length >= trackSegments) {
      workoutStartRef.current = null;
      setWorkoutElapsed(elapsed);
      setWorkoutRunning(false);
      wakeLock.release();
      beep(660, 700);
      navigator.vibrate?.([200, 100, 200]);
    } else {
      navigator.vibrate?.(40);
    }
  };
  // Deshace el último tramo cerrado; si el WOD estaba terminado, el reloj sigue donde lo dejó.
  const undoSegment = () => {
    if (!trackOn || marks.length === 0) return;
    const wasFinished = marks.length >= trackSegments;
    const next = marks.slice(0, -1);
    setMarks(next);
    setRounds(Math.floor(next.length / cycleLen));
    if (wasFinished) {
      setWorkoutRunning(true);
      if (screenLockOn) wakeLock.request();
    }
  };
  // -------------------------------------------------------------------------------------------
  // La tira de tarjetas
  // -------------------------------------------------------------------------------------------
  const cardsPlan = cardsOn ? cardsCfg!.plan : null;
  const cardsState = cardsPlan ? planState(cardsPlan, events, workoutElapsed) : null;
  /** Rondas para el resultado: las vueltas dadas en un AMRAP; en lo demás, los tramos de trabajo terminados. */
  const roundsOfState = (plan: ClockPlan, state: PlanState) =>
    plan.phases.reduce((sum, p, i) => sum + (p.kind !== 'work' ? 0 : p.loop ? Math.floor(state.splits.filter((x) => x.phase === i).length / p.moves.length) : i < state.phase ? 1 : 0), 0);
  const tapCard = () => {
    if (!cardsPlan || !workoutRunning) return;
    const elapsed = workoutStartRef.current != null ? (Date.now() - workoutStartRef.current) / 1000 : workoutElapsed;
    const at = Math.round(elapsed * 10) / 10;
    const type = planTap(cardsPlan, planState(cardsPlan, events, at));
    if (!type) return;
    const next = [...events, { at, type }];
    const after = planState(cardsPlan, next, at);
    setEvents(next);
    setRounds(roundsOfState(cardsPlan, after));
    if (after.finished) {
      workoutStartRef.current = null;
      setWorkoutElapsed(at);
      setWorkoutRunning(false);
      wakeLock.release();
      beep(660, 700);
      navigator.vibrate?.([200, 100, 200]);
    } else navigator.vibrate?.(40);
  };
  const undoCard = () => {
    if (!cardsPlan || events.length === 0) return;
    const wasFinished = Boolean(cardsState?.finished) && planSeconds(cardsPlan) === null;
    const next = events.slice(0, -1);
    setEvents(next);
    setRounds(roundsOfState(cardsPlan, planState(cardsPlan, next, workoutElapsed)));
    if (wasFinished) {
      setWorkoutRunning(true);
      if (screenLockOn) wakeLock.request();
    }
  };
  const cardPhase = cardsPlan && cardsState ? (cardsPlan.phases[cardsState.phase] ?? null) : null;
  const phaseLeft = cardPhase?.seconds !== undefined ? Math.max(0, cardsState!.phaseStart + cardPhase.seconds - workoutElapsed) : null;
  // Al cambiar de tramo suena distinto según toque parar o volver; en los últimos 3 segundos de un tramo, un pitido corto.
  const phaseRef = useRef(0);
  useEffect(() => {
    const now = cardsState?.phase ?? 0;
    const previous = cardsPlan?.phases[phaseRef.current];
    const changed = now !== phaseRef.current;
    phaseRef.current = now;
    if (!changed || !workoutRunning || !cardPhase) return;
    if (cardPhase.kind === 'rest') beep(520, 600);
    else if (previous?.kind === 'rest' || previous?.seconds !== undefined) beep(880, 700);
    else return;
    navigator.vibrate?.([250, 100, 250]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardsState?.phase]);
  // Un AMRAP de un solo tramo ya avisa con su último minuto y su final.
  const countdown = workoutRunning && phaseLeft !== null && cardsPlan !== null && !planSingleAmrap(cardsPlan) ? Math.ceil(phaseLeft) : null;
  useEffect(() => {
    if (countdown !== null && countdown > 0 && countdown <= 3) {
      beep(880, 150);
      navigator.vibrate?.(60);
    }
  }, [countdown]);

  const cardsView = (() => {
    if (!cardsPlan || !cardsState) return null;
    const single = planSingleAmrap(cardsPlan);
    const resting = cardPhase?.kind === 'rest';
    // Lo que enseña la cifra grande en vez del total: el descanso que queda, o lo que queda del bloque.
    const block = !single && phaseLeft !== null && workoutElapsed >= 1;
    const intervals = !planSimple(cardsPlan) && !single;
    const durations = ghost?.durations ?? null;
    const workMoves = cardsPlan.phases.reduce((n, p) => n + p.moves.length, 0);
    const perMove = durations && !single && durations.length === workMoves ? durations : null;
    let delta: number | null = null;
    let deltaLabel: string | null = null;
    if (single && durations && cardsState.lap > 0) {
      const size = cardsPlan.phases[0].moves.length;
      const laps = cardsState.splits.reduce<number[]>((acc, _x, i) => (i % size === size - 1 ? [...acc, (acc[acc.length - 1] ?? 0) + cardsState.splits.slice(i - size + 1, i + 1).reduce((t, y) => t + y.seconds, 0)] : acc), []);
      const standing = amrapStanding(durations, laps, workoutElapsed);
      delta = standing.extraRounds > 0 ? 1 : standing.delta;
      deltaLabel = amrapDeltaText(standing);
    } else if (perMove && cardsState.splits.length > 0) {
      delta = perMove.slice(0, cardsState.splits.length).reduce((t, v) => t + v, 0) - cardsState.splits.reduce((t, x) => t + x.seconds, 0);
      deltaLabel = deltaText(delta);
    }
    const group = cardPhase?.group ?? cardsPlan.groups - 1;
    const groupTime = cardsState.splits.filter((x) => cardsPlan.phases[x.phase].group === group).reduce((t, x) => t + x.seconds, 0) + (cardPhase?.kind === 'work' && !single ? workoutElapsed - cardsState.moveStart : 0);
    const roundLine = single ? `Ronda ${cardsState.lap + 1}` : cardsPlan.groups > 1 ? `${cardsPlan.word} ${group + 1} de ${cardsPlan.groups} · ${mmss(groupTime)}` : `${cardsState.splits.length} de ${workMoves}`;
    const tap = cardsState.finished ? null : planTap(cardsPlan, cardsState);
    const move = cardPhase?.kind === 'work' ? cardPhase.moves[cardsState.move] : null;
    return {
      roundLine,
      delta,
      deltaText: deltaLabel,
      neutral: Boolean(trackCfg?.ghostDefaultOff),
      resting,
      intervals,
      label: cardsState.finished ? 'WOD terminado' : resting ? 'Descansa' : intervals && workoutElapsed >= 1 ? 'Trabaja' : null,
      time: resting || block ? mmss(Math.ceil(phaseLeft ?? 0)) : null,
      total: resting || block ? `Total ${mmss(workoutElapsed)}` : null,
      buttonLabel: cardsState.finished ? 'WOD terminado' : tap === 'skip' ? 'Saltar descanso' : tap === 'done' ? `${move!.name} hecho` : 'Sigue hasta que acabe',
      canTap: workoutRunning && tap !== null,
      previous: ghost && perMove ? perMove : null,
      ghost: durations ? ghostMark(cardsPlan, cardsState, workoutElapsed, durations) : null,
    };
  })();

  const setScreenLock = (on: boolean) => {
    setScreenLockOn(on);
    try {
      localStorage.setItem(SCREEN_LOCK_KEY, on ? '1' : '0');
    } catch {
      /* sin persistencia, no pasa nada */
    }
    if (on && (workoutRunning || emomRunning || tabataRunning)) wakeLock.request();
    else if (!on) wakeLock.release();
  };

  // EMOM — un solo intervalo que se repite, sin fase de descanso separada (el descanso es lo que
  // sobra del minuto una vez hecho el trabajo).
  const [emomInterval, setEmomInterval] = useState(EMOM_DEFAULT_INTERVAL);
  const [emomTotalRounds, setEmomTotalRounds] = useState(EMOM_DEFAULT_ROUNDS);
  const [emomRound, setEmomRound] = useState(0); // 0 = aun no arrancado
  const [emomRemaining, setEmomRemaining] = useState(EMOM_DEFAULT_INTERVAL);
  const [emomRunning, setEmomRunning] = useState(false);
  const [emomDone, setEmomDone] = useState(false);
  const emomEndRef = useRef<number | null>(null);
  const emomRafRef = useRef<number | null>(null);
  const emomRoundRef = useRef(0);

  const emomTick = useCallback(() => {
    if (emomEndRef.current == null) return;
    const left = (emomEndRef.current - Date.now()) / 1000;
    if (left > 0) {
      setEmomRemaining(left);
      emomRafRef.current = window.setTimeout(emomTick, 200);
      return;
    }
    if (emomRoundRef.current >= emomTotalRounds) {
      setEmomRemaining(0);
      setEmomRunning(false);
      setEmomDone(true);
      emomEndRef.current = null;
      beep(660, 700);
      navigator.vibrate?.([200, 100, 200, 100, 200]);
      wakeLock.release();
      return;
    }
    const nextRound = emomRoundRef.current + 1;
    emomRoundRef.current = nextRound;
    setEmomRound(nextRound);
    setEmomRemaining(emomInterval);
    emomEndRef.current = Date.now() + emomInterval * 1000;
    beep();
    navigator.vibrate?.(120);
    emomRafRef.current = window.setTimeout(emomTick, 200);
    // wakeLock.release (no el objeto wakeLock entero) por el mismo motivo que en tabataTick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emomTotalRounds, emomInterval, wakeLock.release]);

  useEffect(() => {
    if (emomRunning) {
      emomEndRef.current = Date.now() + emomRemaining * 1000;
      emomRafRef.current = window.setTimeout(emomTick, 200);
    }
    return () => {
      if (emomRafRef.current != null) window.clearTimeout(emomRafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emomRunning, emomTick]);

  const toggleEmom = () => {
    if (emomDone || emomRound === 0) return startWithPreStart('emom');
    const next = !emomRunning;
    setEmomRunning(next);
    if (next && screenLockOn) wakeLock.request();
    else wakeLock.release();
  };
  const resetEmom = () => {
    if (!preview) wodHeart.finish();
    setEmomRunning(false);
    setEmomDone(false);
    setEmomRound(0);
    emomRoundRef.current = 0;
    setEmomRemaining(emomInterval);
    emomEndRef.current = null;
    wakeLock.release();
  };

  // Tabata — trabajo/descanso automático con rondas.
  const [tabataWork, setTabataWork] = useState(TABATA_DEFAULT_WORK);
  const [tabataRest, setTabataRest] = useState(TABATA_DEFAULT_REST);
  const [tabataTotalRounds, setTabataTotalRounds] = useState(TABATA_DEFAULT_ROUNDS);
  const [tabataPhase, setTabataPhase] = useState<'work' | 'rest'>('work');
  const [tabataRound, setTabataRound] = useState(0); // 0 = aun no arrancado
  const [tabataRemaining, setTabataRemaining] = useState(TABATA_DEFAULT_WORK);
  const [tabataRunning, setTabataRunning] = useState(false);
  const [tabataDone, setTabataDone] = useState(false);
  const tabataEndRef = useRef<number | null>(null);
  const tabataRafRef = useRef<number | null>(null);
  // Refs con el valor "vivo" de fase/ronda para que el tick (deps estables) nunca lea un cierre viejo.
  const tabataPhaseRef = useRef<'work' | 'rest'>('work');
  const tabataRoundRef = useRef(0);

  const tabataTick = useCallback(() => {
    if (tabataEndRef.current == null) return;
    const left = (tabataEndRef.current - Date.now()) / 1000;
    if (left > 0) {
      setTabataRemaining(left);
      tabataRafRef.current = window.setTimeout(tabataTick, 200);
      return;
    }
    const wasWork = tabataPhaseRef.current === 'work';
    if (wasWork && tabataRoundRef.current >= tabataTotalRounds) {
      setTabataRemaining(0);
      setTabataRunning(false);
      setTabataDone(true);
      tabataEndRef.current = null;
      beep(660, 700);
      navigator.vibrate?.([200, 100, 200, 100, 200]);
      wakeLock.release();
      return;
    }
    let nextPhase: 'work' | 'rest';
    let nextRound = tabataRoundRef.current;
    let nextDuration: number;
    if (wasWork && tabataRest > 0) {
      nextPhase = 'rest';
      nextDuration = tabataRest;
    } else {
      nextPhase = 'work';
      nextRound = tabataRoundRef.current + 1;
      nextDuration = tabataWork;
    }
    tabataPhaseRef.current = nextPhase;
    tabataRoundRef.current = nextRound;
    setTabataPhase(nextPhase);
    setTabataRound(nextRound);
    setTabataRemaining(nextDuration);
    tabataEndRef.current = Date.now() + nextDuration * 1000;
    beep();
    navigator.vibrate?.(120);
    tabataRafRef.current = window.setTimeout(tabataTick, 200);
    // wakeLock.release (no el objeto wakeLock entero, que es literal nuevo cada render) — asi el
    // tick no se recrea en cada renderizado mientras corre y no se solapan cadenas de setTimeout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabataTotalRounds, tabataRest, tabataWork, wakeLock.release]);

  useEffect(() => {
    if (tabataRunning) {
      tabataEndRef.current = Date.now() + tabataRemaining * 1000;
      tabataRafRef.current = window.setTimeout(tabataTick, 200);
    }
    return () => {
      if (tabataRafRef.current != null) window.clearTimeout(tabataRafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabataRunning, tabataTick]);

  const toggleTabata = () => {
    if (tabataDone || tabataRound === 0) return startWithPreStart('tabata');
    const next = !tabataRunning;
    setTabataRunning(next);
    if (next && screenLockOn) wakeLock.request();
    else wakeLock.release();
  };
  const resetTabata = () => {
    if (!preview) wodHeart.finish();
    setTabataRunning(false);
    setTabataDone(false);
    setTabataPhase('work');
    setTabataRound(0);
    tabataPhaseRef.current = 'work';
    tabataRoundRef.current = 0;
    setTabataRemaining(tabataWork);
    tabataEndRef.current = null;
    wakeLock.release();
  };

  // Si el móvil se bloquea y vuelve a mitad de entreno, reengancha la pantalla activa.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && (workoutRunning || emomRunning || tabataRunning) && screenLockOn)
        wakeLock.request();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workoutRunning, emomRunning, tabataRunning, screenLockOn]);

  // El pulso de la pulsera se graba mientras corre cualquiera de los cronómetros del WOD (el descanso entre series no cuenta).
  const wodClockRunning = workoutRunning || emomRunning || tabataRunning;
  const heartLabel = workoutRunning ? (other ?? heartLabels?.[runPart] ?? 'Cronómetro') : emomRunning ? 'EMOM' : tabataRunning ? 'Tabata' : undefined;
  useEffect(() => {
    if (!preview) wodHeart.setRunning(wodClockRunning, heartLabel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wodClockRunning, preview]);
  useEffect(() => {
    if (preview) return;
    wodHeart.recover();
    return () => wodHeart.finish();
  }, [preview]);

  // Cuenta atrás de preparación (Entreno/EMOM/Tabata) — arranque en frío solamente, nunca al reanudar.
  const [preStartFor, setPreStartFor] = useState<'workout' | 'emom' | 'tabata' | null>(null);
  const [preStartRemaining, setPreStartRemaining] = useState(PRE_START_SECONDS);

  function reallyStartWorkout() {
    setWorkoutRunning(true);
  }
  function reallyStartEmom() {
    emomRoundRef.current = 1;
    setEmomDone(false);
    setEmomRound(1);
    setEmomRemaining(emomInterval);
    setEmomRunning(true);
  }
  function reallyStartTabata() {
    tabataPhaseRef.current = 'work';
    tabataRoundRef.current = 1;
    setTabataDone(false);
    setTabataPhase('work');
    setTabataRound(1);
    setTabataRemaining(tabataWork);
    setTabataRunning(true);
  }
  function beginReal(forMode: 'workout' | 'emom' | 'tabata') {
    if (forMode === 'workout') reallyStartWorkout();
    else if (forMode === 'emom') reallyStartEmom();
    else reallyStartTabata();
  }
  function startWithPreStart(forMode: 'workout' | 'emom' | 'tabata') {
    if (screenLockOn) wakeLock.request();
    setPreStartFor(forMode);
    setPreStartRemaining(PRE_START_SECONDS);
  }
  function skipPreStart() {
    if (preStartFor == null) return;
    const forMode = preStartFor;
    setPreStartFor(null);
    beginReal(forMode);
  }

  useEffect(() => {
    if (preStartFor == null) return;
    if (preStartRemaining <= 0) {
      const forMode = preStartFor;
      setPreStartFor(null);
      beep(660, 700);
      navigator.vibrate?.(250);
      beginReal(forMode);
      return;
    }
    if (preStartRemaining <= 3) {
      beep();
      navigator.vibrate?.(80);
    }
    const id = window.setTimeout(() => setPreStartRemaining((r) => r - 1), 1000);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preStartFor, preStartRemaining]);

  const handleWorkoutButton = () => {
    if (workoutRunning) return toggleWorkout();
    if (workoutElapsed > 0) return toggleWorkout();
    startWithPreStart('workout');
  };

  const openTo = (m: TimerMode) => {
    setMode(m);
    setExpanded(true);
  };

  // Lo que queda hasta el límite del WOD (cap o fin del AMRAP), y si estamos en el último minuto.
  const view = capView(workoutElapsed, effectiveCap, capHit);
  const capLeft = view ? view.left : null;
  const lastMinute = Boolean(view?.lastMinute);
  // Con los tramos puestos por el propio WOD (descansos, o la recuperación activa), el límite es el total, no un AMRAP.
  const steady = cardsCfg !== null && Boolean(cardsCfg.plan.easy);
  const byIntervals = cardsCfg !== null && (steady || (planHasRest(cardsCfg.plan) && planSeconds(cardsCfg.plan) !== null));
  const capWord = byIntervals ? 'WOD terminado' : effectiveCap?.kind === 'amrap' ? 'Fin del AMRAP' : 'CAP';
  const capName = byIntervals ? 'total' : effectiveCap?.kind === 'amrap' ? 'AMRAP' : effectiveCap?.soft ? 'sugerido' : 'cap';
  const capProgress = view?.progress ?? 0;
  const overCap = view?.over ?? 0;

  // La cinta del modo fantasma: lo que ve la pantalla (tramos, colores, el fantasma, el texto del botón) sale de aquí.
  const trackView = (() => {
    if (!trackOn || !trackCfg) return null;
    const info = trackCfg.info;
    const durations = ghost?.durations ?? null;
    const done = marks.length;
    const segs = marksToSegments(marks);
    // Un AMRAP («tantas rondas en N minutos»): la cinta son las rondas (las del fantasma y la que toca), que se alarga si las superas; cada toque cierra una.
    if (info.kind === 'amrap') {
      const gLen = durations?.length ?? 0;
      const n = Math.min(AMRAP_WINDOW, Math.max(gLen, done + 1, 4));
      const first = Math.max(0, done + 1 - n);
      const labels = Array.from({ length: n }, (_, j) => `R${first + j + 1}`);
      const avgG = durations && gLen > 0 ? durations.reduce((s, d) => s + d, 0) / gLen : 1;
      const lastMark = done > 0 ? marks[done - 1] : 0;
      let ghostAt: number | null = null;
      if (durations) {
        const p = ghostPosition(durations, workoutElapsed);
        ghostAt = Math.max(0, Math.min(n, (p.finished ? durations.length : p.index + p.frac) - first));
      }
      const standing = durations ? amrapStanding(durations, marks, workoutElapsed) : null;
      return {
        roundStrip: null,
        labels,
        widths: labels.map((_, j) => durations?.[first + j] ?? avgG),
        doneCount: done - first,
        deltas: labels.map((_, j) => (first + j < done && durations && durations[first + j] !== undefined ? Math.round(durations[first + j] - segs[first + j]) : null)),
        ghostAt,
        activeDetail: `${mmss(Math.max(0, workoutElapsed - lastMark))}${durations && done < gLen ? ` / ${mmss(durations[done])}` : ''}`,
        buttonLabel: `Ronda ${done + 1} hecha`,
        roundLine: gLen > 0 ? `Ronda ${done + 1} · fantasma ${gLen}` : `Ronda ${done + 1}`,
        delta: standing ? (standing.extraRounds > 0 ? 1 : standing.delta) : null,
        deltaText: standing ? amrapDeltaText(standing) : null,
        neutral: trackCfg.ghostDefaultOff,
      };
    }
    const byMove = trackMode === 'movimiento';
    const cycle = byMove ? Math.min(Math.floor(done / cycleLen), info.rounds - 1) : 0;
    const start = byMove ? cycle * cycleLen : 0;
    const len = byMove ? cycleLen : trackSegments;
    // Por movimientos, cada tramo lleva sus repeticiones cuando se conocen (en una escalera cambian con la ronda: «Thruster 21», luego «Thruster 15»).
    const labels = byMove ? info.movements.map((name) => withReps(name, info.repsByRound, cycle)) : Array.from({ length: trackSegments }, (_, i) => `R${i + 1}`);
    const doneCount = Math.max(0, Math.min(len, done - start));
    let ghostAt: number | null = null;
    if (durations) {
      const p = ghostPosition(durations, workoutElapsed);
      ghostAt = Math.max(0, Math.min(len, (p.finished ? durations.length : p.index + p.frac) - start));
    }
    const lastMark = done > 0 ? marks[done - 1] : 0;
    const activeName = byMove ? withReps(info.movements[done % cycleLen], info.repsByRound, cycle) : `Ronda ${Math.min(done + 1, info.rounds)}`;
    const delta = durations ? liveDelta(durations, marks, workoutElapsed) : null;
    // Por movimientos la cinta enseña una sola vuelta: la fila fina de rondas (apaisado) dice cuántas llevas y cómo fue cada una contra el fantasma.
    const roundStrip =
      byMove && info.rounds >= 2
        ? {
            count: info.rounds,
            doneCount: Math.min(info.rounds, Math.floor(done / cycleLen)),
            deltas: Array.from({ length: info.rounds }, (_, r) => {
              if (!durations || done < (r + 1) * cycleLen) return null;
              let sum = 0;
              for (let k = r * cycleLen; k < (r + 1) * cycleLen; k++) sum += (durations[k] ?? 0) - (segs[k] ?? 0);
              return Math.round(sum);
            }),
          }
        : null;
    return {
      roundStrip,
      labels,
      widths: labels.map((_, j) => durations?.[start + j] ?? 1),
      doneCount,
      deltas: labels.map((_, j) => (j < doneCount && durations ? Math.round(durations[start + j] - segs[start + j]) : null)),
      ghostAt,
      activeDetail: trackFinished ? undefined : `${mmss(Math.max(0, workoutElapsed - lastMark))}${durations && done < durations.length ? ` / ${mmss(durations[done])}` : ''}`,
      buttonLabel: trackFinished ? 'WOD terminado' : `${activeName} hecho`,
      roundLine: byMove ? (info.rounds > 1 ? `Ronda ${cycle + 1} de ${info.rounds}` : `Tramo ${Math.min(done + 1, trackSegments)} de ${trackSegments}`) : `Ronda ${Math.min(done + 1, info.rounds)} de ${info.rounds}`,
      delta,
      deltaText: delta !== null ? deltaText(delta) : null,
      neutral: trackCfg.ghostDefaultOff,
    };
  })();

  // El reloj abierto, en marcha o con un resultado sin cerrar: Rex se pliega (ver `lib/clockState`).
  const clockInUse = expanded || fullscreen || Boolean(preStartFor) || running || done || capHit || workoutRunning || workoutElapsed >= 1 || emomRunning || emomDone || tabataRunning || tabataDone;
  // (El reloj de la vista previa de otro día no toca esto: no es el entreno de hoy.)
  useEffect(() => {
    if (!preview) clockState.setActive(clockInUse);
  }, [clockInUse, preview]);
  useEffect(
    () => () => {
      if (!preview) clockState.setActive(false);
    },
    [preview],
  );
  // Cualquier botón «Reloj» de la app (el del WOD, el de las tarjetas) lo abre en el modo que toque.
  useEffect(
    () =>
      clockBus.on((m, name) => {
        if (m === 'other') {
          // Solo si no hay ya un cronómetro en marcha: no se cambia de qué es a medias.
          if (workoutStartRef.current == null) setOther((o) => name?.trim().slice(0, 24) || o || CLOCK_OTHER_DEFAULT);
          setMode('workout');
        } else setMode(m ?? 'workout');
        setExpanded(true);
      }, scope),
    [scope],
  );

  // Con el reloj a pantalla completa la página de detrás no se desplaza.
  useEffect(() => {
    if (!fullscreen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [fullscreen]);

  // Pantalla completa: la misma máquina de siempre, vista grande. Pide la pantalla completa del navegador si puede y, si no
  // (iPhone), el panel a toda la ventana hace lo mismo.
  const enterFullscreen = () => {
    setFullscreen(true);
    // El móvil apoyado y lejos: que la pantalla no se apague mientras está el reloj a pantalla completa.
    if (screenLockOn) wakeLock.request();
    try {
      void document.documentElement.requestFullscreen?.().catch(() => undefined);
      void (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape')?.catch(() => undefined);
    } catch {
      /* sin pantalla completa del navegador, queda el panel a toda la ventana */
    }
  };
  const exitFullscreen = () => {
    setFullscreen(false);
    if (!workoutRunning && !emomRunning && !tabataRunning) wakeLock.release();
    try {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      screen.orientation?.unlock?.();
    } catch {
      /* nada que soltar */
    }
  };

  if (fullscreen && expanded) {
    const common = { onClose: exitFullscreen };
    if (preStartFor === mode) {
      return <FullscreenClock {...common} label="Prepárate" sub="toca para empezar ya" time={String(preStartRemaining)} tone="orange" primary={{ label: 'Empezar ya', running: false, onClick: skipPreStart }} />;
    }
    if (mode === 'rest') {
      return (
        <FullscreenClock
          {...common}
          label="Descanso"
          time={mmss(remaining)}
          tone={done ? 'orange' : 'gold'}
          tint={done}
          primary={{ label: running ? 'Pausa' : done ? 'Otra vez' : 'Empezar', running, onClick: toggle }}
          onReset={reset}
          extras={[
            { label: '−15', onClick: () => adjust(-15) },
            { label: '+15', onClick: () => adjust(15) },
          ]}
        />
      );
    }
    if (mode === 'workout') {
      return (
        <FullscreenClock
          {...common}
          label={capHit ? capWord : (cardsView?.label ?? (lastMinute ? 'Último minuto' : (other ?? 'Entreno')))}
          sub={
            cardsView?.total
              ? cardsView.total
              : effectiveCap
              ? capHit
                ? overCap > 0
                  ? `+${mmss(overCap)} sobre el límite`
                  : 'Reloj parado'
                : effectiveCap.soft && (capLeft ?? 0) <= 0
                  ? `Pasado el tope sugerido (${mmss(effectiveCap.seconds)})`
                  : `Quedan ${mmss(capLeft ?? 0)} · ${capName} ${mmss(effectiveCap.seconds)}`
              : undefined
          }
          time={cardsView?.time ?? mmss(workoutElapsed)}
          tone={cardsView?.resting ? 'gold' : capHit || lastMinute ? 'orange' : 'neon'}
          tint={capHit || Boolean(cardsView?.resting)}
          progress={effectiveCap ? { value: capProgress, warn: capHit || lastMinute } : undefined}
          primary={{
            label: workoutRunning ? 'Pausa' : capHit ? 'Seguir cronometrando' : workoutElapsed > 0 ? 'Reanudar' : 'Empezar',
            running: workoutRunning,
            onClick: handleWorkoutButton,
          }}
          onReset={resetWorkout}
          rounds={trackView || cardsView ? undefined : { value: rounds, onAdd: () => setRounds((r) => r + 1), onSub: () => setRounds((r) => Math.max(0, r - 1)) }}
          track={
            cardsView
              ? {
                  ribbon: <WodCards big plan={cardsPlan!} state={cardsState!} elapsed={workoutElapsed} previous={cardsView.previous} ghost={cardsView.ghost} gap={cardsView.delta} onTapActive={cardsView.canTap ? tapCard : undefined} />,
                  ribbonWide: <WodCards big wide plan={cardsPlan!} state={cardsState!} elapsed={workoutElapsed} previous={cardsView.previous} ghost={cardsView.ghost} gap={cardsView.delta} onTapActive={cardsView.canTap ? tapCard : undefined} />,
                  roundLine: cardsView.roundLine,
                  delta: cardsView.deltaText,
                  deltaGood: (cardsView.delta ?? 0) >= 0,
                  neutral: cardsView.neutral,
                  buttonLabel: cardsView.buttonLabel,
                  finished: !cardsView.canTap,
                  canUndo: events.length > 0,
                  onTap: tapCard,
                  onUndo: undoCard,
                }
              : trackView
              ? {
                  ribbon: <WodRibbon big labels={trackView.labels} widths={trackView.widths} doneCount={trackView.doneCount} deltas={trackView.deltas} ghostAt={trackView.ghostAt} activeDetail={trackView.activeDetail} onTapActive={workoutRunning ? closeSegment : undefined} />,
                  ribbonWide: <WodRibbon big wide roundStrip={trackView.roundStrip} labels={trackView.labels} widths={trackView.widths} doneCount={trackView.doneCount} deltas={trackView.deltas} ghostAt={trackView.ghostAt} activeDetail={trackView.activeDetail} onTapActive={workoutRunning ? closeSegment : undefined} />,
                  roundLine: trackView.roundLine,
                  delta: trackView.deltaText,
                  deltaGood: (trackView.delta ?? 0) >= 0,
                  neutral: trackView.neutral,
                  buttonLabel: trackView.buttonLabel,
                  finished: trackFinished || !workoutRunning,
                  canUndo: marks.length > 0,
                  onTap: closeSegment,
                  onUndo: undoSegment,
                }
              : undefined
          }
        />
      );
    }
    if (mode === 'emom') {
      return (
        <FullscreenClock
          {...common}
          label={emomDone ? '¡EMOM completo!' : emomRound > 0 ? `Minuto ${emomRound} de ${emomTotalRounds}` : `EMOM · ${emomTotalRounds} rondas`}
          sub={emomRound === 0 && !emomDone ? `cada ${emomInterval}s` : undefined}
          time={emomDone ? `${emomTotalRounds}/${emomTotalRounds}` : mmss(emomRemaining)}
          tone={emomDone ? 'orange' : 'gold'}
          tint={emomDone}
          primary={{ label: emomRunning ? 'Pausa' : emomDone ? 'Otra vez' : emomRound > 0 ? 'Reanudar' : 'Empezar', running: emomRunning, onClick: toggleEmom }}
          onReset={resetEmom}
        />
      );
    }
    const working = tabataPhase === 'work';
    return (
      <FullscreenClock
        {...common}
        label={tabataDone ? '¡Tabata completo!' : tabataRound === 0 ? `Tabata · ${tabataTotalRounds} rondas` : working ? 'Trabajo' : 'Descanso'}
        sub={tabataDone ? 'Bien hecho' : tabataRound > 0 ? `Ronda ${tabataRound} de ${tabataTotalRounds}` : `${tabataWork}s trabajo / ${tabataRest}s descanso`}
        time={tabataDone ? `${tabataTotalRounds}/${tabataTotalRounds}` : mmss(tabataRemaining)}
        tone={tabataDone || working ? 'orange' : 'gold'}
        tint={tabataRound > 0 || tabataDone}
        primary={{ label: tabataRunning ? 'Pausa' : tabataDone ? 'Otra vez' : tabataRound > 0 ? 'Reanudar' : 'Empezar', running: tabataRunning, onClick: toggleTabata }}
        onReset={resetTabata}
      />
    );
  }

  if (!expanded) {
    // Cerrado, el reloj no es un botón flotante: parado no se ve (se abre desde el botón «Reloj» del WOD) y en marcha es una cinta fina
    // arriba, para que no tape lo que lees ni compita con Rex, que vive abajo.
    type Strip = {
      label: string;
      time: string;
      sub?: string;
      tone: ClockTone;
      mode: TimerMode;
      running: boolean;
      onToggle?: () => void;
      toggleLabel?: string;
      onClose?: () => void;
      pulse?: boolean;
      badge?: string;
      progress?: { value: number; warn: boolean };
    };
    let strip: Strip | null = null;
    if (preStartFor) {
      strip = { label: 'Prepárate', time: String(preStartRemaining), tone: 'orange', mode: preStartFor, running: false, onToggle: skipPreStart, toggleLabel: 'Empezar ya' };
    } else if (running || done) {
      strip = { label: done ? 'Descanso listo' : 'Descanso', time: mmss(remaining), tone: done ? 'orange' : 'gold', mode: 'rest', running, onToggle: toggle, toggleLabel: done ? 'Otra vez' : undefined, onClose: done ? reset : undefined, pulse: done };
    } else if (capHit && !workoutRunning) {
      strip = {
        label: capWord,
        time: mmss(workoutElapsed),
        sub: effectiveCap?.kind === 'amrap' ? 'reloj parado' : 'no terminado',
        tone: 'orange',
        mode: 'workout',
        running: false,
        onClose: resetWorkout,
        pulse: true,
        badge: rounds > 0 ? `R${rounds}` : undefined,
      };
    } else if (workoutRunning) {
      strip = {
        label: cardsView?.label ?? (lastMinute ? 'Último minuto' : (other ?? 'Entreno')),
        time: cardsView?.time ?? mmss(workoutElapsed),
        sub: [cardsView?.total ?? cardsView?.deltaText ?? trackView?.deltaText, effectiveCap ? `${capName} ${mmss(effectiveCap.seconds)}` : null].filter(Boolean).join(' · ') || undefined,
        tone: lastMinute ? 'orange' : 'neon',
        mode: 'workout',
        running: true,
        onToggle: toggleWorkout,
        badge: rounds > 0 ? `R${rounds}` : undefined,
        progress: effectiveCap ? { value: capProgress, warn: lastMinute } : undefined,
      };
    } else if (workoutElapsed >= 1) {
      strip = {
        label: other ? `${other} en pausa` : 'Entreno en pausa',
        time: mmss(workoutElapsed),
        tone: 'neon',
        mode: 'workout',
        running: false,
        onToggle: handleWorkoutButton,
        onClose: resetWorkout,
        badge: rounds > 0 ? `R${rounds}` : undefined,
      };
    } else if (emomRunning || emomDone) {
      strip = {
        label: emomDone ? 'EMOM completo' : 'EMOM',
        time: emomDone ? 'Listo' : mmss(emomRemaining),
        tone: emomDone ? 'orange' : 'gold',
        mode: 'emom',
        running: emomRunning,
        onToggle: emomDone ? undefined : toggleEmom,
        onClose: emomDone ? resetEmom : undefined,
        pulse: emomDone,
        badge: !emomDone && emomRound > 0 ? `${emomRound}/${emomTotalRounds}` : undefined,
      };
    } else if (tabataRunning || tabataDone) {
      strip = {
        label: tabataDone ? 'Tabata completo' : tabataPhase === 'work' ? 'Tabata · trabajo' : 'Tabata · descanso',
        time: tabataDone ? 'Listo' : mmss(tabataRemaining),
        tone: tabataDone || tabataPhase === 'work' ? 'orange' : 'gold',
        mode: 'tabata',
        running: tabataRunning,
        onToggle: tabataDone ? undefined : toggleTabata,
        onClose: tabataDone ? resetTabata : undefined,
        pulse: tabataDone,
        badge: !tabataDone && tabataRound > 0 ? `${tabataRound}/${tabataTotalRounds}` : undefined,
      };
    }
    if (!strip) return null;
    const btn = 'flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/15 text-black transition-colors hover:bg-black/25 active:bg-black/30';
    return (
      <ClockStripBox preview={Boolean(preview)}>
        <div data-clock-row={strip.running ? 'running' : 'idle'} className={`relative mx-auto flex max-w-2xl items-center gap-2 overflow-hidden rounded-2xl px-3 py-2 text-black shadow-lg shadow-black/40 ${TONE_BG[strip.tone]} ${strip.pulse ? 'animate-pulse motion-reduce:animate-none' : ''}`}>
          <button onClick={() => openTo(strip.mode)} aria-label={`${strip.label}: ${strip.time}. Abrir el reloj`} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
            <Timer size={18} strokeWidth={2.5} aria-hidden="true" className="shrink-0" />
            <span className="text-2xl font-extrabold leading-none tabular-nums">{strip.time}</span>
            <span className="min-w-0 truncate text-xs font-bold uppercase tracking-wide">
              {strip.label}
              {strip.sub ? ` · ${strip.sub}` : ''}
            </span>
            {strip.badge && <span className="shrink-0 rounded-full bg-black/15 px-2 py-0.5 text-xs font-bold">{strip.badge}</span>}
            <StripBpm />
          </button>
          {strip.onToggle && (
            <button onClick={strip.onToggle} aria-label={strip.toggleLabel ?? (strip.running ? 'Pausa' : 'Reanudar')} className={btn}>
              {strip.running ? <Pause size={17} strokeWidth={2.75} /> : <Play size={17} strokeWidth={2.75} />}
            </button>
          )}
          <button
            onClick={() => {
              setMode(strip.mode);
              setExpanded(true);
              enterFullscreen();
            }}
            aria-label="Pantalla completa"
            className={btn}
          >
            <Maximize2 size={16} strokeWidth={2.5} />
          </button>
          {strip.onClose && (
            <button onClick={strip.onClose} aria-label="Quitar el reloj" className={btn}>
              <X size={16} strokeWidth={2.75} />
            </button>
          )}
          {strip.progress && (
            <div className="absolute inset-x-0 bottom-0 h-1 bg-black/15" role="progressbar" aria-label="Avance hasta el límite de tiempo" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(strip.progress.value * 100)}>
              <div className={`h-full ${strip.progress.warn ? 'bg-black/70' : 'bg-black/45'}`} style={{ width: `${Math.round(strip.progress.value * 1000) / 10}%` }} />
            </div>
          )}
        </div>
        {!preview && <CurveNotice variant="strip" />}
      </ClockStripBox>
    );
  }

  return (
    <div
      className={`fixed bottom-24 left-4 md:left-[17rem] ${preview ? 'z-[55]' : 'z-40'} max-h-[calc(100dvh-9.5rem)] w-[calc(100vw-2rem)] max-w-md overflow-y-auto overscroll-contain rounded-2xl bg-brand-surface p-4 shadow-2xl shadow-black/50 ring-1 ring-brand-border md:bottom-6 md:max-h-[calc(100dvh-5.5rem)]`}
    >
      {preview && <p className="mb-2 rounded-lg bg-white/5 px-3 py-1.5 text-[11px] leading-relaxed text-neutral-400">Vista previa del WOD de ese día: lo que cronometres aquí no se guarda.</p>}
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex flex-1 gap-0.5 rounded-lg bg-white/5 p-0.5">
          <button
            onClick={() => setMode('rest')}
            className={`flex-1 whitespace-nowrap rounded-md py-2 text-[11px] font-semibold uppercase tracking-tight transition-colors duration-200 ${
              mode === 'rest' ? 'bg-brand-gold text-black' : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            Descanso
          </button>
          <button
            onClick={() => setMode('workout')}
            className={`flex-1 whitespace-nowrap rounded-md py-2 text-[11px] font-semibold uppercase tracking-tight transition-colors duration-200 ${
              mode === 'workout' ? 'bg-brand-neon text-black' : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            Entreno
          </button>
          <button
            onClick={() => setMode('emom')}
            className={`flex-1 whitespace-nowrap rounded-md py-2 text-[11px] font-semibold uppercase tracking-tight transition-colors duration-200 ${
              mode === 'emom' ? 'bg-brand-gold text-black' : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            EMOM
          </button>
          <button
            onClick={() => setMode('tabata')}
            className={`flex-1 whitespace-nowrap rounded-md py-2 text-[11px] font-semibold uppercase tracking-tight transition-colors duration-200 ${
              mode === 'tabata' ? 'bg-brand-orange text-black' : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            Tabata
          </button>
        </div>
        <button onClick={enterFullscreen} className="shrink-0 text-neutral-400 hover:text-white" aria-label="Pantalla completa">
          <Maximize2 size={17} />
        </button>
        <button onClick={() => setExpanded(false)} className="shrink-0 text-neutral-500 hover:text-white" aria-label="Cerrar">
          <X size={16} />
        </button>
      </div>

      <HeartRatePanel />
      <CurveNotice variant="card" />
      {!preview && mode !== 'rest' && <WodHeartCard />}

      {preStartFor === mode ? (
        <button onClick={skipPreStart} className="flex w-full flex-col items-center gap-1 py-2" aria-label="Saltar cuenta atrás y empezar ya">
          <span className="text-base font-bold uppercase tracking-wide text-brand-orange">Prepárate</span>
          <span className="text-[10rem] font-bold leading-none tabular-nums text-white">{preStartRemaining}</span>
          <span className="my-2 flex gap-1">
            {Array.from({ length: PRE_START_SECONDS }, (_, i) => (
              <span
                key={i}
                className={`h-1.5 w-1.5 rounded-full ${i < PRE_START_SECONDS - preStartRemaining ? 'bg-brand-neon' : 'bg-white/15'}`}
              />
            ))}
          </span>
          <span className="text-[11px] text-neutral-500">toca para saltar y empezar ya</span>
        </button>
      ) : mode === 'rest' ? (
        <>
          <PanelClock time={mmss(remaining)} orange={done} />

          <div className="my-2.5 grid grid-cols-4 gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p}
                onClick={() => start(p)}
                className={`rounded-lg py-2.5 text-sm font-semibold transition-colors duration-200 ${
                  duration === p ? 'bg-brand-gold text-black' : 'bg-white/5 text-neutral-400 hover:bg-white/10'
                }`}
              >
                {p}s
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button onClick={() => adjust(-15)} className="rounded-xl bg-white/5 px-3.5 py-3.5 text-sm font-semibold text-neutral-300 hover:bg-white/10">
              −15
            </button>
            <button
              onClick={toggle}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-orange py-3.5 text-base font-bold text-black transition-colors duration-200 hover:bg-brand-orange-dark"
            >
              {running ? <Pause size={19} strokeWidth={2.5} /> : <Play size={19} strokeWidth={2.5} />}
              {running ? 'Pausa' : done ? 'Otra vez' : 'Empezar'}
            </button>
            <button onClick={() => adjust(15)} className="rounded-xl bg-white/5 px-3.5 py-3.5 text-sm font-semibold text-neutral-300 hover:bg-white/10">
              +15
            </button>
            <button onClick={reset} className="rounded-xl bg-white/5 px-3.5 py-3.5 text-neutral-300 hover:bg-white/10" aria-label="Reiniciar">
              <RotateCcw size={18} strokeWidth={2.25} />
            </button>
          </div>
        </>
      ) : mode === 'workout' ? (
        <>
          {!workoutRunning && workoutElapsed < 1 && !preview && <ClockWhatPicker value={other} onChange={setOther} noWod={noWod} />}
          {other === null && (
          <CapRow
            steady={steady}
            cap={effectiveCap}
            suggested={suggestedCap}
            editable={!workoutRunning && !capHit}
            onChange={setCapOverride}
          />
          )}
          {cardsView?.label && <p className={`text-center text-sm font-bold uppercase tracking-[0.14em] ${cardsView.resting ? 'text-sky-400' : 'text-brand-orange'}`}>{cardsView.label}</p>}
          <PanelClock time={cardsView?.time ?? mmss(workoutElapsed)} orange={capHit || lastMinute} small={Boolean(cardsView || (trackView && trackView.labels.length > 6))} />
          {cardsView?.total && <p className="mb-1 text-center text-xs text-neutral-400">{cardsView.total}</p>}
          {effectiveCap && (
            <div className="mb-2">
              <div className="h-2.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label="Avance hasta el límite de tiempo" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(capProgress * 100)}>
                <div
                  className={`h-full rounded-full transition-[width] duration-200 ${capHit || lastMinute ? 'bg-brand-orange' : 'bg-brand-neon'}`}
                  style={{ width: `${Math.round(capProgress * 1000) / 10}%` }}
                />
              </div>
              <p className={`mt-1.5 text-center text-sm font-semibold ${capHit || lastMinute ? 'text-brand-orange' : 'text-neutral-400'}`} aria-live="polite">
                {capHit
                  ? overCap > 0
                    ? `${capWord} alcanzado · +${mmss(overCap)} sobre el límite`
                    : `${capWord} alcanzado · reloj parado`
                  : effectiveCap.soft && (capLeft ?? 0) <= 0
                    ? `Pasado el tope sugerido · +${mmss(-(capLeft ?? 0))}`
                    : lastMinute
                    ? `Último minuto · quedan ${mmss(capLeft ?? 0)}`
                    : `Quedan ${mmss(capLeft ?? 0)}`}
              </p>
            </div>
          )}

          {trackCfg && !workoutRunning && workoutElapsed < 1 && (
            <TrackSetup
              // Con descansos o bloques no hay «por rondas»: solo la tira.
              cfg={cardsCfg && !cardsPlain ? { ...trackCfg, info: { ...trackCfg.info, modes: ['movimiento'] } } : trackCfg}
              on={trackOn || cardsOn}
              onOn={(v) => setTrackOff(!v)}
              mode={trackMode}
              onMode={setTrackModeSel}
              ghost={ghostAvailable}
              ghostOn={ghostEnabled}
              onGhostOn={setGhostSel}
            />
          )}
          {!trackCfg && cardsCfg && !workoutRunning && workoutElapsed < 1 && (
            <div className="mb-2 flex items-center justify-between rounded-lg bg-white/5 px-3 py-2">
              <span className="text-xs font-semibold text-neutral-300">Cronometrar por tramos</span>
              <button role="switch" aria-checked={cardsOn} aria-label="Cronometrar por tramos" onClick={() => setTrackOff(cardsOn)} className={`relative h-5 w-9 shrink-0 rounded-full transition-colors duration-200 ${cardsOn ? 'bg-brand-neon' : 'bg-white/15'}`}>
                <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-black/80 transition-transform duration-200 ${cardsOn ? 'translate-x-4' : 'translate-x-0.5'}`} />
              </button>
            </div>
          )}

          {trackCfg && !workoutRunning && workoutElapsed < 1 && paceTip && paceSel !== 'off' && (
            <RexPaceCard tip={paceTip} active={paceOn} onUse={() => setPaceSel('on')} onDismiss={() => setPaceSel('off')} onRemove={() => setPaceSel('off')} />
          )}

          {/* Con la cinta en marcha el panel necesita la altura para el reloj, la cinta y el botón: la pantalla ya está activa y no hace falta repetirlo. */}
          {!((trackView || cardsView) && workoutRunning) && (
            <>
              <ScreenLockToggle screenLockOn={screenLockOn} supported={wakeLock.supported} onChange={setScreenLock} />
              <WakeLockStatusLine supported={wakeLock.supported} screenLockOn={screenLockOn} running={workoutRunning} held={wakeLock.held} />
            </>
          )}

          {/* Modo fantasma: la cinta de tramos y un botón grande que cierra el tramo activo (sustituyen al contador de rondas). */}
          {cardsView && (
            <div className="my-2.5 flex min-w-0 flex-col gap-2" aria-live="polite">
              <div className="flex items-baseline justify-between gap-2">
                <p className={`text-lg font-bold tabular-nums ${cardsView.deltaText === null || cardsView.neutral ? 'text-neutral-300' : (cardsView.delta ?? 0) >= 0 ? 'text-brand-neon' : 'text-brand-orange'}`}>{cardsView.deltaText ?? ''}</p>
                <p className="text-xs tabular-nums text-neutral-400">{cardsView.roundLine}</p>
              </div>
              <WodCards plan={cardsPlan!} state={cardsState!} elapsed={workoutElapsed} previous={cardsView.previous} ghost={cardsView.ghost} gap={cardsView.delta} onTapActive={cardsView.canTap ? tapCard : undefined} />
              <div className="flex gap-1.5">
                <button
                  onClick={tapCard}
                  disabled={!cardsView.canTap}
                  className={`flex min-h-[3.5rem] flex-1 items-center justify-center rounded-xl px-3 text-base font-bold transition-colors active:opacity-80 disabled:opacity-40 ${cardsView.resting ? 'bg-sky-400/20 text-sky-400' : 'bg-brand-neon text-black'}`}
                >
                  {cardsView.buttonLabel}
                </button>
                <button onClick={undoCard} disabled={events.length === 0} className="rounded-xl bg-white/5 px-4 text-xs font-semibold text-neutral-300 transition-colors hover:bg-white/10 disabled:opacity-30">
                  Deshacer
                </button>
              </div>
            </div>
          )}
          {trackView && (
            <div className="my-2.5 flex flex-col gap-2" aria-live="polite">
              <div className="flex items-baseline justify-between gap-2">
                <p className={`text-lg font-bold tabular-nums ${trackView.deltaText === null || trackView.neutral ? 'text-neutral-300' : (trackView.delta ?? 0) >= 0 ? 'text-brand-neon' : 'text-brand-orange'}`}>
                  {trackView.deltaText ?? 'Cinta de tramos'}
                </p>
                <p className="text-xs text-neutral-400">{trackView.roundLine}</p>
              </div>
              <WodRibbon labels={trackView.labels} widths={trackView.widths} doneCount={trackView.doneCount} deltas={trackView.deltas} ghostAt={trackView.ghostAt} activeDetail={trackView.activeDetail} onTapActive={workoutRunning ? closeSegment : undefined} />
              <div className="flex gap-1.5">
                <button
                  onClick={closeSegment}
                  disabled={!workoutRunning || trackFinished}
                  className="flex min-h-[3.5rem] flex-1 items-center justify-center rounded-xl bg-brand-neon px-3 text-base font-bold text-black transition-colors hover:opacity-90 active:opacity-80 disabled:opacity-40"
                >
                  {trackView.buttonLabel}
                </button>
                <button
                  onClick={undoSegment}
                  disabled={marks.length === 0}
                  className="rounded-xl bg-white/5 px-4 text-xs font-semibold text-neutral-300 transition-colors hover:bg-white/10 disabled:opacity-30"
                >
                  Deshacer
                </button>
              </div>
            </div>
          )}

          {/* Contador de rondas pensado para tocarlo en pleno WOD: cifra enorme y un "+1" grande (no hace
              falta apuntar); el "−" queda pequeño y aparte, solo para corregir un toque de más. */}
          {!trackView && !cardsView && other === null && (
          <div className="my-2.5 flex gap-2">
            <button
              onClick={() => setRounds((r) => Math.max(0, r - 1))}
              aria-label="Restar ronda"
              className="flex w-14 shrink-0 items-center justify-center rounded-xl bg-white/5 text-neutral-400 transition-colors hover:bg-white/10 active:bg-white/15"
            >
              <Minus size={18} strokeWidth={2.5} />
            </button>
            <div className="flex flex-1 flex-col items-center justify-center rounded-xl bg-white/5 py-3" aria-live="polite">
              <span className="text-8xl font-bold leading-none tabular-nums text-white">{rounds}</span>
              <span className="mt-1.5 text-xs font-semibold uppercase tracking-wider text-neutral-500">rondas</span>
            </div>
            <button
              onClick={() => setRounds((r) => r + 1)}
              aria-label="Sumar ronda"
              className="flex min-h-[7rem] flex-[1.3] flex-col items-center justify-center rounded-xl bg-brand-neon/15 text-brand-neon transition-colors hover:bg-brand-neon/25 active:bg-brand-neon/35"
            >
              <span className="text-5xl font-bold leading-none">+1</span>
              <span className="mt-1.5 text-xs font-medium opacity-80">al acabar ronda</span>
            </button>
          </div>
          )}

          <div className="flex items-center gap-1.5">
            <button
              onClick={handleWorkoutButton}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-neon py-3.5 text-base font-bold text-black transition-colors duration-200 hover:opacity-90"
            >
              {workoutRunning ? <Pause size={19} strokeWidth={2.5} /> : <Play size={19} strokeWidth={2.5} />}
              {workoutRunning ? (other !== null ? 'Parar y ver recuperación' : 'Pausa') : capHit ? 'Seguir cronometrando' : workoutElapsed > 0 ? (other !== null ? 'Seguir' : 'Reanudar') : 'Empezar'}
            </button>
            <button onClick={resetWorkout} className="rounded-xl bg-white/5 px-3.5 py-3.5 text-neutral-300 hover:bg-white/10" aria-label="Reiniciar">
              <RotateCcw size={18} strokeWidth={2.25} />
            </button>
          </div>
          {!workoutRunning && workoutElapsed >= 1 && (
            <p className="mt-2 text-center text-[11px] text-neutral-500">
              {other !== null
                ? `No cuenta para el WOD. El pulso queda guardado como «${other}».`
                : capHit && effectiveCap?.kind === 'cap'
                ? 'Al cerrar la sesión el WOD saldrá como no terminado (CAP) con tus rondas. Si sigues cronometrando, no cambia lo guardado.'
                : 'Este tiempo y las rondas se usarán como resultado al cerrar la sesión.'}
            </p>
          )}
        </>
      ) : mode === 'emom' ? (
        <>
          {emomRound === 0 && !emomDone ? (
            <>
              <p className="text-center text-sm font-semibold text-neutral-400">
                {emomTotalRounds} rondas · cada {emomInterval}s
              </p>
              <div className="my-2.5 flex flex-col gap-1.5">
                <TabataConfigRow label="Intervalo" value={emomInterval} suffix="s" step={5} min={10} onChange={setEmomInterval} />
                <TabataConfigRow label="Rondas" value={emomTotalRounds} suffix="" step={1} min={1} onChange={setEmomTotalRounds} />
              </div>
            </>
          ) : (
            <>
              <p className={`text-center text-xl font-bold uppercase tracking-wide ${emomDone ? 'text-brand-orange' : 'text-brand-gold'}`}>
                {emomDone ? '¡EMOM completo!' : `Minuto ${emomRound} de ${emomTotalRounds}`}
              </p>
              <PanelClock time={emomDone ? `${emomTotalRounds}/${emomTotalRounds}` : mmss(emomRemaining)} orange={emomDone} />
              <p className="mb-1 mt-1 text-center text-[11px] text-neutral-500">
                {emomDone ? 'Bien hecho.' : 'Termina el trabajo y descansa lo que quede del minuto.'}
              </p>
            </>
          )}

          <ScreenLockToggle screenLockOn={screenLockOn} supported={wakeLock.supported} onChange={setScreenLock} />
          <WakeLockStatusLine supported={wakeLock.supported} screenLockOn={screenLockOn} running={emomRunning} held={wakeLock.held} />

          <div className="mt-2.5 flex items-center gap-1.5">
            <button
              onClick={toggleEmom}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-gold py-3.5 text-base font-bold text-black transition-colors duration-200 hover:opacity-90"
            >
              {emomRunning ? <Pause size={19} strokeWidth={2.5} /> : <Play size={19} strokeWidth={2.5} />}
              {emomRunning ? 'Pausa' : emomDone ? 'Otra vez' : emomRound > 0 ? 'Reanudar' : 'Empezar'}
            </button>
            <button onClick={resetEmom} className="rounded-xl bg-white/5 px-3.5 py-3.5 text-neutral-300 hover:bg-white/10" aria-label="Reiniciar">
              <RotateCcw size={18} strokeWidth={2.25} />
            </button>
          </div>
        </>
      ) : (
        <>
          {tabataRound === 0 && !tabataDone ? (
            <>
              <p className="text-center text-sm font-semibold text-neutral-400">
                {tabataTotalRounds} rondas · {tabataWork}s trabajo / {tabataRest}s descanso
              </p>
              <div className="my-2.5 flex flex-col gap-1.5">
                <TabataConfigRow label="Trabajo" value={tabataWork} suffix="s" step={5} min={5} onChange={setTabataWork} />
                <TabataConfigRow label="Descanso" value={tabataRest} suffix="s" step={5} min={0} onChange={setTabataRest} />
                <TabataConfigRow label="Rondas" value={tabataTotalRounds} suffix="" step={1} min={1} onChange={setTabataTotalRounds} />
              </div>
            </>
          ) : (
            <>
              <p className={`text-center text-xs font-bold uppercase tracking-wide ${tabataDone ? 'text-brand-orange' : tabataPhase === 'work' ? 'text-brand-orange' : 'text-brand-gold'}`}>
                {tabataDone ? '¡Tabata completo!' : tabataPhase === 'work' ? 'Trabajo' : 'Descanso'}
              </p>
              <PanelClock time={tabataDone ? `${tabataTotalRounds}/${tabataTotalRounds}` : mmss(tabataRemaining)} orange={tabataDone} />
              <p className="mb-1 mt-1 text-center text-xl font-bold text-neutral-200">
                {tabataDone ? 'Bien hecho.' : `Ronda ${tabataRound} de ${tabataTotalRounds}`}
              </p>
            </>
          )}

          <ScreenLockToggle screenLockOn={screenLockOn} supported={wakeLock.supported} onChange={setScreenLock} />
          <WakeLockStatusLine supported={wakeLock.supported} screenLockOn={screenLockOn} running={tabataRunning} held={wakeLock.held} />

          <div className="mt-2.5 flex items-center gap-1.5">
            <button
              onClick={toggleTabata}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-orange py-3.5 text-base font-bold text-black transition-colors duration-200 hover:opacity-90"
            >
              {tabataRunning ? <Pause size={19} strokeWidth={2.5} /> : <Play size={19} strokeWidth={2.5} />}
              {tabataRunning ? 'Pausa' : tabataDone ? 'Otra vez' : tabataRound > 0 ? 'Reanudar' : 'Empezar'}
            </button>
            <button onClick={resetTabata} className="rounded-xl bg-white/5 px-3.5 py-3.5 text-neutral-300 hover:bg-white/10" aria-label="Reiniciar">
              <RotateCcw size={18} strokeWidth={2.25} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
